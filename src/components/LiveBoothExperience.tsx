"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Camera,
  Check,
  FlipHorizontal2,
  Link2,
  Radio,
  Share2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { TornPaperStrip } from "./TornPaperStrip";
import { QrCodeBox } from "./QrCodeBox";
import { soundEngine } from "@/lib/sound";
import {
  getAspectPreset,
  getLayoutPreset,
  POSE_PROMPTS,
  type LiveRoom,
} from "@/types/booth";

interface LiveBoothExperienceProps {
  roomId: string;
}

export function LiveBoothExperience({ roomId }: LiveBoothExperienceProps) {
  const router = useRouter();

  const [role, setRole] = useState<"host" | "guest">("guest");
  const [room, setRoom] = useState<LiveRoom | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [cityInput, setCityInput] = useState("");
  const [mirrored, setMirrored] = useState(true);
  const [muted, setMuted] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [localPhotos, setLocalPhotos] = useState<string[]>([]);
  const [activeShotIndex, setActiveShotIndex] = useState<number | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [isFlashing, setIsFlashing] = useState(false);
  const [hasRemoteStream, setHasRemoteStream] = useState(false);
  const [uploading, setUploading] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const shootStartedRef = useRef<number | null>(null);
  const appliedAnswerRef = useRef(false);
  const appliedOfferRef = useRef(false);
  const appliedIceCountRef = useRef(0);

  // Determine host vs guest from per-tab sessionStorage
  useEffect(() => {
    if (typeof window === "undefined") return;
    const savedRole = window.sessionStorage.getItem(`live_role_${roomId}`);
    setRole(savedRole === "host" ? "host" : "guest");
  }, [roomId]);

  const stopAll = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    setCameraReady(false);
  }, []);

  const ensureCamera = useCallback(async (): Promise<MediaStream | null> => {
    setCameraError(null);
    if (streamRef.current) {
      setCameraReady(true);
      return streamRef.current;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        "Camera access requires a modern browser over HTTPS (or localhost)."
      );
      return null;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraReady(true);
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
        await localVideoRef.current.play().catch(() => {});
      }
      return stream;
    } catch {
      setCameraError("Could not access your camera. Please grant permission.");
      return null;
    }
  }, []);

  // Start camera immediately when joining live room
  useEffect(() => {
    void ensureCamera();
    return () => stopAll();
  }, [ensureCamera, stopAll]);

  // Attach local & remote video refs whenever live frame mounts
  useEffect(() => {
    if (localVideoRef.current && streamRef.current) {
      if (localVideoRef.current.srcObject !== streamRef.current) {
        localVideoRef.current.srcObject = streamRef.current;
      }
      void localVideoRef.current.play().catch(() => {});
    }
    if (remoteVideoRef.current && remoteStreamRef.current) {
      if (remoteVideoRef.current.srcObject !== remoteStreamRef.current) {
        remoteVideoRef.current.srcObject = remoteStreamRef.current;
      }
      void remoteVideoRef.current.play().catch(() => {});
    }
  }, [activeShotIndex, cameraReady, hasRemoteStream, localPhotos.length]);

  const captureFromLocalVideo = useCallback(
    (outW: number, ratio: number, quality = 0.85): string | null => {
      const video = localVideoRef.current;
      if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
        return null;
      }
      const outH = Math.round(outW / ratio);
      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;

      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const targetAspect = outW / outH;
      const videoAspect = vw / vh;

      let sx = 0;
      let sy = 0;
      let sw = vw;
      let sh = vh;

      if (videoAspect > targetAspect) {
        sw = vh * targetAspect;
        sx = (vw - sw) / 2;
      } else {
        sh = vw / targetAspect;
        sy = (vh - sh) / 2;
      }

      ctx.save();
      if (mirrored) {
        ctx.translate(outW, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, outW, outH);
      ctx.restore();

      return canvas.toDataURL("image/jpeg", quality);
    },
    [mirrored]
  );

  // Setup WebRTC peer connection with STUN when camera & room are ready
  useEffect(() => {
    if (!room || !cameraReady || !streamRef.current || pcRef.current) return;

    const pc = new RTCPeerConnection({
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
    });
    pcRef.current = pc;

    streamRef.current.getTracks().forEach((track) => {
      pc.addTrack(track, streamRef.current!);
    });

    pc.ontrack = (event) => {
      const [remoteStream] = event.streams;
      if (remoteStream) {
        remoteStreamRef.current = remoteStream;
        setHasRemoteStream(true);
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = remoteStream;
          void remoteVideoRef.current.play().catch(() => {});
        }
      }
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        void fetch(`/api/live/${encodeURIComponent(roomId)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            role,
            iceCandidate: JSON.stringify(event.candidate.toJSON()),
          }),
        }).catch(() => {});
      }
    };

    if (role === "host") {
      pc.createOffer()
        .then(async (offer) => {
          await pc.setLocalDescription(offer);
          await fetch(`/api/live/${encodeURIComponent(roomId)}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              role: "host",
              offerSdp: JSON.stringify(offer),
            }),
          });
        })
        .catch(() => {});
    }
  }, [room, cameraReady, role, roomId]);

  // Apply signaling updates from polled room
  useEffect(() => {
    const pc = pcRef.current;
    if (!pc || !room) return;

    if (role === "guest" && room.offerSdp && !appliedOfferRef.current) {
      appliedOfferRef.current = true;
      const offer = JSON.parse(room.offerSdp) as RTCSessionDescriptionInit;
      pc.setRemoteDescription(offer)
        .then(() => pc.createAnswer())
        .then(async (answer) => {
          await pc.setLocalDescription(answer);
          await fetch(`/api/live/${encodeURIComponent(roomId)}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              role: "guest",
              answerSdp: JSON.stringify(answer),
            }),
          });
        })
        .catch(() => {});
    }

    if (role === "host" && room.answerSdp && !appliedAnswerRef.current) {
      appliedAnswerRef.current = true;
      const answer = JSON.parse(room.answerSdp) as RTCSessionDescriptionInit;
      pc.setRemoteDescription(answer).catch(() => {});
    }

    const incomingIce = role === "host" ? room.guestIce : room.hostIce;
    if (incomingIce && incomingIce.length > appliedIceCountRef.current) {
      const slice = incomingIce.slice(appliedIceCountRef.current);
      appliedIceCountRef.current = incomingIce.length;
      slice.forEach((raw) => {
        try {
          const cand = JSON.parse(raw) as RTCIceCandidateInit;
          void pc.addIceCandidate(cand).catch(() => {});
        } catch {
          // ignore malformed ICE
        }
      });
    }
  }, [room, role, roomId]);

  // Synchronized shoot runner when room.shootStartAt arrives
  useEffect(() => {
    if (!room || room.status !== "shooting" || !room.shootStartAt) return;
    if (shootStartedRef.current === room.shootStartAt) return;
    shootStartedRef.current = room.shootStartAt;

    let cancelled = false;
    const layout = getLayoutPreset(room.layout);
    const aspect = getAspectPreset(room.aspect);
    const totalShots = layout.shotsPerPerson;
    const timerSec = room.timerSeconds ?? 5;

    const runSyncShoot = async () => {
      const waitMs = Math.max(0, (room.shootStartAt ?? Date.now()) - Date.now());
      if (waitMs > 0) {
        await new Promise((r) => window.setTimeout(r, waitMs));
      }

      const collectedPhotos: string[] = [];
      const collectedClips: string[][] = [];
      setLocalPhotos([]);

      for (let shot = 0; shot < totalShots; shot++) {
        if (cancelled) return;
        setActiveShotIndex(shot);

        const burst: string[] = [];
        for (let sec: number = timerSec; sec >= 1; sec--) {
          if (cancelled) return;
          setCountdown(sec);
          soundEngine.playTick(sec === 1);

          // Record burst frames during final 2 seconds
          if (sec <= 2) {
            const b1 = captureFromLocalVideo(
              totalShots >= 8 ? 190 : 240,
              aspect.ratio,
              0.6
            );
            if (b1) burst.push(b1);
            await new Promise((r) => window.setTimeout(r, 340));
            const b2 = captureFromLocalVideo(
              totalShots >= 8 ? 190 : 240,
              aspect.ratio,
              0.6
            );
            if (b2) burst.push(b2);
            await new Promise((r) => window.setTimeout(r, 340));
            const b3 = captureFromLocalVideo(
              totalShots >= 8 ? 190 : 240,
              aspect.ratio,
              0.6
            );
            if (b3) burst.push(b3);
            await new Promise((r) => window.setTimeout(r, 320));
          } else {
            await new Promise((r) => window.setTimeout(r, 1000));
          }
        }

        if (cancelled) return;
        setCountdown(null);
        setIsFlashing(true);
        soundEngine.playShutter();

        const snap = captureFromLocalVideo(
          totalShots >= 8 ? 440 : 580,
          aspect.ratio,
          totalShots >= 8 ? 0.84 : 0.88
        );
        if (snap) {
          collectedPhotos.push(snap);
          const clipped = burst.slice(-5);
          clipped.push(snap);
          collectedClips.push(clipped);
          setLocalPhotos([...collectedPhotos]);
        }

        await new Promise((r) => window.setTimeout(r, 220));
        setIsFlashing(false);

        if (shot < totalShots - 1) {
          await new Promise((r) => window.setTimeout(r, 700));
        }
      }

      setActiveShotIndex(null);
      setCountdown(null);
      setUploading(true);

      await fetch(`/api/live/${encodeURIComponent(roomId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          city: cityInput.trim() || undefined,
          photos: collectedPhotos,
          clips: collectedClips,
        }),
      }).catch(() => {});
    };

    void runSyncShoot();

    return () => {
      cancelled = true;
    };
  }, [room, role, roomId, cityInput, captureFromLocalVideo]);

  // Poll room state + push lightweight preview snapshot for instant fallback
  useEffect(() => {
    let active = true;

    const poll = async () => {
      try {
        const res = await fetch(`/api/live/${encodeURIComponent(roomId)}`, {
          cache: "no-store",
        });
        if (res.status === 404 || res.status === 400) {
          if (active) {
            setNotFound(true);
            setLoading(false);
          }
          return;
        }
        if (!res.ok) return;
        const data = (await res.json()) as { room: LiveRoom };
        if (!active) return;
        setRoom(data.room);
        setLoading(false);

        if (data.room.sessionId) {
          stopAll();
          router.replace(`/?b=${encodeURIComponent(data.room.sessionId)}`);
          return;
        }
      } catch {
        // transient network hiccup
      }
    };

    void poll();
    const pollTimer = window.setInterval(() => void poll(), 500);

    const previewTimer = window.setInterval(() => {
      if (!streamRef.current) return;
      const ratio = room ? getAspectPreset(room.aspect).ratio : 1 / 0.96;
      const preview = captureFromLocalVideo(210, ratio, 0.5);
      if (!preview) return;
      void fetch(`/api/live/${encodeURIComponent(roomId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          preview,
          city: cityInput.trim() || undefined,
        }),
      }).catch(() => {});
    }, 550);

    return () => {
      active = false;
      window.clearInterval(pollTimer);
      window.clearInterval(previewTimer);
    };
  }, [roomId, role, cityInput, room?.aspect, captureFromLocalVideo, router, stopAll]);

  const handleStartLiveShoot = async () => {
    soundEngine.unlock();
    await fetch(`/api/live/${encodeURIComponent(roomId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        role: "host",
        city: cityInput.trim() || undefined,
        startShoot: true,
      }),
    });
  };

  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/?live=${roomId}`
      : "";

  const handleCopyInvite = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: "14th November — Live Booth Together",
          text: "Join my live photo booth room so we can take our strip together right now!",
          url: shareUrl,
        });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      window.prompt("Send this live room link:", shareUrl);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center">
        <div className="text-2xl mb-3 animate-spin-slow">★</div>
        <p className="font-display text-3xl uppercase tracking-tight">
          JOINING LIVE BOOTH...
        </p>
      </div>
    );
  }

  if (notFound || !room) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center max-w-md mx-auto">
        <div className="text-2xl mb-3">★</div>
        <h1 className="font-display text-4xl uppercase tracking-tight mb-2">
          LIVE ROOM NOT FOUND
        </h1>
        <button
          type="button"
          onClick={() => router.push("/")}
          className="mt-4 rounded-full bg-[#141414] text-[#FAF8F3] px-7 py-3 text-xs font-semibold uppercase tracking-[0.14em] cursor-pointer"
        >
          BACK TO HOME
        </button>
      </div>
    );
  }

  const layout = getLayoutPreset(room.layout);
  const totalShots = layout.shotsPerPerson;
  const partnerOnline =
    role === "host"
      ? Boolean(
          room.guestConnectedAt && Date.now() - room.guestConnectedAt < 5000
        )
      : Boolean(
          room.hostConnectedAt && Date.now() - room.hostConnectedAt < 5000
        );

  const remotePreviewSrc =
    role === "host" ? room.guestPreview ?? null : room.hostPreview ?? null;

  const leftPhotos =
    role === "host" ? localPhotos : (room.hostPhotos ?? []);
  const rightPhotos =
    role === "guest" ? localPhotos : (room.guestPhotos ?? []);

  const currentPoseIndex =
    activeShotIndex !== null
      ? activeShotIndex
      : Math.min(totalShots - 1, localPhotos.length);
  const activePrompt =
    POSE_PROMPTS[currentPoseIndex % POSE_PROMPTS.length] ?? POSE_PROMPTS[0];

  return (
    <div className="min-h-screen flex flex-col justify-between">
      <header className="w-full max-w-6xl mx-auto px-5 sm:px-8 pt-5 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => {
            stopAll();
            router.push("/");
          }}
          className="inline-flex items-center gap-2 font-display text-xl sm:text-2xl uppercase tracking-wide text-[#141414] hover:opacity-75 transition cursor-pointer"
        >
          <span className="text-[#D92D20]">★</span> 14th November
        </button>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D92D20]/30 bg-[#D92D20]/10 px-3 py-1.5 text-[10px] font-mono uppercase tracking-wider text-[#B42318]">
            <Radio className="w-3 h-3 animate-pulse" />
            LIVE ROOM · {role.toUpperCase()}
          </span>

          <button
            type="button"
            onClick={() => setMirrored((m) => !m)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#141414]/15 bg-white/55 px-3 py-1.5 text-[11px] font-mono uppercase tracking-wider text-[#141414] hover:bg-white transition cursor-pointer"
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !muted;
              setMuted(next);
              soundEngine.setMuted(next);
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#141414]/15 bg-white/55 px-3 py-1.5 text-[11px] font-mono uppercase tracking-wider text-[#141414] hover:bg-white transition cursor-pointer"
          >
            {muted ? (
              <VolumeX className="w-3.5 h-3.5" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </header>

      <main className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-6 grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] items-center gap-8 lg:gap-10">
        {/* LEFT COLUMN */}
        <section className="flex flex-col items-center lg:items-start text-center lg:text-left order-1">
          <div className="inline-flex items-center gap-2 mb-3">
            <span className="text-2xl leading-none text-[#D92D20] animate-star-twinkle inline-block">
              ★
            </span>
            <p className="font-display text-2xl sm:text-3xl uppercase tracking-wide text-[#141414] leading-none">
              14th November
            </p>
          </div>

          <h1 className="font-display text-4xl sm:text-5xl uppercase tracking-tight leading-[0.94] text-[#141414] mb-3">
            {room.status === "shooting"
              ? "LIVE SHOOT!"
              : partnerOnline
                ? "BOTH READY!"
                : "WAITING FOR PARTNER"}
          </h1>

          <p className="text-sm text-[#57534A] leading-relaxed mb-4 max-w-xs">
            {uploading
              ? "Uploading your half and merging your live strip..."
              : room.status === "shooting"
                ? `Synced ${room.timerSeconds}s countdown across both screens!`
                : partnerOnline
                  ? role === "host"
                    ? "Your friend is live in the booth with you! Hit Start when you're both ready."
                    : "You're connected live! Wait for your host to hit Start."
                  : "Send this live room link so both cameras appear side-by-side in real time."}
          </p>

          {room.status !== "shooting" && !uploading && (
            <div className="flex flex-col gap-3 w-full max-w-[270px] mx-auto lg:mx-0">
              <input
                type="text"
                value={cityInput}
                onChange={(e) => setCityInput(e.target.value)}
                placeholder="Your city (optional)"
                maxLength={28}
                className="w-full rounded-full border border-[#141414]/20 bg-white/75 px-4 py-2 text-xs text-[#141414] placeholder:text-[#8A857A] focus:outline-none focus:border-[#141414]"
              />

              {role === "host" && (
                <button
                  type="button"
                  onClick={handleStartLiveShoot}
                  disabled={!cameraReady}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#141414] text-[#FAF8F3] px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#2a2a2a] transition cursor-pointer disabled:opacity-50"
                >
                  <Camera className="w-4 h-4" />
                  {partnerOnline ? "START LIVE SHOOT" : "START ANYWAY"}
                </button>
              )}

              {role === "host" && !partnerOnline && (
                <div className="flex flex-col items-center lg:items-start gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={handleCopyInvite}
                    className="inline-flex items-center gap-2 rounded-full border border-[#141414]/20 bg-white/80 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#141414] hover:bg-white cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        LINK COPIED
                      </>
                    ) : (
                      <>
                        <Share2 className="w-3.5 h-3.5" />
                        INVITE LINK
                      </>
                    )}
                  </button>

                  <div className="flex items-center gap-2 rounded-lg border border-[#141414]/15 bg-white/60 px-3 py-1.5 w-full">
                    <Link2 className="w-3.5 h-3.5 shrink-0 text-[#6B675E]" />
                    <span className="font-mono text-[10px] text-[#4A4740] truncate select-all">
                      {shareUrl}
                    </span>
                  </div>

                  {shareUrl && <QrCodeBox url={shareUrl} size={102} />}
                </div>
              )}
            </div>
          )}

          {cameraError && (
            <div className="mt-4 max-w-xs rounded-xl border border-[#D92D20]/30 bg-[#D92D20]/10 px-3.5 py-2.5 text-xs text-[#912018]">
              {cameraError}
            </div>
          )}
        </section>

        {/* CENTER STRIP */}
        <section className="flex justify-center order-2">
          <TornPaperStrip
            leftPhotos={leftPhotos}
            rightPhotos={rightPhotos}
            activeSide={role === "host" ? "left" : "right"}
            activeShotIndex={
              activeShotIndex !== null
                ? activeShotIndex
                : localPhotos.length < totalShots
                  ? localPhotos.length
                  : null
            }
            remoteSide={role === "host" ? "right" : "left"}
            remoteVideoRef={remoteVideoRef}
            remotePreviewSrc={remotePreviewSrc}
            hasRemoteVideoStream={hasRemoteStream}
            countdown={countdown}
            isFlashing={isFlashing}
            mirrored={mirrored}
            videoRef={localVideoRef}
            layoutId={room.layout}
            aspectId={room.aspect}
            patternId={room.pattern}
            leftCity={room.hostCity}
            rightCity={room.guestCity}
          />
        </section>

        {/* RIGHT COLUMN */}
        <section className="flex flex-col items-center lg:items-start text-center lg:text-left order-3">
          <div className="max-w-[230px]">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#6B675E] mb-1.5">
              POSE {currentPoseIndex + 1} / {totalShots}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl uppercase tracking-tight leading-[0.98] text-[#141414] mb-1.5">
              {activePrompt.cue}
            </h2>
            <p className="text-xs text-[#6B675E] mb-3.5">{activePrompt.hint}</p>

            <div
              style={{
                gridTemplateColumns: `repeat(${totalShots}, minmax(0, 1fr))`,
              }}
              className="grid gap-1.5 w-40 mx-auto lg:mx-0"
            >
              {Array.from({ length: totalShots }, (_, i) => (
                <div
                  key={i}
                  className={`h-[3px] rounded-full ${
                    i <= currentPoseIndex ? "bg-[#141414]" : "bg-[#141414]/20"
                  }`}
                />
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="w-full max-w-6xl mx-auto px-5 pb-4 text-center font-mono text-[10px] uppercase tracking-[0.16em] text-[#8A857A]">
        LIVE TOGETHER · {layout.label} · {room.timerSeconds}S SYNCED TIMER
      </footer>
    </div>
  );
}
