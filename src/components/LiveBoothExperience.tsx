"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Camera,
  Check,
  FlipHorizontal2,
  Link2,
  Mic,
  MicOff,
  Printer,
  Radio,
  RotateCcw,
  Share2,
  Volume2,
  VolumeX,
  Wifi,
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

const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun.cloudflare.com:3478" },
  ...(process.env.NEXT_PUBLIC_TURN_URL
    ? [
        {
          urls: process.env.NEXT_PUBLIC_TURN_URL,
          username: process.env.NEXT_PUBLIC_TURN_USERNAME,
          credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL,
        },
      ]
    : []),
];

function waitForIceGathering(
  pc: RTCPeerConnection,
  timeoutMs = 950
): Promise<void> {
  if (pc.iceGatheringState === "complete") {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      pc.removeEventListener("icegatheringstatechange", onState);
      resolve();
    };
    const onState = () => {
      if (pc.iceGatheringState === "complete") finish();
    };
    pc.addEventListener("icegatheringstatechange", onState);
    window.setTimeout(finish, timeoutMs);
  });
}

export function LiveBoothExperience({ roomId }: LiveBoothExperienceProps) {
  const router = useRouter();

  const [role, setRole] = useState<"host" | "guest" | null>(null);
  const [room, setRoom] = useState<LiveRoom | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [cityInput, setCityInput] = useState("");
  const [mirrored, setMirrored] = useState(true);
  const [micMuted, setMicMuted] = useState(false);
  const [beepsMuted, setBeepsMuted] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);

  const [localPhotos, setLocalPhotos] = useState<string[]>([]);
  const [activeShotIndex, setActiveShotIndex] = useState<number | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [isFlashing, setIsFlashing] = useState(false);
  const [hasRemoteStream, setHasRemoteStream] = useState(false);
  const [connectionLabel, setConnectionLabel] = useState<
    "connecting" | "hd-p2p" | "fallback"
  >("connecting");
  const [uploading, setUploading] = useState(false);
  const [startingShoot, setStartingShoot] = useState(false);
  const [shootError, setShootError] = useState<string | null>(null);

  const localCallVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteCallVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);

  const roomRef = useRef<LiveRoom | null>(null);
  const cityInputRef = useRef(cityInput);
  const mirroredRef = useRef(mirrored);
  const shootStartedRef = useRef<number | null>(null);
  const appliedAnswerRef = useRef(false);
  const appliedOfferRef = useRef(false);
  const appliedIceCountRef = useRef(0);
  const pendingIceBufferRef = useRef<string[]>([]);
  const iceFlushTimerRef = useRef<number | null>(null);
  const hasRemoteStreamRef = useRef(false);
  const p2pConnectedRef = useRef(false);
  const mountedRef = useRef(true);
  const localClipsRef = useRef<string[][]>([]);
  const clipsUploadedForRef = useRef<string | null>(null);
  const clipsPromiseRef = useRef<Promise<unknown> | null>(null);
  const patchQueueRef = useRef<Promise<unknown>>(Promise.resolve());

  const enqueuePatch = useCallback(
    (payload: Record<string, unknown>): Promise<Response | null> => {
      const task = patchQueueRef.current
        .catch(() => {})
        .then(() =>
          fetch(`/api/live/${encodeURIComponent(roomId)}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          }).catch(() => null)
        );
      patchQueueRef.current = task;
      return task;
    },
    [roomId]
  );

  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  useEffect(() => {
    cityInputRef.current = cityInput;
  }, [cityInput]);

  useEffect(() => {
    mirroredRef.current = mirrored;
  }, [mirrored]);

  useEffect(() => {
    hasRemoteStreamRef.current = hasRemoteStream;
  }, [hasRemoteStream]);

  useEffect(() => {
    const savedRole = window.sessionStorage.getItem(`live_role_${roomId}`);
    setRole(savedRole === "host" ? "host" : "guest");
  }, [roomId]);

  const stopAll = useCallback(() => {
    mountedRef.current = false;
    if (iceFlushTimerRef.current) {
      window.clearTimeout(iceFlushTimerRef.current);
      iceFlushTimerRef.current = null;
    }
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

  const ensureCameraAndMic = useCallback(async (): Promise<MediaStream | null> => {
    setCameraError(null);
    if (streamRef.current) {
      setCameraReady(true);
      return streamRef.current;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        "Camera & mic require a modern browser over HTTPS (or localhost)."
      );
      return null;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30, max: 30 },
        },
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;
      setCameraReady(true);
      if (localCallVideoRef.current) {
        localCallVideoRef.current.srcObject = stream;
        await localCallVideoRef.current.play().catch(() => {});
      }
      return stream;
    } catch {
      try {
        const videoOnly = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: "user",
            width: { ideal: 640 },
            height: { ideal: 480 },
            frameRate: { ideal: 30, max: 30 },
          },
          audio: false,
        });
        streamRef.current = videoOnly;
        setCameraReady(true);
        setMicMuted(true);
        if (localCallVideoRef.current) {
          localCallVideoRef.current.srcObject = videoOnly;
          await localCallVideoRef.current.play().catch(() => {});
        }
        return videoOnly;
      } catch {
        setCameraError(
          "Could not access your camera. Please grant camera permission."
        );
        return null;
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void ensureCameraAndMic();
    return () => stopAll();
  }, [ensureCameraAndMic, stopAll]);

  const playRemoteElement = useCallback((vid: HTMLVideoElement) => {
    vid
      .play()
      .then(() => setAudioBlocked(false))
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "NotAllowedError") {
          vid.muted = true;
          setAudioBlocked(true);
          void vid.play().catch(() => {});
        }
      });
  }, []);

  // Automatically unmute incoming voice audio on the user's first tap anywhere
  useEffect(() => {
    if (!audioBlocked) return;
    const unlock = () => {
      if (remoteCallVideoRef.current) {
        remoteCallVideoRef.current.muted = false;
        void remoteCallVideoRef.current
          .play()
          .then(() => setAudioBlocked(false))
          .catch(() => {});
      }
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, [audioBlocked]);

  const attachVideoStreams = useCallback(() => {
    if (localCallVideoRef.current && streamRef.current) {
      if (localCallVideoRef.current.srcObject !== streamRef.current) {
        localCallVideoRef.current.srcObject = streamRef.current;
      }
      void localCallVideoRef.current.play().catch(() => {});
    }
    if (remoteCallVideoRef.current && remoteStreamRef.current) {
      if (remoteCallVideoRef.current.srcObject !== remoteStreamRef.current) {
        remoteCallVideoRef.current.srcObject = remoteStreamRef.current;
      }
      playRemoteElement(remoteCallVideoRef.current);
    }
  }, [playRemoteElement]);

  useEffect(() => {
    attachVideoStreams();
  }, [attachVideoStreams, cameraReady, hasRemoteStream, loading]);

  const toggleMic = () => {
    const next = !micMuted;
    setMicMuted(next);
    if (streamRef.current) {
      streamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !next;
      });
    }
  };

  const toggleMirror = () => {
    const next = !mirrored;
    setMirrored(next);
    if (role) {
      void enqueuePatch({ role, mirrored: next });
    }
  };

  const handleEnableRemoteAudio = () => {
    if (!remoteCallVideoRef.current) return;
    remoteCallVideoRef.current.muted = false;
    remoteCallVideoRef.current
      .play()
      .then(() => setAudioBlocked(false))
      .catch(() => {});
  };

  const captureFromLocalVideo = useCallback(
    (outW: number, ratio: number, quality = 0.85): string | null => {
      const video = localCallVideoRef.current;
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
      if (mirroredRef.current) {
        ctx.translate(outW, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, outW, outH);
      ctx.restore();

      return canvas.toDataURL("image/jpeg", quality);
    },
    []
  );

  const flushIceCandidates = useCallback(
    async (activeRole: "host" | "guest") => {
      if (pendingIceBufferRef.current.length === 0) return;
      const batch = [...pendingIceBufferRef.current];
      pendingIceBufferRef.current = [];
      await enqueuePatch({
        role: activeRole,
        iceCandidates: batch,
      });
    },
    [enqueuePatch]
  );

  useEffect(() => {
    if (!role || !room || !cameraReady || !streamRef.current || pcRef.current) {
      return;
    }

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    pcRef.current = pc;

    streamRef.current.getTracks().forEach((track) => {
      pc.addTrack(track, streamRef.current!);
    });

    pc.ontrack = (event) => {
      let remoteStream = event.streams[0];
      if (!remoteStream) {
        if (!remoteStreamRef.current) {
          remoteStreamRef.current = new MediaStream();
        }
        remoteStreamRef.current.addTrack(event.track);
        remoteStream = remoteStreamRef.current;
      } else {
        remoteStreamRef.current = remoteStream;
      }

      setHasRemoteStream(true);
      if (remoteCallVideoRef.current) {
        remoteCallVideoRef.current.srcObject = remoteStream;
        playRemoteElement(remoteCallVideoRef.current);
      }
    };

    const handleIceOrConnChange = () => {
      if (
        pc.connectionState === "connected" ||
        pc.iceConnectionState === "connected" ||
        pc.iceConnectionState === "completed"
      ) {
        p2pConnectedRef.current = true;
        setConnectionLabel("hd-p2p");
      } else if (
        pc.connectionState === "failed" ||
        pc.iceConnectionState === "failed"
      ) {
        p2pConnectedRef.current = false;
        setConnectionLabel("fallback");
      }
    };

    pc.onconnectionstatechange = handleIceOrConnChange;
    pc.oniceconnectionstatechange = handleIceOrConnChange;

    pc.onicecandidate = (event) => {
      if (!event.candidate) return;
      pendingIceBufferRef.current.push(
        JSON.stringify(event.candidate.toJSON())
      );
      if (!iceFlushTimerRef.current) {
        iceFlushTimerRef.current = window.setTimeout(() => {
          iceFlushTimerRef.current = null;
          void flushIceCandidates(role);
        }, 300);
      }
    };

    if (role === "host") {
      pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
      })
        .then(async (offer) => {
          await pc.setLocalDescription(offer);
          await waitForIceGathering(pc, 950);
          const bundledOffer = pc.localDescription ?? offer;
          await enqueuePatch({
            role: "host",
            mirrored: mirroredRef.current,
            offerSdp: JSON.stringify(bundledOffer),
          });
        })
        .catch(() => {});
    } else {
      void enqueuePatch({
        role: "guest",
        mirrored: mirroredRef.current,
      });
    }
  }, [role, room, cameraReady, flushIceCandidates, enqueuePatch]);

  useEffect(() => {
    const pc = pcRef.current;
    if (!pc || !room || !role) return;

    if (role === "guest" && room.offerSdp && !appliedOfferRef.current) {
      appliedOfferRef.current = true;
      const offer = JSON.parse(room.offerSdp) as RTCSessionDescriptionInit;
      pc.setRemoteDescription(offer)
        .then(() => pc.createAnswer())
        .then(async (answer) => {
          await pc.setLocalDescription(answer);
          await waitForIceGathering(pc, 950);
          const bundledAnswer = pc.localDescription ?? answer;
          await enqueuePatch({
            role: "guest",
            mirrored: mirroredRef.current,
            answerSdp: JSON.stringify(bundledAnswer),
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
    if (
      incomingIce &&
      incomingIce.length > appliedIceCountRef.current &&
      pc.remoteDescription
    ) {
      const slice = incomingIce.slice(appliedIceCountRef.current);
      appliedIceCountRef.current = incomingIce.length;
      slice.forEach((raw) => {
        try {
          const cand = JSON.parse(raw) as RTCIceCandidateInit;
          void pc.addIceCandidate(cand).catch(() => {});
        } catch {
          // ignore malformed candidate
        }
      });
    }
  }, [room, role, roomId]);

  const shootStatus = room?.status;
  const shootStartAt = room?.shootStartAt;

  useEffect(() => {
    if (!role || shootStatus !== "shooting" || !shootStartAt) return;
    if (shootStartedRef.current === shootStartAt) return;
    shootStartedRef.current = shootStartAt;

    const currentRoom = roomRef.current;
    if (!currentRoom) return;

    const layout = getLayoutPreset(currentRoom.layout);
    const aspect = getAspectPreset(currentRoom.aspect);
    const totalShots = layout.shotsPerPerson;
    const timerSec = currentRoom.timerSeconds ?? 5;

    const runSyncShoot = async () => {
      const waitMs = Math.min(1800, Math.max(0, shootStartAt - Date.now()));
      if (waitMs > 0) {
        await new Promise((r) => window.setTimeout(r, waitMs));
      }

      const collectedPhotos: string[] = [];
      const collectedClips: string[][] = [];
      setLocalPhotos([]);
      setUploading(false);

      for (let shot = 0; shot < totalShots; shot++) {
        if (!mountedRef.current) return;
        setActiveShotIndex(shot);

        const burst: string[] = [];
        for (let sec: number = timerSec; sec >= 1; sec--) {
          if (!mountedRef.current) return;
          setCountdown(sec);
          soundEngine.playTick(sec === 1);

          if (sec <= 3) {
            const b = captureFromLocalVideo(
              totalShots >= 8 ? 190 : 240,
              aspect.ratio,
              0.56
            );
            if (b) burst.push(b);
          }
          await new Promise((r) => window.setTimeout(r, 1000));
        }

        if (!mountedRef.current) return;
        setCountdown(null);
        setIsFlashing(true);
        soundEngine.playShutter();

        const snap = captureFromLocalVideo(
          totalShots >= 8 ? 380 : 460,
          aspect.ratio,
          totalShots >= 8 ? 0.78 : 0.82
        );
        if (snap) {
          collectedPhotos.push(snap);
          const clipped = burst.slice(-4);
          clipped.push(snap);
          collectedClips.push(clipped);
          setLocalPhotos([...collectedPhotos]);

          // Sync cumulative photos so far so earlier frames can never be lost
          void enqueuePatch({
            role,
            mirrored: mirroredRef.current,
            partialPhotos: [...collectedPhotos],
          });
        }

        await new Promise((r) => window.setTimeout(r, 220));
        setIsFlashing(false);

        if (shot < totalShots - 1) {
          await new Promise((r) => window.setTimeout(r, 650));
        }
      }

      setActiveShotIndex(null);
      setCountdown(null);
      if (collectedPhotos.length !== totalShots) {
        if (mountedRef.current) {
          setShootError(
            "Camera capture did not finish all poses. Please try again."
          );
        }
        return;
      }

      localClipsRef.current = collectedClips;
      clipsUploadedForRef.current = null;
      setUploading(true);

      try {
        const payload = {
          role,
          mirrored: mirroredRef.current,
          city: cityInputRef.current.trim() || undefined,
          photos: collectedPhotos,
        };
        let res = await enqueuePatch(payload);
        if (!res || !res.ok) {
          await new Promise((r) => window.setTimeout(r, 400));
          res = await enqueuePatch(payload);
        }
        if (res && res.ok) {
          const data = (await res.json()) as { room: LiveRoom };
          if (mountedRef.current) setRoom(data.room);
        } else if (mountedRef.current) {
          setShootError("Failed to upload your half. Please click Shoot Again.");
        }
      } finally {
        if (mountedRef.current) setUploading(false);
      }
    };

    void runSyncShoot();
  }, [
    shootStatus,
    shootStartAt,
    role,
    captureFromLocalVideo,
    enqueuePatch,
  ]);

  // Background upload burst clips once sessionId is ready so Print button appears instantaneously
  useEffect(() => {
    const sid = room?.sessionId;
    if (!sid || !role || localClipsRef.current.length === 0) return;
    if (clipsUploadedForRef.current === sid) return;
    clipsUploadedForRef.current = sid;

    const clipsBody =
      role === "host"
        ? { leftClips: localClipsRef.current }
        : { rightClips: localClipsRef.current };

    const uploadPromise = fetch(`/api/sessions/${encodeURIComponent(sid)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(clipsBody),
    }).catch(() => {});
    clipsPromiseRef.current = uploadPromise;
  }, [room?.sessionId, role]);

  // Serialized polling loop (zero overlapping requests, lite mode once HD WebRTC connects)
  useEffect(() => {
    if (!role) return;
    let active = true;
    const joinedAt = Date.now();
    let pollTimeout: number | null = null;
    let fallbackTimeout: number | null = null;

    const pollLoop = async () => {
      if (!active) return;
      try {
        const useLite = p2pConnectedRef.current ? "?lite=1" : "";
        const res = await fetch(
          `/api/live/${encodeURIComponent(roomId)}${useLite}`,
          { cache: "no-store" }
        );
        if (res.status === 404 || res.status === 400) {
          if (active) {
            setNotFound(true);
            setLoading(false);
          }
          return;
        }
        if (res.ok && active) {
          const data = (await res.json()) as { room: LiveRoom };
          setRoom(data.room);
          setLoading(false);
        }
      } catch {
        // transient network hiccup
      }

      if (!active) return;
      const curStatus = roomRef.current?.status;
      const nextMs =
        curStatus === "shooting"
          ? 500
          : p2pConnectedRef.current
            ? 950
            : 650;
      pollTimeout = window.setTimeout(() => void pollLoop(), nextMs);
    };

    const fallbackLoop = async () => {
      if (!active) return;
      if (!p2pConnectedRef.current) {
        const elapsed = Date.now() - joinedAt;
        const shouldSendPreview = Boolean(streamRef.current) && elapsed > 5500;
        if (shouldSendPreview) {
          setConnectionLabel((prev) =>
            prev === "hd-p2p" ? prev : "fallback"
          );
        }

        const curRoom = roomRef.current;
        const ratio = curRoom ? getAspectPreset(curRoom.aspect).ratio : 1 / 0.96;
        const preview = shouldSendPreview
          ? captureFromLocalVideo(210, ratio, 0.5)
          : undefined;

        if (shouldSendPreview) {
          await enqueuePatch({
            role,
            preview,
            city: cityInputRef.current.trim() || undefined,
          });
        }
      }

      if (!active || p2pConnectedRef.current) return;
      fallbackTimeout = window.setTimeout(() => void fallbackLoop(), 950);
    };

    void pollLoop();
    fallbackTimeout = window.setTimeout(() => void fallbackLoop(), 1800);

    return () => {
      active = false;
      if (pollTimeout) window.clearTimeout(pollTimeout);
      if (fallbackTimeout) window.clearTimeout(fallbackTimeout);
    };
  }, [roomId, role, captureFromLocalVideo, enqueuePatch]);

  const handleStartLiveShoot = async () => {
    soundEngine.unlock();
    handleEnableRemoteAudio();
    setShootError(null);
    setStartingShoot(true);
    setLocalPhotos([]);
    try {
      const res = await enqueuePatch({
        role: "host",
        mirrored,
        city: cityInput.trim() || undefined,
        startShoot: true,
      });
      if (!res || !res.ok) {
        const errData = res
          ? ((await res.json().catch(() => ({}))) as { error?: string })
          : {};
        setShootError(
          errData.error || "Could not start the booth shoot. Please try again."
        );
        return;
      }
      const data = (await res.json()) as { room: LiveRoom };
      if (mountedRef.current) {
        setRoom(data.room);
      }
    } catch {
      setShootError("Could not start the booth shoot. Please try again.");
    } finally {
      if (mountedRef.current) setStartingShoot(false);
    }
  };

  const handleOpenPrinter = async () => {
    if (!room?.sessionId) return;
    if (clipsPromiseRef.current) {
      await Promise.race([
        clipsPromiseRef.current,
        new Promise((r) => window.setTimeout(r, 1200)),
      ]);
    }
    stopAll();
    router.push(`/?b=${encodeURIComponent(room.sessionId)}`);
  };

  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/?live=${roomId}`
      : "";

  const handleCopyInvite = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: "14th November — Live Video Booth",
          text: "Join my live video call photo booth so we can pose together right now!",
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

  if (loading || !role) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center">
        <div className="text-2xl mb-3 animate-spin-slow">★</div>
        <p className="font-display text-3xl uppercase tracking-tight">
          JOINING VIDEO BOOTH...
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
          hasRemoteStream ||
            (room.guestConnectedAt && Date.now() - room.guestConnectedAt < 7000)
        )
      : Boolean(
          hasRemoteStream ||
            (room.hostConnectedAt && Date.now() - room.hostConnectedAt < 7000)
        );

  const remotePreviewSrc =
    role === "host" ? room.guestPreview ?? null : room.hostPreview ?? null;
  const remoteMirrored =
    role === "host"
      ? (room.guestMirrored ?? true)
      : (room.hostMirrored ?? true);

  const leftPhotos =
    role === "host"
      ? localPhotos.length > 0
        ? localPhotos
        : (room.hostPhotos ?? [])
      : (room.hostPhotos ?? []);
  const rightPhotos =
    role === "guest"
      ? localPhotos.length > 0
        ? localPhotos
        : (room.guestPhotos ?? [])
      : (room.guestPhotos ?? []);

  const currentPoseIndex =
    activeShotIndex !== null
      ? activeShotIndex
      : Math.min(totalShots - 1, Math.max(0, localPhotos.length - 1));
  const activePrompt =
    POSE_PROMPTS[currentPoseIndex % POSE_PROMPTS.length] ?? POSE_PROMPTS[0];

  const myLabel =
    cityInput.trim() ||
    (role === "host" ? room.hostCity || "You (Host)" : room.guestCity || "You");
  const partnerLabel =
    role === "host"
      ? room.guestCity || "Your Other Half"
      : room.hostCity || "Host";

  const isCompleted = Boolean(room.sessionId);

  return (
    <div className="min-h-screen flex flex-col justify-between">
      {/* Top Call Bar */}
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-8 pt-4 flex flex-wrap items-center justify-between gap-3">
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

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-mono uppercase tracking-wider ${
              connectionLabel === "hd-p2p"
                ? "border-emerald-700/25 bg-emerald-500/10 text-emerald-800"
                : "border-[#D92D20]/30 bg-[#D92D20]/10 text-[#B42318]"
            }`}
          >
            {connectionLabel === "hd-p2p" ? (
              <Wifi className="w-3 h-3" />
            ) : (
              <Radio className="w-3 h-3 animate-pulse" />
            )}
            {connectionLabel === "hd-p2p"
              ? "HD VIDEO CALL"
              : partnerOnline
                ? "CONNECTING HD..."
                : "WAITING FOR PARTNER"}
          </span>

          <button
            type="button"
            onClick={toggleMic}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-mono uppercase tracking-wider transition cursor-pointer ${
              micMuted
                ? "border-[#D92D20]/35 bg-[#D92D20]/10 text-[#B42318]"
                : "border-[#141414]/15 bg-white/70 text-[#141414] hover:bg-white"
            }`}
            title="Mute / Unmute your microphone"
          >
            {micMuted ? (
              <MicOff className="w-3.5 h-3.5" />
            ) : (
              <Mic className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">
              {micMuted ? "MIC OFF" : "MIC ON"}
            </span>
          </button>

          <button
            type="button"
            onClick={toggleMirror}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-mono uppercase tracking-wider transition cursor-pointer ${
              mirrored
                ? "border-[#141414] bg-[#141414] text-[#FAF8F3]"
                : "border-[#141414]/15 bg-white/70 text-[#141414] hover:bg-white"
            }`}
            title="Mirror your camera for both of you"
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {mirrored ? "MIRRORED" : "NORMAL"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !beepsMuted;
              setBeepsMuted(next);
              soundEngine.setMuted(next);
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#141414]/15 bg-white/70 px-3 py-1.5 text-[11px] font-mono uppercase tracking-wider text-[#141414] hover:bg-white transition cursor-pointer"
            title="Mute countdown beeps"
          >
            {beepsMuted ? (
              <VolumeX className="w-3.5 h-3.5" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </header>

      {/* Main Live Video Call + Strip Stage */}
      <main className="w-full max-w-6xl mx-auto px-4 sm:px-8 py-5 grid grid-cols-1 lg:grid-cols-[1fr_auto] items-center gap-8">
        {/* LEFT: SIDE-BY-SIDE HD VIDEO CALL STAGE */}
        <section className="flex flex-col items-center gap-4">
          <div className="relative w-full max-w-2xl rounded-[26px] border border-[#141414]/15 bg-[#FAF8F3] p-3 sm:p-4 shadow-[0_20px_50px_rgba(20,20,20,0.12)]">
            <div className="flex items-center justify-center mb-3">
              <div className="inline-flex items-center gap-2.5 rounded-full border border-[#141414]/12 bg-white px-4 py-1 font-mono text-[10px] uppercase tracking-[0.18em] text-[#57534A]">
                <span>LOOK HERE</span>
                <span className="w-2.5 h-2.5 rounded-full bg-[#141414] ring-2 ring-[#141414]/15" />
                <span>SMILE</span>
              </div>
            </div>

            {/* Dual Side-by-Side Live Video Call Windows */}
            <div className="relative grid grid-cols-2 gap-1.5 rounded-2xl overflow-hidden bg-[#111111] p-1">
              {/* LEFT VIDEO: HOST */}
              <div className="relative aspect-[3/4] sm:aspect-[4/4.4] bg-[#161616] overflow-hidden rounded-l-xl">
                {role === "host" ? (
                  <video
                    ref={localCallVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`w-full h-full object-cover ${
                      mirrored ? "-scale-x-100" : ""
                    }`}
                  />
                ) : hasRemoteStream ? (
                  <video
                    ref={remoteCallVideoRef}
                    autoPlay
                    playsInline
                    onPlaying={() => {
                      p2pConnectedRef.current = true;
                      setConnectionLabel("hd-p2p");
                    }}
                    className={`w-full h-full object-cover ${
                      remoteMirrored ? "-scale-x-100" : ""
                    }`}
                  />
                ) : remotePreviewSrc ? (
                  <img
                    src={remotePreviewSrc}
                    alt="Host live video"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center font-mono text-[10px] uppercase tracking-wider text-white/50 px-3 text-center">
                    WAITING FOR HOST VIDEO...
                  </div>
                )}

                <span className="absolute bottom-2.5 left-2.5 rounded-full bg-white/90 px-3 py-1 text-[11px] font-semibold text-[#141414] shadow-sm">
                  {role === "host" ? myLabel : partnerLabel}
                </span>
              </div>

              {/* RIGHT VIDEO: GUEST */}
              <div className="relative aspect-[3/4] sm:aspect-[4/4.4] bg-[#161616] overflow-hidden rounded-r-xl">
                {role === "guest" ? (
                  <video
                    ref={localCallVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`w-full h-full object-cover ${
                      mirrored ? "-scale-x-100" : ""
                    }`}
                  />
                ) : hasRemoteStream ? (
                  <video
                    ref={remoteCallVideoRef}
                    autoPlay
                    playsInline
                    onPlaying={() => {
                      p2pConnectedRef.current = true;
                      setConnectionLabel("hd-p2p");
                    }}
                    className={`w-full h-full object-cover ${
                      remoteMirrored ? "-scale-x-100" : ""
                    }`}
                  />
                ) : remotePreviewSrc ? (
                  <img
                    src={remotePreviewSrc}
                    alt="Partner live video"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-2 font-mono text-[10px] uppercase tracking-wider text-white/55 px-3 text-center">
                    <Radio className="w-4 h-4 text-white/40 animate-pulse" />
                    <span>
                      {partnerOnline
                        ? "CONNECTING VIDEO..."
                        : "SHARE LINK FOR PARTNER"}
                    </span>
                  </div>
                )}

                <span className="absolute bottom-2.5 left-2.5 rounded-full bg-white/90 px-3 py-1 text-[11px] font-semibold text-[#141414] shadow-sm">
                  {role === "guest" ? myLabel : partnerLabel}
                </span>
              </div>

              {/* CENTERED COUNTDOWN & POSE CUE OVERLAY */}
              {countdown !== null && countdown > 0 && (
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none z-20">
                  <div className="w-20 h-20 rounded-full bg-black/55 backdrop-blur-sm border border-white/30 flex items-center justify-center shadow-xl">
                    <span className="font-display text-5xl text-white leading-none">
                      {countdown}
                    </span>
                  </div>
                  <span className="mt-2 rounded-full bg-black/65 px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-white">
                    {activePrompt.cue}
                  </span>
                </div>
              )}

              {isFlashing && (
                <div className="absolute inset-0 bg-white animate-flash pointer-events-none z-30" />
              )}
            </div>

            {/* CALL CONTROLS BAR */}
            <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#6B675E]">
                  {isCompleted
                    ? "STRIP READY ★ CLICK PRINT TO CUSTOMIZE & SAVE"
                    : room.status === "shooting" && activeShotIndex !== null
                      ? `POSE ${activeShotIndex + 1} OF ${totalShots} · ${activePrompt.cue}`
                      : uploading || room.status === "shooting"
                        ? "MERGING BOTH HALVES..."
                        : partnerOnline
                          ? "BOTH CONNECTED · READY TO POSE"
                          : "INVITE YOUR FRIEND TO JOIN THIS CALL"}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {audioBlocked && hasRemoteStream && (
                  <button
                    type="button"
                    onClick={handleEnableRemoteAudio}
                    className="inline-flex items-center gap-1.5 rounded-full bg-amber-500 text-white px-4 py-2 text-[11px] font-semibold uppercase tracking-wider cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    TAP FOR VOICE AUDIO
                  </button>
                )}

                {isCompleted ? (
                  <>
                    <button
                      type="button"
                      onClick={handleOpenPrinter}
                      className="inline-flex items-center gap-2 rounded-full bg-[#D92D20] text-white px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] hover:bg-[#b92318] shadow-md transition cursor-pointer"
                    >
                      <Printer className="w-4 h-4" />
                      PRINT OUR STRIP ★
                    </button>

                    {role === "host" && (
                      <button
                        type="button"
                        onClick={handleStartLiveShoot}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#141414]/20 bg-white px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#141414] hover:bg-[#141414]/5 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        SHOOT AGAIN
                      </button>
                    )}
                  </>
                ) : (
                  room.status !== "shooting" &&
                  !uploading && (
                    <>
                      <input
                        type="text"
                        value={cityInput}
                        onChange={(e) => setCityInput(e.target.value)}
                        placeholder="Your name / city"
                        maxLength={24}
                        className="w-36 rounded-full border border-[#141414]/20 bg-white px-3.5 py-2 text-xs text-[#141414] placeholder:text-[#8A857A] focus:outline-none focus:border-[#141414]"
                      />

                      {role === "host" && (
                        <button
                          type="button"
                          onClick={handleStartLiveShoot}
                          disabled={!cameraReady || startingShoot}
                          className="inline-flex items-center gap-2 rounded-full bg-[#141414] text-[#FAF8F3] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] hover:bg-[#2a2a2a] transition cursor-pointer disabled:opacity-50"
                        >
                          <Camera className="w-4 h-4" />
                          {startingShoot ? "STARTING..." : "START BOOTH"}
                        </button>
                      )}
                    </>
                  )
                )}
              </div>
            </div>

            {role === "host" && !partnerOnline && (
              <div className="mt-4 pt-3.5 border-t border-[#141414]/10 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex flex-col gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={handleCopyInvite}
                    className="inline-flex items-center justify-center gap-2 rounded-full border border-[#141414] bg-white px-5 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#141414] hover:bg-[#141414]/5 cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        CALL LINK COPIED
                      </>
                    ) : (
                      <>
                        <Share2 className="w-3.5 h-3.5" />
                        COPY CALL LINK
                      </>
                    )}
                  </button>
                  <div className="flex items-center gap-2 rounded-lg border border-[#141414]/15 bg-white/80 px-3 py-1.5 max-w-xs">
                    <Link2 className="w-3.5 h-3.5 shrink-0 text-[#6B675E]" />
                    <span className="font-mono text-[10px] text-[#4A4740] truncate select-all">
                      {shareUrl}
                    </span>
                  </div>
                </div>

                {shareUrl && <QrCodeBox url={shareUrl} size={88} />}
              </div>
            )}

            {(cameraError || shootError) && (
              <div className="mt-3 rounded-xl border border-[#D92D20]/30 bg-[#D92D20]/10 px-3.5 py-2 text-xs text-[#912018]">
                {cameraError || shootError}
              </div>
            )}
          </div>
        </section>

        {/* RIGHT: LIVE PHOTO STRIP PREVIEW FILLING IN */}
        <section className="flex flex-col items-center justify-center gap-3">
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#6B675E]">
            YOUR STRIP · {layout.label}
          </span>
          <TornPaperStrip
            leftPhotos={leftPhotos}
            rightPhotos={rightPhotos}
            layoutId={room.layout}
            aspectId={room.aspect}
            patternId={room.pattern}
            leftCity={room.hostCity}
            rightCity={room.guestCity}
            compact
            showFooter
          />
          {isCompleted && (
            <button
              type="button"
              onClick={handleOpenPrinter}
              className="inline-flex items-center gap-2 rounded-full bg-[#141414] text-[#FAF8F3] px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] hover:bg-[#2a2a2a] transition cursor-pointer shadow"
            >
              <Printer className="w-3.5 h-3.5" />
              PRINT & CUSTOMIZE
            </button>
          )}
        </section>
      </main>

      <footer className="w-full max-w-6xl mx-auto px-5 pb-4 text-center font-mono text-[10px] uppercase tracking-[0.16em] text-[#8A857A]">
        LIVE VIDEO BOOTH · {layout.label} · {room.timerSeconds}S SYNCED TIMER
      </footer>
    </div>
  );
}
