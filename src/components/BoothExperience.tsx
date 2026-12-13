"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Camera,
  Check,
  ChevronDown,
  Clock,
  FlipHorizontal2,
  LayoutGrid,
  Link2,
  Radio,
  RotateCcw,
  Share2,
  Sparkles,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import { TornPaperStrip } from "./TornPaperStrip";
import { PrinterDispenser } from "./PrinterDispenser";
import { QrCodeBox } from "./QrCodeBox";
import { soundEngine } from "@/lib/sound";
import {
  BOOTH_ASPECTS,
  BOOTH_LAYOUTS,
  BOOTH_PATTERNS,
  getAspectPreset,
  getLayoutPreset,
  POSE_PROMPTS,
  type BoothAspectId,
  type BoothLayoutId,
  type BoothPatternId,
  type BoothSession,
  type LiveRoom,
  type StripFilterId,
  type StripFrameId,
  type StripSticker,
  type TimerSeconds,
} from "@/types/booth";

type BoothPhase =
  | "loading"
  | "not-found"
  | "idle"
  | "capturing"
  | "retaking-single"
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
  const [leftClips, setLeftClips] = useState<string[][]>([]);
  const [rightClips, setRightClips] = useState<string[][]>([]);

  const [layoutId, setLayoutId] = useState<BoothLayoutId>("2x4");
  const [aspectId, setAspectId] = useState<BoothAspectId>("classic");
  const [patternId, setPatternId] = useState<BoothPatternId>("split");
  const [timerSeconds, setTimerSeconds] = useState<TimerSeconds>(5);

  const [cityInput, setCityInput] = useState("");
  const [activeShotIndex, setActiveShotIndex] = useState<number | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [isFlashing, setIsFlashing] = useState(false);

  const [mirrored, setMirrored] = useState(true);
  const [muted, setMuted] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [cartoonSlide, setCartoonSlide] = useState<0 | 1 | 2>(0);
  const [layoutMenuOpen, setLayoutMenuOpen] = useState(false);
  const [creatingLive, setCreatingLive] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sequenceAbortRef = useRef(false);
  const snapNowRef = useRef(false);
  const snapResolverRef = useRef<(() => void) | null>(null);
  const layoutMenuRef = useRef<HTMLDivElement | null>(null);

  const activeLayoutId = session?.layout ?? layoutId;
  const activeAspectId = session?.aspect ?? aspectId;
  const activePatternId = session?.pattern ?? patternId;
  const activeTimerSec = session?.timerSeconds ?? timerSeconds;

  const activeLayout = getLayoutPreset(activeLayoutId);
  const activeAspect = getAspectPreset(activeAspectId);
  const totalShots = activeLayout.shotsPerPerson;

  useEffect(() => {
    if (!layoutMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        layoutMenuRef.current &&
        !layoutMenuRef.current.contains(e.target as Node)
      ) {
        setLayoutMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLayoutMenuOpen(false);
    };
    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [layoutMenuOpen]);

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

  useEffect(() => {
    if (videoRef.current && streamRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
      }
      void videoRef.current.play().catch(() => {});
    }
  }, [activeShotIndex, phase, cameraReady]);

  // Load existing session when ?b=<id> is present
  useEffect(() => {
    if (!initialSessionId) {
      setPhase("idle");
      setSession(null);
      setLeftPhotos([]);
      setRightPhotos([]);
      setLeftClips([]);
      setRightClips([]);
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

        const sessLayout = getLayoutPreset(data.session.layout);
        setSession(data.session);
        setLeftPhotos(data.session.leftPhotos);
        setRightPhotos(data.session.rightPhotos);
        setLeftClips(data.session.leftClips ?? []);
        setRightClips(data.session.rightClips ?? []);

        if (data.session.rightPhotos.length === sessLayout.shotsPerPerson) {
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

  useEffect(() => {
    return () => {
      sequenceAbortRef.current = true;
      stopCamera();
    };
  }, [stopCamera]);

  // While on the Printer screen, if either side's live motion clips are still uploading in background, refresh once they arrive
  useEffect(() => {
    if (phase !== "printing" || !session?.id) return;
    const hasLeftClips = Boolean(
      session.leftClips && session.leftClips.some((c) => c?.length > 1)
    );
    const hasRightClips = Boolean(
      session.rightClips && session.rightClips.some((c) => c?.length > 1)
    );
    if (hasLeftClips && hasRightClips) return;

    let active = true;
    let attempts = 0;
    const timer = window.setInterval(async () => {
      attempts += 1;
      if (!active || attempts > 10) {
        window.clearInterval(timer);
        return;
      }
      try {
        const res = await fetch(
          `/api/sessions/${encodeURIComponent(session.id)}`,
          { cache: "no-store" }
        );
        if (!res.ok || !active) return;
        const data = (await res.json()) as { session: BoothSession };
        setSession((prev) =>
          prev
            ? {
                ...prev,
                leftClips: data.session.leftClips ?? prev.leftClips,
                rightClips: data.session.rightClips ?? prev.rightClips,
              }
            : data.session
        );
      } catch {
        // ignore transient errors
      }
    }, 1200);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [phase, session?.id, session?.leftClips, session?.rightClips]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
  };

  const captureFrameFromVideo = useCallback(
    (outW?: number, quality?: number): string | null => {
      const video = videoRef.current;
      if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
        return null;
      }

      const w = outW ?? (totalShots >= 8 ? 440 : 580);
      const h = Math.round(w / activeAspect.ratio);
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;

      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const targetAspect = w / h;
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
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, w, h);
      ctx.restore();

      return canvas.toDataURL(
        "image/jpeg",
        quality ?? (totalShots >= 8 ? 0.84 : 0.88)
      );
    },
    [mirrored, activeAspect.ratio, totalShots]
  );

  const sleepInterruptible = (ms: number) =>
    new Promise<void>((resolve) => {
      let done = false;
      const timer = window.setTimeout(() => {
        if (!done) {
          done = true;
          snapResolverRef.current = null;
          resolve();
        }
      }, ms);
      snapResolverRef.current = () => {
        if (!done) {
          done = true;
          window.clearTimeout(timer);
          snapResolverRef.current = null;
          resolve();
        }
      };
    });

  const handleSnapNow = () => {
    snapNowRef.current = true;
    snapResolverRef.current?.();
  };

  const runSingleCountdownAndCapture = async (): Promise<{
    photo: string | null;
    clip: string[];
  }> => {
    snapNowRef.current = false;
    const burst: string[] = [];
    const clipW = totalShots >= 8 ? 190 : 240;

    for (let sec: number = activeTimerSec; sec >= 1; sec--) {
      if (sequenceAbortRef.current || snapNowRef.current) break;
      setCountdown(sec);
      soundEngine.playTick(sec === 1);

      if (sec <= 2) {
        const b1 = captureFrameFromVideo(clipW, 0.58);
        if (b1) burst.push(b1);
        await sleepInterruptible(340);
        if (sequenceAbortRef.current || snapNowRef.current) break;
        const b2 = captureFrameFromVideo(clipW, 0.58);
        if (b2) burst.push(b2);
        await sleepInterruptible(340);
        if (sequenceAbortRef.current || snapNowRef.current) break;
        const b3 = captureFrameFromVideo(clipW, 0.58);
        if (b3) burst.push(b3);
        await sleepInterruptible(320);
      } else {
        await sleepInterruptible(1000);
      }
    }

    if (sequenceAbortRef.current) return { photo: null, clip: [] };

    setCountdown(null);
    setIsFlashing(true);
    soundEngine.playShutter();

    const frame = captureFrameFromVideo();
    const clipped = burst.slice(-5);
    if (frame) clipped.push(frame);

    await new Promise((r) => window.setTimeout(r, 220));
    setIsFlashing(false);

    return { photo: frame, clip: clipped };
  };

  const saveCreatorSession = useCallback(
    async (capturedPhotos: string[], capturedClips: string[][]) => {
      setPhase("saving");
      setApiError(null);
      try {
        const res = await fetch("/api/sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            leftPhotos: capturedPhotos,
            leftClips: capturedClips,
            leftCity: cityInput.trim() || undefined,
            layout: layoutId,
            aspect: aspectId,
            pattern: patternId,
            timerSeconds,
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
    [cityInput, layoutId, aspectId, patternId, timerSeconds, stopCamera]
  );

  const startCaptureLoop = async () => {
    soundEngine.unlock();
    setLayoutMenuOpen(false);
    setApiError(null);
    const ok = await ensureCamera();
    if (!ok) return;

    sequenceAbortRef.current = false;
    if (isPartnerMode) {
      setRightPhotos([]);
      setRightClips([]);
    } else {
      setLeftPhotos([]);
      setLeftClips([]);
      setSession(null);
    }

    setPhase("capturing");
    const collectedPhotos: string[] = [];
    const collectedClips: string[][] = [];

    setActiveShotIndex(0);
    await new Promise((r) => window.setTimeout(r, 350));

    for (let shot = 0; shot < totalShots; shot++) {
      if (sequenceAbortRef.current) return;
      setActiveShotIndex(shot);

      const { photo, clip } = await runSingleCountdownAndCapture();
      if (sequenceAbortRef.current) return;

      if (photo) {
        collectedPhotos.push(photo);
        collectedClips.push(clip);
        if (isPartnerMode) {
          setRightPhotos([...collectedPhotos]);
          setRightClips([...collectedClips]);
        } else {
          setLeftPhotos([...collectedPhotos]);
          setLeftClips([...collectedClips]);
        }
      }

      if (shot < totalShots - 1) {
        await new Promise((r) => window.setTimeout(r, 680));
      }
    }

    setActiveShotIndex(null);
    setCountdown(null);

    if (collectedPhotos.length !== totalShots) {
      setApiError("Camera frame capture was interrupted. Please try again.");
      setPhase("idle");
      return;
    }

    if (isPartnerMode) {
      stopCamera();
      setPhase("partner-review");
    } else {
      await saveCreatorSession(collectedPhotos, collectedClips);
    }
  };

  // Single-frame retake right from creator-ready or partner-review!
  const handleRetakeSingleShot = async (shotIndex: number) => {
    soundEngine.unlock();
    const ok = await ensureCamera();
    if (!ok) return;

    const wasCreatorReady = phase === "creator-ready";
    sequenceAbortRef.current = false;

    if (wasCreatorReady) {
      const cleared = [...leftPhotos];
      cleared[shotIndex] = "";
      setLeftPhotos(cleared);
    } else {
      const cleared = [...rightPhotos];
      cleared[shotIndex] = "";
      setRightPhotos(cleared);
    }

    setPhase("retaking-single");
    setActiveShotIndex(shotIndex);
    await new Promise((r) => window.setTimeout(r, 350));

    const { photo, clip } = await runSingleCountdownAndCapture();
    setActiveShotIndex(null);
    setCountdown(null);
    stopCamera();

    if (!photo) {
      setPhase(wasCreatorReady ? "creator-ready" : "partner-review");
      return;
    }

    if (wasCreatorReady) {
      const nextPhotos = [...leftPhotos];
      nextPhotos[shotIndex] = photo;
      const nextClips = [...leftClips];
      nextClips[shotIndex] = clip;
      setLeftPhotos(nextPhotos);
      setLeftClips(nextClips);
      setPhase("creator-ready");

      if (session) {
        try {
          const res = await fetch(
            `/api/sessions/${encodeURIComponent(session.id)}`,
            {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                leftPhotos: nextPhotos,
                leftClips: nextClips,
              }),
            }
          );
          if (res.ok) {
            const data = (await res.json()) as { session: BoothSession };
            setSession(data.session);
          }
        } catch {
          // Keep updated local preview
        }
      }
    } else {
      const nextPhotos = [...rightPhotos];
      nextPhotos[shotIndex] = photo;
      const nextClips = [...rightClips];
      nextClips[shotIndex] = clip;
      setRightPhotos(nextPhotos);
      setRightClips(nextClips);
      setPhase("partner-review");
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
            rightClips,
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
    setActiveShotIndex(null);
    setCountdown(null);
    if (isPartnerMode) {
      setRightPhotos([]);
      setRightClips([]);
    } else {
      setLeftPhotos([]);
      setLeftClips([]);
      setSession(null);
    }
    setPhase("idle");
    await ensureCamera();
  };

  const handleStartLiveTogether = async () => {
    try {
      setCreatingLive(true);
      setApiError(null);
      const res = await fetch("/api/live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hostCity: cityInput.trim() || undefined,
          layout: layoutId,
          aspect: aspectId,
          pattern: patternId,
          timerSeconds,
        }),
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(
          errData.error || "Could not start a live room right now."
        );
      }
      const data = (await res.json()) as { room: LiveRoom };
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem(`live_role_${data.room.id}`, "host");
      }
      stopCamera();
      router.push(`/?live=${encodeURIComponent(data.room.id)}`);
    } catch (err) {
      setApiError(
        err instanceof Error
          ? err.message
          : "Could not start a live room right now."
      );
    } finally {
      setCreatingLive(false);
    }
  };

  const patchSessionField = async (patch: Record<string, unknown>) => {
    if (!session) return;
    try {
      await fetch(`/api/sessions/${encodeURIComponent(session.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
    } catch {
      // keep local state responsive
    }
  };

  const handleToggleHeart = (next: boolean) => {
    if (!session) return;
    setSession({ ...session, heartAccent: next });
    void patchSessionField({ heartAccent: next });
  };

  const handleChangeFilter = (next: StripFilterId) => {
    if (!session) return;
    setSession({ ...session, filter: next });
    void patchSessionField({ filter: next });
  };

  const handleChangeFrameStyle = (next: StripFrameId) => {
    if (!session) return;
    setSession({ ...session, frameStyle: next });
    void patchSessionField({ frameStyle: next });
  };

  const handleChangeStickers = (next: StripSticker[]) => {
    if (!session) return;
    setSession({ ...session, stickers: next });
    void patchSessionField({ stickers: next });
  };

  const handleChangeCustomNote = (next: string) => {
    if (!session) return;
    setSession({ ...session, customNote: next });
    void patchSessionField({ customNote: next });
  };

  const handleMakeYourOwn = () => {
    sequenceAbortRef.current = true;
    stopCamera();
    setSession(null);
    setLeftPhotos([]);
    setRightPhotos([]);
    setLeftClips([]);
    setRightClips([]);
    setActiveShotIndex(null);
    setCountdown(null);
    setPhase("idle");
    router.push("/");
  };

  const shareUrl =
    typeof window !== "undefined" && session
      ? `${window.location.origin}/?b=${session.id}`
      : "";

  const showCartoonSlideshow =
    !isPartnerMode &&
    phase === "idle" &&
    !cameraReady &&
    leftPhotos.length === 0 &&
    rightPhotos.length === 0;

  useEffect(() => {
    if (!showCartoonSlideshow) return;
    const timer = window.setInterval(() => {
      setCartoonSlide((prev) => ((prev + 1) % 3) as 0 | 1 | 2);
    }, 3200);
    return () => window.clearInterval(timer);
  }, [showCartoonSlideshow]);

  const handleSendLink = async () => {
    if (!shareUrl) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: "14th November — finish our photo strip",
          text: `I took my half of our ${activeLayout.label} photo booth strip. Open this link to take yours!`,
          url: shareUrl,
        });
        return;
      } catch {
        // fallback to copy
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

  if (phase === "printing" && session) {
    return (
      <div className="min-h-screen flex flex-col">
        <header className="w-full max-w-6xl mx-auto px-5 pt-5 flex items-center justify-between">
          <button
            type="button"
            onClick={handleMakeYourOwn}
            className="inline-flex items-center gap-2 font-display text-xl sm:text-2xl uppercase tracking-wide text-[#141414] hover:opacity-75 transition cursor-pointer"
          >
            <span className="text-[#D92D20]">★</span> 14th November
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
            leftClips={session.leftClips}
            rightClips={session.rightClips}
            heartAccent={session.heartAccent}
            filterId={session.filter ?? "original-bw"}
            frameStyle={session.frameStyle ?? "torn-paper"}
            layoutId={session.layout ?? "2x4"}
            aspectId={session.aspect ?? "classic"}
            patternId={session.pattern ?? "split"}
            stickers={session.stickers ?? []}
            customNote={session.customNote ?? ""}
            leftCity={session.leftCity}
            rightCity={session.rightCity}
            onToggleHeart={handleToggleHeart}
            onChangeFilter={handleChangeFilter}
            onChangeFrameStyle={handleChangeFrameStyle}
            onChangeStickers={handleChangeStickers}
            onChangeCustomNote={handleChangeCustomNote}
            onMakeYourOwn={handleMakeYourOwn}
          />
        </main>
      </div>
    );
  }

  const currentPoseIndex =
    activeShotIndex !== null
      ? activeShotIndex
      : Math.min(
          totalShots - 1,
          isPartnerMode ? rightPhotos.length : leftPhotos.length
        );
  const activePrompt =
    POSE_PROMPTS[currentPoseIndex % POSE_PROMPTS.length] ?? POSE_PROMPTS[0];
  const filledCount = isPartnerMode ? rightPhotos.length : leftPhotos.length;

  const stripActiveSide: "left" | "right" | null =
    phase === "capturing" ||
    phase === "retaking-single" ||
    (phase === "idle" && cameraReady)
      ? isPartnerMode
        ? "right"
        : "left"
      : null;

  const stripActiveShotIndex: number | null =
    phase === "capturing" || phase === "retaking-single"
      ? activeShotIndex
      : phase === "idle" && cameraReady
        ? filledCount < totalShots
          ? filledCount
          : null
        : null;

  const editableSide: "left" | "right" | null =
    phase === "creator-ready"
      ? "left"
      : phase === "partner-review"
        ? "right"
        : null;

  return (
    <div className="min-h-screen flex flex-col justify-between">
      {/* Top controls */}
      <header className="w-full max-w-6xl mx-auto px-5 sm:px-8 pt-5 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={handleMakeYourOwn}
          className="inline-flex items-center gap-2 font-display text-xl sm:text-2xl uppercase tracking-wide text-[#141414] hover:opacity-75 transition cursor-pointer"
        >
          <span className="text-[#D92D20]">★</span> 14th November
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
      <main className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-6 lg:py-8 grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] items-center gap-8 lg:gap-10">
        {/* LEFT COLUMN */}
        <section className="flex flex-col items-center lg:items-start text-center lg:text-left order-1 animate-fade-up">
          <div className="inline-flex items-center gap-2 mb-3">
            <span className="text-2xl leading-none text-[#D92D20] animate-star-twinkle inline-block">
              ★
            </span>
            <p className="font-display text-2xl sm:text-3xl uppercase tracking-wide text-[#141414] leading-none">
              14th November
            </p>
          </div>

          {phase === "creator-ready" ? (
            <div className="max-w-xs">
              <h1 className="font-display text-4xl sm:text-5xl uppercase tracking-tight leading-[0.94] text-[#141414] mb-3">
                YOUR HALF
                <br />
                IS READY
              </h1>
              <p className="text-sm text-[#57534A] leading-relaxed mb-4">
                Send this link or QR code to your friend. Click any photo on the
                strip if you want to retake a single shot.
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
                  RETAKE ALL
                </button>
              </div>

              <div className="flex items-center gap-2 rounded-lg border border-[#141414]/15 bg-white/60 px-3 py-2 mb-4">
                <Link2 className="w-3.5 h-3.5 shrink-0 text-[#6B675E]" />
                <span className="font-mono text-[11px] text-[#4A4740] truncate select-all">
                  {shareUrl}
                </span>
              </div>

              {shareUrl && (
                <div className="flex justify-center lg:justify-start">
                  <QrCodeBox url={shareUrl} size={108} />
                </div>
              )}
            </div>
          ) : phase === "partner-review" ? (
            <div className="max-w-xs">
              <h1 className="font-display text-4xl sm:text-5xl uppercase tracking-tight leading-[0.94] text-[#141414] mb-3">
                BOTH HALVES
                <br />
                COMPLETE
              </h1>
              <p className="text-sm text-[#57534A] leading-relaxed mb-5">
                Hover any frame to retake just that one shot, or print your
                finished strip!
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
                  RETAKE ALL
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
                  ? `Sent from ${session.leftCity}. Match their ${totalShots} poses (${activeLayout.label}) — ${activeTimerSec}s per frame.`
                  : `Match their ${totalShots} poses (${activeLayout.label}) — ${activeTimerSec}s per frame.`}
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

              {(phase === "capturing" || phase === "retaking-single") && (
                <div className="flex flex-col items-center lg:items-start gap-2.5">
                  <div className="inline-flex items-center gap-2 rounded-full border border-[#141414]/15 bg-white/70 px-4 py-2 text-xs font-mono uppercase tracking-wider text-[#141414]">
                    <span className="w-2 h-2 rounded-full bg-[#D92D20] animate-pulse" />
                    POSE {(activeShotIndex ?? 0) + 1} OF {totalShots} ·{" "}
                    {activeTimerSec}S
                  </div>
                  {countdown !== null && (
                    <button
                      type="button"
                      onClick={handleSnapNow}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#D92D20] text-white px-4 py-2 text-[11px] font-mono uppercase tracking-wider hover:bg-[#b92318] transition cursor-pointer shadow-sm"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      SNAP NOW
                    </button>
                  )}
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
                {totalShots} POSES
                <br />
                {activeTimerSec} SECONDS
                <br />2 CITIES
              </h1>

              {phase === "idle" && (
                <div className="flex flex-col gap-2.5 w-full max-w-[270px] mx-auto lg:mx-0">
                  <input
                    type="text"
                    value={cityInput}
                    onChange={(e) => setCityInput(e.target.value)}
                    placeholder="Your city (optional, e.g. NYC)"
                    maxLength={28}
                    className="w-full rounded-full border border-[#141414]/20 bg-white/70 px-4 py-2 text-xs text-[#141414] placeholder:text-[#8A857A] focus:outline-none focus:border-[#141414]"
                  />

                  {/* Timer Speed Selector (3s / 5s / 10s) */}
                  <div className="flex items-center justify-between gap-1.5 rounded-full border border-[#141414]/15 bg-white/60 px-3 py-1.5">
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[#6B675E]">
                      <Clock className="w-3 h-3" />
                      TIMER
                    </span>
                    <div className="flex items-center gap-1">
                      {([3, 5, 10] as const).map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => setTimerSeconds(sec)}
                          className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] transition cursor-pointer ${
                            timerSeconds === sec
                              ? "bg-[#141414] text-[#FAF8F3]"
                              : "text-[#57534A] hover:bg-black/5"
                          }`}
                        >
                          {sec}s
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={startCaptureLoop}
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-[#141414] text-[#FAF8F3] px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#2a2a2a] active:scale-[0.99] transition cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    START PHOTO BOOTH
                  </button>

                  <button
                    type="button"
                    onClick={handleStartLiveTogether}
                    disabled={creatingLive}
                    className="inline-flex items-center justify-center gap-2 rounded-full border border-[#141414]/25 bg-white/80 text-[#141414] px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] hover:bg-white transition cursor-pointer disabled:opacity-60"
                  >
                    <Radio className="w-3.5 h-3.5 text-[#D92D20]" />
                    {creatingLive ? "OPENING LIVE ROOM..." : "LIVE TOGETHER"}
                  </button>

                  {!cameraReady && (
                    <button
                      type="button"
                      onClick={() => void ensureCamera()}
                      className="text-[11px] font-mono uppercase tracking-wider text-[#57534A] underline underline-offset-4 hover:text-[#141414] cursor-pointer pt-0.5"
                    >
                      PREVIEW CAMERA FIRST
                    </button>
                  )}
                </div>
              )}

              {(phase === "capturing" || phase === "retaking-single") && (
                <div className="flex flex-col items-center lg:items-start gap-2.5">
                  <div className="inline-flex items-center gap-2 rounded-full border border-[#141414]/15 bg-white/70 px-4 py-2 text-xs font-mono uppercase tracking-wider text-[#141414]">
                    <span className="w-2 h-2 rounded-full bg-[#D92D20] animate-pulse" />
                    POSE {(activeShotIndex ?? 0) + 1} OF {totalShots} ·{" "}
                    {activeTimerSec}S
                  </div>
                  {countdown !== null && (
                    <button
                      type="button"
                      onClick={handleSnapNow}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#D92D20] text-white px-4 py-2 text-[11px] font-mono uppercase tracking-wider hover:bg-[#b92318] transition cursor-pointer shadow-sm"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      SNAP NOW
                    </button>
                  )}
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

        {/* CENTER COLUMN: THE PHOTO STRIP / GRID */}
        <section className="flex flex-col items-center justify-center order-2">
          <div
            className={
              showCartoonSlideshow ? "animate-strip-idle-float" : undefined
            }
          >
            <TornPaperStrip
              leftPhotos={leftPhotos}
              rightPhotos={rightPhotos}
              leftClips={leftClips}
              rightClips={rightClips}
              activeSide={stripActiveSide}
              activeShotIndex={stripActiveShotIndex}
              countdown={countdown}
              isFlashing={isFlashing}
              mirrored={mirrored}
              videoRef={videoRef}
              heartAccent={session?.heartAccent ?? true}
              leftCity={
                session?.leftCity || (!isPartnerMode ? cityInput : undefined)
              }
              rightCity={
                session?.rightCity || (isPartnerMode ? cityInput : undefined)
              }
              layoutId={activeLayoutId}
              aspectId={activeAspectId}
              patternId={activePatternId}
              idleCartoonTheme={showCartoonSlideshow ? cartoonSlide : null}
              editableSide={editableSide}
              onRetakeShot={handleRetakeSingleShot}
            />
          </div>

          {showCartoonSlideshow && (
            <div className="mt-4 flex flex-col items-center gap-2 animate-fade-up">
              <div className="flex items-center gap-1.5">
                {([0, 1, 2] as const).map((idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setCartoonSlide(idx)}
                    aria-label={`Preview couple ${idx + 1}`}
                    className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                      cartoonSlide === idx
                        ? "w-5 bg-[#141414]"
                        : "w-1.5 bg-[#141414]/25 hover:bg-[#141414]/50"
                    }`}
                  />
                ))}
              </div>
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#787368]">
                {cartoonSlide === 0
                  ? "COZY COUPLE · CLICK START TO POSE"
                  : cartoonSlide === 1
                    ? "BUNNY & BEAR · CLICK START TO POSE"
                    : "KITTY & PUP · CLICK START TO POSE"}
              </span>
            </div>
          )}
        </section>

        {/* RIGHT COLUMN: POSE CUE + GRID LAYOUT DROPDOWN */}
        <section className="flex flex-col items-center lg:items-start text-center lg:text-left order-3 animate-fade-up">
          {phase === "creator-ready" ? (
            <div className="max-w-[230px]">
              <p className="font-display text-2xl sm:text-3xl uppercase tracking-tight leading-[0.98] text-[#141414] mb-3">
                WAITING FOR
                <br />
                THEIR HALF
              </p>
              <div
                style={{
                  gridTemplateColumns: `repeat(${totalShots}, minmax(0, 1fr))`,
                }}
                className="grid gap-1.5 w-40 mx-auto lg:mx-0"
              >
                {Array.from({ length: totalShots }, (_, i) => (
                  <div key={i} className="h-[3px] rounded-full bg-[#141414]" />
                ))}
              </div>
            </div>
          ) : phase === "partner-review" ? (
            <div className="max-w-[230px]">
              <p className="font-display text-2xl sm:text-3xl uppercase tracking-tight leading-[0.98] text-[#141414] mb-3">
                ALL {totalShots * 2} FRAMES
                <br />
                CAPTURED
              </p>
              <div
                style={{
                  gridTemplateColumns: `repeat(${totalShots}, minmax(0, 1fr))`,
                }}
                className="grid gap-1.5 w-40 mx-auto lg:mx-0"
              >
                {Array.from({ length: totalShots }, (_, i) => (
                  <div key={i} className="h-[3px] rounded-full bg-[#141414]" />
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-[260px]">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#6B675E] mb-1.5">
                POSE {currentPoseIndex + 1} / {totalShots}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl uppercase tracking-tight leading-[0.98] text-[#141414] mb-1.5">
                {activePrompt.cue}
              </h2>
              <p className="text-xs text-[#6B675E] mb-3.5">
                {activePrompt.hint}
              </p>

              <div
                style={{
                  gridTemplateColumns: `repeat(${totalShots}, minmax(0, 1fr))`,
                }}
                className="grid gap-1.5 w-40 mx-auto lg:mx-0"
              >
                {Array.from({ length: totalShots }, (_, i) => {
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

              {!isPartnerMode &&
                phase === "idle" &&
                leftPhotos.length === 0 && (
                  <div
                    ref={layoutMenuRef}
                    className="relative mt-5 inline-block"
                  >
                    <button
                      type="button"
                      onClick={() => setLayoutMenuOpen((open) => !open)}
                      aria-expanded={layoutMenuOpen}
                      className="inline-flex items-center gap-2 rounded-full border border-[#141414]/20 bg-white/80 px-4 py-2 text-[11px] font-mono uppercase tracking-[0.12em] text-[#141414] shadow-sm hover:bg-white transition cursor-pointer"
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                      <span>GRID LAYOUT · {activeLayout.label}</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-200 ${
                          layoutMenuOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    {layoutMenuOpen && (
                      <div className="absolute left-1/2 -translate-x-1/2 lg:left-0 lg:translate-x-0 top-full mt-2.5 z-40 w-[300px] sm:w-[316px] rounded-2xl border border-[#141414]/15 bg-[#FAF8F3]/95 backdrop-blur-md p-4 shadow-[0_18px_40px_rgba(20,20,20,0.16)] text-left animate-fade-up">
                        <div className="mb-3.5">
                          <div className="flex items-center justify-between mb-2">
                            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#6B675E]">
                              01 · Grid Layout
                            </span>
                            <span className="font-mono text-[10px] text-[#8A857A]">
                              {activeLayout.shotsPerPerson} shots each
                            </span>
                          </div>
                          <div className="grid grid-cols-3 gap-1.5">
                            {BOOTH_LAYOUTS.map((preset) => {
                              const active = layoutId === preset.id;
                              return (
                                <button
                                  key={preset.id}
                                  type="button"
                                  onClick={() => setLayoutId(preset.id)}
                                  className={`rounded-lg border px-2 py-2 text-center transition cursor-pointer ${
                                    active
                                      ? "border-[#141414] bg-[#141414] text-[#FAF8F3]"
                                      : "border-[#141414]/12 bg-white/80 text-[#141414] hover:bg-white"
                                  }`}
                                >
                                  <span className="block font-display text-sm tracking-wide leading-none">
                                    {preset.label}
                                  </span>
                                  <span
                                    className={`block text-[9px] mt-1 leading-none ${
                                      active ? "text-white/75" : "text-[#6B675E]"
                                    }`}
                                  >
                                    {preset.cols * preset.rows} pics
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="mb-3.5">
                          <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[#6B675E] mb-2">
                            02 · Frame Ratio
                          </span>
                          <div className="grid grid-cols-3 gap-1.5">
                            {BOOTH_ASPECTS.map((aspect) => {
                              const active = aspectId === aspect.id;
                              return (
                                <button
                                  key={aspect.id}
                                  type="button"
                                  onClick={() => setAspectId(aspect.id)}
                                  className={`rounded-lg border px-2 py-1.5 text-center transition cursor-pointer ${
                                    active
                                      ? "border-[#141414] bg-[#141414] text-[#FAF8F3]"
                                      : "border-[#141414]/12 bg-white/80 text-[#141414] hover:bg-white"
                                  }`}
                                >
                                  <span className="block text-[11px] font-semibold leading-tight">
                                    {aspect.ratioLabel}
                                  </span>
                                  <span
                                    className={`block text-[9px] leading-tight ${
                                      active ? "text-white/75" : "text-[#6B675E]"
                                    }`}
                                  >
                                    {aspect.label}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div>
                          <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[#6B675E] mb-2">
                            03 · Combination
                          </span>
                          <div className="grid grid-cols-2 gap-1.5">
                            {BOOTH_PATTERNS.map((pat) => {
                              const active = patternId === pat.id;
                              return (
                                <button
                                  key={pat.id}
                                  type="button"
                                  onClick={() => setPatternId(pat.id)}
                                  className={`rounded-lg border px-2.5 py-2 text-left transition cursor-pointer ${
                                    active
                                      ? "border-[#D92D20] bg-[#D92D20] text-white shadow-sm"
                                      : "border-[#141414]/12 bg-white/80 text-[#141414] hover:bg-white"
                                  }`}
                                >
                                  <span className="block text-[11px] font-semibold leading-tight">
                                    {pat.label}
                                  </span>
                                  <span
                                    className={`block text-[9px] leading-tight mt-0.5 ${
                                      active
                                        ? "text-white/85"
                                        : "text-[#6B675E]"
                                    }`}
                                  >
                                    {pat.subtitle}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
            </div>
          )}
        </section>
      </main>

      <footer className="w-full max-w-6xl mx-auto px-5 pb-4 text-center font-mono text-[10px] uppercase tracking-[0.16em] text-[#8A857A]">
        {totalShots} POSES · {activeTimerSec}S AUTO-SHUTTER · ANYWHERE IN THE
        WORLD
      </footer>
    </div>
  );
}
