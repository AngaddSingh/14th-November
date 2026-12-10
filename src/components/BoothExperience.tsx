"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Camera,
  Check,
  FlipHorizontal2,
  Link2,
  RotateCcw,
  Share2,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { TornPaperStrip } from "./TornPaperStrip";
import { PrinterDispenser } from "./PrinterDispenser";
import { soundEngine } from "@/lib/sound";
import {
  COUNTDOWN_SECONDS,
  POSE_PROMPTS,
  TOTAL_POSES,
  type BoothSession,
  type StripFilterId,
  type StripFrameId,
} from "@/types/booth";

type BoothPhase =
  | "loading"
  | "not-found"
  | "idle"
  | "capturing"
  | "saving"
  | "creator-ready"
  | "partner-review"
  | "printing";

interface BoothExperienceProps {
  initialSessionId?: string | null;
}

export function BoothExperience({ initialSessionId }: BoothExperienceProps) {
  const router = useRouter();
  const isPartnerMode = Boolean(initialSessionId);

  const [phase, setPhase] = useState<BoothPhase>(
    initialSessionId ? "loading" : "idle"
  );
  const [session, setSession] = useState<BoothSession | null>(null);
  const [leftPhotos, setLeftPhotos] = useState<string[]>([]);
  const [rightPhotos, setRightPhotos] = useState<string[]>([]);

  const [cityInput, setCityInput] = useState("");
  const [activeRow, setActiveRow] = useState<number | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [isFlashing, setIsFlashing] = useState(false);

  const [mirrored, setMirrored] = useState(true);
  const [muted, setMuted] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sequenceAbortRef = useRef(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  }, []);

  const ensureCamera = useCallback(async (): Promise<boolean> => {
    setCameraError(null);
    if (streamRef.current) {
      setCameraReady(true);
      return true;
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCameraError(
        "Camera access requires a modern browser over HTTPS (or localhost)."
      );
      return false;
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
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      return true;
    } catch (err) {
      const msg =
        err instanceof Error && err.name === "NotAllowedError"
          ? "Camera permission was denied. Please allow camera access in your browser settings."
          : "Could not access your camera. Make sure no other app is using it.";
      setCameraError(msg);
      return false;
    }
  }, []);

  // Attach active MediaStream whenever the live <video> element mounts into a new row
  useEffect(() => {
    if (videoRef.current && streamRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
      }
      void videoRef.current.play().catch(() => {});
    }
  }, [activeRow, phase, cameraReady]);

  // Load existing session when ?b=<id> is present
  useEffect(() => {
    if (!initialSessionId) {
      setPhase("idle");
      setSession(null);
      setLeftPhotos([]);
      setRightPhotos([]);
      return;
    }

    let cancelled = false;
    setPhase("loading");
    setApiError(null);

    fetch(`/api/sessions/${encodeURIComponent(initialSessionId)}`, {
      cache: "no-store",
    })
      .then(async (res) => {
        if (res.status === 404 || res.status === 400) {
          if (!cancelled) setPhase("not-found");
          return;
        }
        if (!res.ok) {
          throw new Error("Could not load booth session");
        }
        const data = (await res.json()) as { session: BoothSession };
        if (cancelled) return;

        setSession(data.session);
        setLeftPhotos(data.session.leftPhotos);
        setRightPhotos(data.session.rightPhotos);

        if (data.session.rightPhotos.length === TOTAL_POSES) {
          setPhase("printing");
        } else {
          setPhase("idle");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setApiError("Could not reach the photo booth server.");
          setPhase("not-found");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [initialSessionId]);

  // Cleanup camera on unmount
  useEffect(() => {
    return () => {
      sequenceAbortRef.current = true;
      stopCamera();
    };
  }, [stopCamera]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
  };

  const captureFrameFromVideo = useCallback((): string | null => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      return null;
    }

    const outW = 640;
    const outH = 614; // matches 1 : 0.96 strip frame ratio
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
    // Capture natural color so final-touches filters (Normal, Dreamy, B&W, etc.) remain non-destructive
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, outW, outH);
    ctx.restore();

    return canvas.toDataURL("image/jpeg", 0.88);
  }, [mirrored]);

  const sleep = (ms: number) =>
    new Promise<void>((resolve) => window.setTimeout(resolve, ms));

  const saveCreatorSession = useCallback(
    async (captured: string[]) => {
      setPhase("saving");
      setApiError(null);
      try {
        const res = await fetch("/api/sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            leftPhotos: captured,
            leftCity: cityInput.trim() || undefined,
          }),
        });
        if (!res.ok) {
          throw new Error("Save failed");
        }
        const data = (await res.json()) as { session: BoothSession };
        setSession(data.session);
        stopCamera();
        setPhase("creator-ready");
      } catch {
        setApiError("Failed to save your half. Please try again.");
        setPhase("idle");
      }
    },
    [cityInput, stopCamera]
  );

  const startCaptureLoop = async () => {
    setApiError(null);
    const ok = await ensureCamera();
    if (!ok) return;

    sequenceAbortRef.current = false;
    if (isPartnerMode) {
      setRightPhotos([]);
    } else {
      setLeftPhotos([]);
      setSession(null);
    }

    setPhase("capturing");
    const collected: string[] = [];

    // Wait a moment for the video element to bind on Row 0
    setActiveRow(0);
    await sleep(350);

    for (let row = 0; row < TOTAL_POSES; row++) {
      if (sequenceAbortRef.current) return;

      setActiveRow(row);

      for (let sec = COUNTDOWN_SECONDS; sec >= 1; sec--) {
        if (sequenceAbortRef.current) return;
        setCountdown(sec);
        soundEngine.playTick(sec === 1);
        await sleep(1000);
      }

      if (sequenceAbortRef.current) return;

      setCountdown(null);
      setIsFlashing(true);
      soundEngine.playShutter();

      const frame = captureFrameFromVideo();
      if (frame) {
        collected.push(frame);
        if (isPartnerMode) {
          setRightPhotos([...collected]);
        } else {
          setLeftPhotos([...collected]);
        }
      }

      await sleep(220);
      setIsFlashing(false);

      if (row < TOTAL_POSES - 1) {
        await sleep(750);
      }
    }

    setActiveRow(null);
    setCountdown(null);

    if (collected.length !== TOTAL_POSES) {
      setApiError("Camera frame capture was interrupted. Please try again.");
      setPhase("idle");
      return;
    }

    if (isPartnerMode) {
      stopCamera();
      setPhase("partner-review");
    } else {
      await saveCreatorSession(collected);
    }
  };

  const handlePartnerPrint = async () => {
    if (!session) return;
    setPhase("saving");
    setApiError(null);
    try {
      const res = await fetch(
        `/api/sessions/${encodeURIComponent(session.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rightPhotos,
            rightCity: cityInput.trim() || undefined,
            heartAccent: true,
          }),
        }
      );
      if (!res.ok) {
        throw new Error("Could not save completed strip");
      }
      const data = (await res.json()) as { session: BoothSession };
      setSession(data.session);
      setPhase("printing");
    } catch {
      setApiError("Could not finish your photo strip. Please try again.");
      setPhase("partner-review");
    }
  };

  const handleRetake = async () => {
    sequenceAbortRef.current = true;
    setActiveRow(null);
    setCountdown(null);
    if (isPartnerMode) {
      setRightPhotos([]);
    } else {
      setLeftPhotos([]);
      setSession(null);
    }
    setPhase("idle");
    await ensureCamera();
  };

  const handleToggleHeart = async (next: boolean) => {
    if (!session) return;
    setSession({ ...session, heartAccent: next });
    try {
      await fetch(`/api/sessions/${encodeURIComponent(session.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ heartAccent: next }),
      });
    } catch {
      // Visual toggle still persists locally even if offline
    }
  };

  const handleChangeFilter = async (next: StripFilterId) => {
    if (!session) return;
    setSession({ ...session, filter: next });
    try {
      await fetch(`/api/sessions/${encodeURIComponent(session.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filter: next }),
      });
    } catch {
      // Keep local selection responsive even if offline
    }
  };

  const handleChangeFrameStyle = async (next: StripFrameId) => {
    if (!session) return;
    setSession({ ...session, frameStyle: next });
    try {
      await fetch(`/api/sessions/${encodeURIComponent(session.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ frameStyle: next }),
      });
    } catch {
      // Keep local selection responsive even if offline
    }
  };

  const handleMakeYourOwn = () => {
    sequenceAbortRef.current = true;
    stopCamera();
    setSession(null);
    setLeftPhotos([]);
    setRightPhotos([]);
    setActiveRow(null);
    setCountdown(null);
    setPhase("idle");
    router.push("/");
  };

  const shareUrl =
    typeof window !== "undefined" && session
      ? `${window.location.origin}/?b=${session.id}`
      : "";

  const handleSendLink = async () => {
    if (!shareUrl) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: "other half — finish our photo strip",
          text: "I took my half of our 4-pose photo booth strip. Open this link to take yours!",
          url: shareUrl,
        });
        return;
      } catch {
        // User canceled or Web Share unsupported -> fallback to copy
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      window.prompt("Send this link to your friend:", shareUrl);
    }
  };

  // Loading & Not Found states
  if (phase === "loading") {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center">
        <div className="text-2xl mb-3 animate-spin-slow">★</div>
        <p className="font-display text-3xl uppercase tracking-tight">
          OPENING PHOTO BOOTH...
        </p>
      </div>
    );
  }

  if (phase === "not-found") {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center max-w-md mx-auto">
        <div className="text-2xl mb-3">★</div>
        <h1 className="font-display text-4xl uppercase tracking-tight mb-2">
          BOOTH NOT FOUND
        </h1>
        <p className="text-sm text-[#57534A] mb-6">
          {apiError ||
            "This photo booth link may have expired or the ID is incorrect."}
        </p>
        <button
          type="button"
          onClick={handleMakeYourOwn}
          className="rounded-full bg-[#141414] text-[#FAF8F3] px-7 py-3 text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#2a2a2a] transition cursor-pointer"
        >
          START A NEW BOOTH
        </button>
      </div>
    );
  }

  // Final Silver Dispenser / Printer View
  if (phase === "printing" && session) {
    return (
      <div className="min-h-screen flex flex-col">
        <header className="w-full max-w-6xl mx-auto px-5 pt-5 flex items-center justify-between">
          <button
            type="button"
            onClick={handleMakeYourOwn}
            className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#6B675E] hover:text-[#141414] transition cursor-pointer"
          >
            ★ other half
          </button>
          <button
            type="button"
            onClick={toggleMute}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#141414]/15 bg-white/50 px-3 py-1.5 text-[11px] font-mono uppercase tracking-wider text-[#141414] hover:bg-white transition cursor-pointer"
          >
            {muted ? (
              <VolumeX className="w-3.5 h-3.5" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" />
            )}
            {muted ? "MUTED" : "SOUND"}
          </button>
        </header>

        <main className="flex-1 flex items-center justify-center">
          <PrinterDispenser
            sessionId={session.id}
            leftPhotos={session.leftPhotos}
            rightPhotos={session.rightPhotos}
            heartAccent={session.heartAccent}
            filterId={session.filter ?? "original-bw"}
            frameStyle={session.frameStyle ?? "torn-paper"}
            leftCity={session.leftCity}
            rightCity={session.rightCity}
            onToggleHeart={handleToggleHeart}
            onChangeFilter={handleChangeFilter}
            onChangeFrameStyle={handleChangeFrameStyle}
            onMakeYourOwn={handleMakeYourOwn}
          />
        </main>
      </div>
    );
  }

  // Active pose prompt for the right column
  const currentPoseIndex =
    activeRow !== null
      ? activeRow
      : Math.min(
          TOTAL_POSES - 1,
          isPartnerMode ? rightPhotos.length : leftPhotos.length
        );
  const activePrompt = POSE_PROMPTS[currentPoseIndex] ?? POSE_PROMPTS[0];
  const filledCount = isPartnerMode ? rightPhotos.length : leftPhotos.length;

  const stripActiveSide: "left" | "right" | null =
    phase === "capturing" || phase === "idle"
      ? isPartnerMode
        ? "right"
        : "left"
      : null;

  const stripActiveRow: number | null =
    phase === "capturing"
      ? activeRow
      : phase === "idle" && cameraReady
        ? filledCount < TOTAL_POSES
          ? filledCount
          : null
        : null;

  return (
    <div className="min-h-screen flex flex-col justify-between">
      {/* Subtle top controls */}
      <header className="w-full max-w-6xl mx-auto px-5 sm:px-8 pt-5 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={handleMakeYourOwn}
          className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#6B675E] hover:text-[#141414] transition cursor-pointer"
        >
          ★ other half
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMirrored((m) => !m)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#141414]/15 bg-white/55 px-3 py-1.5 text-[11px] font-mono uppercase tracking-wider text-[#141414] hover:bg-white transition cursor-pointer"
            title="Flip camera horizontally"
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {mirrored ? "MIRRORED" : "NORMAL"}
            </span>
          </button>

          <button
            type="button"
            onClick={toggleMute}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#141414]/15 bg-white/55 px-3 py-1.5 text-[11px] font-mono uppercase tracking-wider text-[#141414] hover:bg-white transition cursor-pointer"
            title="Toggle countdown & shutter audio"
          >
            {muted ? (
              <VolumeX className="w-3.5 h-3.5" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">
              {muted ? "MUTED" : "SOUND"}
            </span>
          </button>
        </div>
      </header>

      {/* Main 3-Column Booth Stage */}
      <main className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-6 lg:py-10 grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] items-center gap-8 lg:gap-12">
        {/* LEFT COLUMN */}
        <section className="flex flex-col items-center lg:items-start text-center lg:text-left order-1">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#6B675E] mb-2">
            other half
          </p>
          <div className="text-2xl leading-none mb-3 text-[#141414]">★</div>

          {phase === "creator-ready" ? (
            <div className="max-w-xs">
              <h1 className="font-display text-4xl sm:text-5xl uppercase tracking-tight leading-[0.94] text-[#141414] mb-3">
                YOUR HALF
                <br />
                IS READY
              </h1>
              <p className="text-sm text-[#57534A] leading-relaxed mb-5">
                Send this link to your friend. They&apos;ll see the pose you
                left them and finish each photo from their room.
              </p>

              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-4 mb-4">
                <button
                  type="button"
                  onClick={handleSendLink}
                  className="inline-flex items-center gap-2 rounded-full bg-[#141414] text-[#FAF8F3] px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#2a2a2a] active:scale-[0.99] transition cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      LINK COPIED
                    </>
                  ) : (
                    <>
                      <Share2 className="w-3.5 h-3.5" />
                      SEND THE LINK
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleRetake}
                  className="text-xs font-semibold uppercase tracking-[0.12em] text-[#141414] underline underline-offset-4 hover:opacity-70 cursor-pointer"
                >
                  RETAKE
                </button>
              </div>

              <div className="flex items-center gap-2 rounded-lg border border-[#141414]/15 bg-white/60 px-3 py-2">
                <Link2 className="w-3.5 h-3.5 shrink-0 text-[#6B675E]" />
                <span className="font-mono text-[11px] text-[#4A4740] truncate select-all">
                  {shareUrl}
                </span>
              </div>
            </div>
          ) : phase === "partner-review" ? (
            <div className="max-w-xs">
              <h1 className="font-display text-4xl sm:text-5xl uppercase tracking-tight leading-[0.94] text-[#141414] mb-3">
                BOTH HALVES
                <br />
                COMPLETE
              </h1>
              <p className="text-sm text-[#57534A] leading-relaxed mb-5">
                Happy with your 4 poses? Print your finished strip or retake
                your side.
              </p>

              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-4">
                <button
                  type="button"
                  onClick={handlePartnerPrint}
                  className="inline-flex items-center gap-2 rounded-full bg-[#141414] text-[#FAF8F3] px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#2a2a2a] active:scale-[0.99] transition cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  PRINT OUR STRIP
                </button>

                <button
                  type="button"
                  onClick={handleRetake}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#141414] underline underline-offset-4 hover:opacity-70 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  RETAKE
                </button>
              </div>
            </div>
          ) : isPartnerMode ? (
            <div className="max-w-xs">
              <h1 className="font-display text-4xl sm:text-5xl uppercase tracking-tight leading-[0.94] text-[#141414] mb-3">
                YOUR HALF
                <br />
                IS WAITING
              </h1>
              <p className="text-sm text-[#57534A] leading-relaxed mb-5">
                {session?.leftCity
                  ? `Sent from ${session.leftCity}. Match their 4 poses from where you are — 5 seconds per frame.`
                  : "Match their 4 poses from where you are — 5 seconds per frame."}
              </p>

              {phase === "idle" && (
                <div className="flex flex-col gap-3 w-full max-w-[260px] mx-auto lg:mx-0">
                  <input
                    type="text"
                    value={cityInput}
                    onChange={(e) => setCityInput(e.target.value)}
                    placeholder="Your city (optional, e.g. Tokyo)"
                    maxLength={28}
                    className="w-full rounded-full border border-[#141414]/20 bg-white/70 px-4 py-2 text-xs text-[#141414] placeholder:text-[#8A857A] focus:outline-none focus:border-[#141414]"
                  />

                  <button
                    type="button"
                    onClick={startCaptureLoop}
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-[#141414] text-[#FAF8F3] px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#2a2a2a] active:scale-[0.99] transition cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    START MY HALF
                  </button>
                </div>
              )}

              {phase === "capturing" && (
                <div className="inline-flex items-center gap-2 rounded-full border border-[#141414]/15 bg-white/70 px-4 py-2 text-xs font-mono uppercase tracking-wider text-[#141414]">
                  <span className="w-2 h-2 rounded-full bg-[#D92D20] animate-pulse" />
                  POSE {(activeRow ?? 0) + 1} OF {TOTAL_POSES} · 5S TIMER
                </div>
              )}

              {phase === "saving" && (
                <p className="font-mono text-xs uppercase tracking-widest text-[#57534A] animate-pulse">
                  DEVELOPING YOUR STRIP...
                </p>
              )}
            </div>
          ) : (
            <div className="max-w-xs">
              <h1 className="font-display text-4xl sm:text-5xl uppercase tracking-tight leading-[0.92] text-[#141414] mb-4">
                4 POSES
                <br />
                5 SECONDS
                <br />2 CITIES
              </h1>

              {phase === "idle" && (
                <div className="flex flex-col gap-3 w-full max-w-[260px] mx-auto lg:mx-0">
                  <input
                    type="text"
                    value={cityInput}
                    onChange={(e) => setCityInput(e.target.value)}
                    placeholder="Your city (optional, e.g. NYC)"
                    maxLength={28}
                    className="w-full rounded-full border border-[#141414]/20 bg-white/70 px-4 py-2 text-xs text-[#141414] placeholder:text-[#8A857A] focus:outline-none focus:border-[#141414]"
                  />

                  <button
                    type="button"
                    onClick={startCaptureLoop}
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-[#141414] text-[#FAF8F3] px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#2a2a2a] active:scale-[0.99] transition cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    START PHOTO BOOTH
                  </button>

                  {!cameraReady && (
                    <button
                      type="button"
                      onClick={() => void ensureCamera()}
                      className="text-[11px] font-mono uppercase tracking-wider text-[#57534A] underline underline-offset-4 hover:text-[#141414] cursor-pointer"
                    >
                      PREVIEW CAMERA FIRST
                    </button>
                  )}
                </div>
              )}

              {phase === "capturing" && (
                <div className="inline-flex items-center gap-2 rounded-full border border-[#141414]/15 bg-white/70 px-4 py-2 text-xs font-mono uppercase tracking-wider text-[#141414]">
                  <span className="w-2 h-2 rounded-full bg-[#D92D20] animate-pulse" />
                  POSE {(activeRow ?? 0) + 1} OF {TOTAL_POSES} · 5S TIMER
                </div>
              )}

              {phase === "saving" && (
                <p className="font-mono text-xs uppercase tracking-widest text-[#57534A] animate-pulse">
                  CREATING YOUR SHARE LINK...
                </p>
              )}
            </div>
          )}

          {(cameraError || apiError) && (
            <div className="mt-4 max-w-xs rounded-xl border border-[#D92D20]/30 bg-[#D92D20]/10 px-3.5 py-2.5 text-xs text-[#912018]">
              {cameraError || apiError}
            </div>
          )}
        </section>

        {/* CENTER COLUMN: THE 4x2 PHOTO STRIP */}
        <section className="flex justify-center order-2">
          <TornPaperStrip
            leftPhotos={leftPhotos}
            rightPhotos={rightPhotos}
            activeSide={stripActiveSide}
            activeRow={stripActiveRow}
            countdown={countdown}
            isFlashing={isFlashing}
            mirrored={mirrored}
            videoRef={videoRef}
            heartAccent={session?.heartAccent ?? true}
            leftCity={session?.leftCity || (!isPartnerMode ? cityInput : undefined)}
            rightCity={session?.rightCity || (isPartnerMode ? cityInput : undefined)}
          />
        </section>

        {/* RIGHT COLUMN: POSE CUE & 4-SEGMENT PROGRESS */}
        <section className="flex flex-col items-center lg:items-start text-center lg:text-left order-3">
          {phase === "creator-ready" ? (
            <div className="max-w-[230px]">
              <p className="font-display text-2xl sm:text-3xl uppercase tracking-tight leading-[0.98] text-[#141414] mb-3">
                WAITING FOR
                <br />
                THEIR HALF
              </p>
              <div className="grid grid-cols-4 gap-1.5 w-36 mx-auto lg:mx-0">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-[3px] rounded-full bg-[#141414]" />
                ))}
              </div>
            </div>
          ) : phase === "partner-review" ? (
            <div className="max-w-[230px]">
              <p className="font-display text-2xl sm:text-3xl uppercase tracking-tight leading-[0.98] text-[#141414] mb-3">
                ALL 8 FRAMES
                <br />
                CAPTURED
              </p>
              <div className="grid grid-cols-4 gap-1.5 w-36 mx-auto lg:mx-0">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-[3px] rounded-full bg-[#141414]" />
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-[230px]">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#6B675E] mb-1.5">
                POSE {currentPoseIndex + 1} / {TOTAL_POSES}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl uppercase tracking-tight leading-[0.98] text-[#141414] mb-1.5">
                {activePrompt.cue}
              </h2>
              <p className="text-xs text-[#6B675E] mb-3.5">
                {activePrompt.hint}
              </p>

              {/* 4-segment progress bar matching screenshots */}
              <div className="grid grid-cols-4 gap-1.5 w-36 mx-auto lg:mx-0">
                {[0, 1, 2, 3].map((i) => {
                  const isDone = i < filledCount;
                  const isCurrent = i === currentPoseIndex;
                  return (
                    <div
                      key={i}
                      className={`h-[3px] rounded-full transition-colors duration-300 ${
                        isDone || isCurrent
                          ? "bg-[#141414]"
                          : "bg-[#141414]/20"
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </main>

      <footer className="w-full max-w-6xl mx-auto px-5 pb-4 text-center font-mono text-[10px] uppercase tracking-[0.16em] text-[#8A857A]">
        4 POSES · 5S AUTO-SHUTTER · ANYWHERE IN THE WORLD
      </footer>
    </div>
  );
}
