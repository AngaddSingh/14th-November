"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  Download,
  Film,
  Heart,
  Link2,
  Play,
  Pause,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from "lucide-react";
import { TornPaperStrip } from "./TornPaperStrip";
import { QrCodeBox } from "./QrCodeBox";
import {
  downloadAnimatedStripGif,
  downloadStripPng,
} from "@/lib/canvasExport";
import { soundEngine } from "@/lib/sound";
import {
  getLayoutPreset,
  STICKER_PRESETS,
  STRIP_FILTERS,
  STRIP_FRAMES,
  type BoothAspectId,
  type BoothLayoutId,
  type BoothPatternId,
  type StickerKind,
  type StripFilterId,
  type StripFrameId,
  type StripSticker,
} from "@/types/booth";

interface PrinterDispenserProps {
  sessionId: string;
  leftPhotos: string[];
  rightPhotos: string[];
  leftClips?: string[][];
  rightClips?: string[][];
  heartAccent: boolean;
  filterId: StripFilterId;
  frameStyle: StripFrameId;
  layoutId: BoothLayoutId;
  aspectId: BoothAspectId;
  patternId: BoothPatternId;
  stickers: StripSticker[];
  customNote: string;
  leftCity?: string;
  rightCity?: string;
  onToggleHeart: (next: boolean) => void;
  onChangeFilter: (next: StripFilterId) => void;
  onChangeFrameStyle: (next: StripFrameId) => void;
  onChangeStickers: (next: StripSticker[]) => void;
  onChangeCustomNote: (next: string) => void;
  onMakeYourOwn: () => void;
}

type SidebarTab = "tune" | "decorate" | "export";

export function PrinterDispenser({
  sessionId,
  leftPhotos,
  rightPhotos,
  leftClips = [],
  rightClips = [],
  heartAccent,
  filterId,
  frameStyle,
  layoutId,
  aspectId,
  patternId,
  stickers,
  customNote,
  leftCity,
  rightCity,
  onToggleHeart,
  onChangeFilter,
  onChangeFrameStyle,
  onChangeStickers,
  onChangeCustomNote,
  onMakeYourOwn,
}: PrinterDispenserProps) {
  const [printCycle, setPrintCycle] = useState(0);
  const [isPrinting, setIsPrinting] = useState(true);
  const [isDownloadingPng, setIsDownloadingPng] = useState(false);
  const [isDownloadingGif, setIsDownloadingGif] = useState(false);
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<SidebarTab>("tune");
  const [playMotion, setPlayMotion] = useState(
    leftClips.some((c) => c?.length > 1) || rightClips.some((c) => c?.length > 1)
  );

  const layout = getLayoutPreset(layoutId);
  const isWide = layout.cols === 4;
  const isNarrow = layout.cols === 1;
  const hasClips =
    leftClips.some((c) => c?.length > 1) || rightClips.some((c) => c?.length > 1);

  useEffect(() => {
    if (hasClips) {
      setPlayMotion(true);
    }
  }, [hasClips]);

  useEffect(() => {
    setIsPrinting(true);
    soundEngine.playPrinterFeed();
    const timer = window.setTimeout(() => {
      setIsPrinting(false);
    }, 2400);
    return () => window.clearTimeout(timer);
  }, [printCycle]);

  const exportOpts = {
    leftPhotos,
    rightPhotos,
    leftClips,
    rightClips,
    heartAccent,
    leftCity,
    rightCity,
    customNote,
    stickers,
    filterId,
    frameStyle,
    layoutId,
    aspectId,
    patternId,
  };

  const handleDownloadPng = async () => {
    try {
      setIsDownloadingPng(true);
      await downloadStripPng(exportOpts);
    } finally {
      setIsDownloadingPng(false);
    }
  };

  const handleDownloadGif = async () => {
    try {
      setIsDownloadingGif(true);
      await downloadAnimatedStripGif(exportOpts);
    } finally {
      setIsDownloadingGif(false);
    }
  };

  const shareUrl =
    typeof window !== "undefined" ? `${window.location.origin}/?b=${sessionId}` : "";

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      window.prompt("Copy your finished photo booth link:", shareUrl);
    }
  };

  const handleAddSticker = (kind: StickerKind) => {
    const id = `${kind}-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 5)}`;
    // Place slightly staggered near edges/center so multiple clicks don't overlap identically
    const offset = (stickers.length % 5) * 6;
    const xPct = stickers.length % 2 === 0 ? 18 + offset : 82 - offset;
    const yPct = 18 + ((stickers.length * 13) % 68);
    const rotate = ((stickers.length % 3) - 1) * 12;

    onChangeStickers([
      ...stickers,
      { id, kind, xPct, yPct, scale: 1, rotate },
    ]);
  };

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-8 py-4 sm:py-8 grid grid-cols-1 lg:grid-cols-[1fr_396px] items-center gap-10 lg:gap-12">
      {/* LEFT / CENTER STAGE: SILVER RETRO PHOTO BOOTH DISPENSER */}
      <div className="flex flex-col items-center justify-center">
        <div className="mb-4 text-center">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#6B675E] mb-1">
            {isPrinting
              ? "14TH NOVEMBER · DEVELOPING..."
              : "14TH NOVEMBER ★ FINAL TOUCHES"}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl uppercase tracking-tight text-[#141414]">
            {isPrinting ? "PRINTING YOUR STRIP" : "MAKE IT YOURS"}
          </h1>
        </div>

        {/* Top metallic dispenser unit */}
        <div
          className={`relative z-20 h-[58px] rounded-[12px] bg-gradient-to-b from-[#F4F4F5] via-[#DCDEE2] to-[#BFC3C9] border border-[#AEB3BA] shadow-[0_8px_20px_rgba(0,0,0,0.14),inset_0_1px_1px_rgba(255,255,255,0.9)] flex items-center justify-between px-4 transition-all ${
            isWide
              ? "w-[332px] sm:w-[416px]"
              : isNarrow
                ? "w-[230px] sm:w-[258px]"
                : "w-[300px] sm:w-[344px]"
          }`}
        >
          <span className="font-display text-xs tracking-[0.08em] uppercase text-[#4B5058] select-none">
            14th Nov
          </span>

          <div
            className={`h-[7px] rounded-full bg-gradient-to-b from-[#17181A] to-[#2B2D31] shadow-[inset_0_2px_4px_rgba(0,0,0,0.85),0_1px_0_rgba(255,255,255,0.65)] ${
              isWide
                ? "w-[190px] sm:w-[260px]"
                : isNarrow
                  ? "w-[105px] sm:w-[130px]"
                  : "w-[172px] sm:w-[206px]"
            }`}
          />

          <span
            className={`w-2 h-2 rounded-full border border-black/15 transition-colors duration-300 ${
              isPrinting
                ? "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)] animate-pulse"
                : "bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.6)]"
            }`}
            title={isPrinting ? "Printing..." : "Ready"}
          />
        </div>

        {/* Rails + Masked Strip Track */}
        <div
          className={`relative flex justify-center ${
            isWide
              ? "w-[310px] sm:w-[388px]"
              : isNarrow
                ? "w-[200px] sm:w-[224px]"
                : "w-[274px] sm:w-[316px]"
          }`}
        >
          <div
            className="absolute left-0 top-0 bottom-0 w-[6px] bg-gradient-to-r from-[#A5AAB2] via-[#E4E6EA] to-[#989DA6] border-x border-black/10 z-10"
            aria-hidden="true"
          />
          <div
            className="absolute right-0 top-0 bottom-0 w-[6px] bg-gradient-to-r from-[#A5AAB2] via-[#E4E6EA] to-[#989DA6] border-x border-black/10 z-10"
            aria-hidden="true"
          />

          <div className="relative w-full overflow-hidden pt-3 pb-4 flex justify-center">
            <div
              key={printCycle}
              className="animate-strip-dispense will-change-transform"
            >
              <TornPaperStrip
                leftPhotos={leftPhotos}
                rightPhotos={rightPhotos}
                leftClips={leftClips}
                rightClips={rightClips}
                playMotion={playMotion}
                heartAccent={heartAccent}
                leftCity={leftCity}
                rightCity={rightCity}
                customNote={customNote}
                filterId={filterId}
                frameStyle={frameStyle}
                layoutId={layoutId}
                aspectId={aspectId}
                patternId={patternId}
                stickers={stickers}
                stickersEditable={!isPrinting}
                onChangeStickers={onChangeStickers}
                compact
                showFooter
              />
            </div>
          </div>
        </div>

        {/* Bottom brushed metallic catch tray */}
        <div
          className={`relative z-20 -mt-5 flex flex-col items-center ${
            isWide
              ? "w-[322px] sm:w-[404px]"
              : isNarrow
                ? "w-[214px] sm:w-[240px]"
                : "w-[288px] sm:w-[332px]"
          }`}
        >
          <div className="w-full h-[38px] rounded-t-[6px] rounded-b-[10px] bg-gradient-to-b from-[#E3E5E8] via-[#C9CDD3] to-[#B0B5BD] border border-[#9DA2AA] shadow-[0_6px_16px_rgba(0,0,0,0.16),inset_0_1px_1px_rgba(255,255,255,0.85)]" />
          <div
            className={`h-[14px] -mt-[2px] rounded-full bg-gradient-to-b from-[#EAECEF] via-[#D2D6DC] to-[#B3B8C0] border border-[#A4A9B1] shadow-[0_10px_24px_rgba(0,0,0,0.18)] ${
              isWide
                ? "w-[342px] sm:w-[426px]"
                : isNarrow
                  ? "w-[230px] sm:w-[260px]"
                  : "w-[308px] sm:w-[356px]"
            }`}
          />
        </div>

        <div className="flex flex-wrap items-center justify-center gap-5 mt-5">
          {hasClips && (
            <button
              type="button"
              onClick={() => setPlayMotion((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#141414]/20 bg-white/75 px-3 py-1 text-[11px] font-mono uppercase tracking-[0.1em] text-[#141414] hover:bg-white cursor-pointer"
            >
              {playMotion ? (
                <Pause className="w-3 h-3" />
              ) : (
                <Play className="w-3 h-3" />
              )}
              {playMotion ? "LIVE MOTION ON" : "LIVE MOTION OFF"}
            </button>
          )}

          <button
            type="button"
            onClick={() => setPrintCycle((c) => c + 1)}
            className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.12em] text-[#57534A] hover:text-[#141414] underline underline-offset-4 cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
            REPLAY PRINT
          </button>

          <button
            type="button"
            onClick={onMakeYourOwn}
            className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#57534A] hover:text-[#141414] underline underline-offset-4 cursor-pointer"
          >
            MAKE YOUR OWN
          </button>
        </div>
      </div>

      {/* RIGHT SIDEBAR: TABBED CUSTOMIZER */}
      <aside className="w-full max-w-md mx-auto lg:max-w-none flex flex-col gap-3.5">
        {/* TABS */}
        <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-[#141414]/12 bg-[#FAF8F3]/90 p-1.5 shadow-sm">
          <button
            type="button"
            onClick={() => setActiveTab("tune")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-[11px] font-mono uppercase tracking-[0.1em] transition cursor-pointer ${
              activeTab === "tune"
                ? "bg-[#141414] text-[#FAF8F3]"
                : "text-[#57534A] hover:bg-white/70"
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            TUNE
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("decorate")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-[11px] font-mono uppercase tracking-[0.1em] transition cursor-pointer ${
              activeTab === "decorate"
                ? "bg-[#141414] text-[#FAF8F3]"
                : "text-[#57534A] hover:bg-white/70"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            DECORATE
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("export")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-[11px] font-mono uppercase tracking-[0.1em] transition cursor-pointer ${
              activeTab === "export"
                ? "bg-[#141414] text-[#FAF8F3]"
                : "text-[#57534A] hover:bg-white/70"
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            EXPORT
          </button>
        </div>

        {/* TAB 1: TUNE (FILTERS & FRAMES) */}
        {activeTab === "tune" && (
          <>
            <div className="rounded-2xl border border-[#141414]/12 bg-[#FAF8F3]/85 backdrop-blur-sm p-4 shadow-[0_6px_20px_rgba(20,20,20,0.05)]">
              <div className="flex items-center justify-between mb-3">
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#6B675E]">
                  01 · Tune the print
                </span>
                <span className="font-mono text-[10px] text-[#8A857A]">
                  {STRIP_FILTERS.find((f) => f.id === filterId)?.name}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {STRIP_FILTERS.map((preset) => {
                  const active = filterId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onChangeFilter(preset.id)}
                      className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                        active
                          ? "border-[#D92D20] bg-[#D92D20] text-white shadow-sm"
                          : "border-[#141414]/12 bg-white/75 text-[#141414] hover:bg-white hover:border-[#141414]/30"
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded-full shrink-0 border ${
                          active ? "border-white/70" : "border-black/15"
                        }`}
                        style={{ background: preset.swatchGradient }}
                      />
                      <span className="min-w-0">
                        <span className="block text-xs font-semibold leading-tight truncate">
                          {preset.name}
                        </span>
                        <span
                          className={`block text-[10px] leading-tight truncate mt-0.5 ${
                            active ? "text-white/85" : "text-[#6B675E]"
                          }`}
                        >
                          {preset.tagline}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-[#141414]/12 bg-[#FAF8F3]/85 backdrop-blur-sm p-4 shadow-[0_6px_20px_rgba(20,20,20,0.05)]">
              <div className="flex items-center justify-between mb-3">
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#6B675E]">
                  02 · Frame the strip
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {STRIP_FRAMES.map((frame) => {
                  const active = frameStyle === frame.id;
                  return (
                    <button
                      key={frame.id}
                      type="button"
                      onClick={() => onChangeFrameStyle(frame.id)}
                      className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition cursor-pointer ${
                        active
                          ? "border-[#141414] bg-[#141414] text-[#FAF8F3]"
                          : "border-[#141414]/12 bg-white/75 text-[#141414] hover:bg-white hover:border-[#141414]/30"
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full shrink-0 border border-black/15"
                        style={{ backgroundColor: frame.swatch }}
                      />
                      <span className="min-w-0">
                        <span className="block text-[11px] font-semibold leading-tight truncate">
                          {frame.name}
                        </span>
                        <span
                          className={`block text-[9px] leading-tight truncate mt-0.5 ${
                            active ? "text-white/70" : "text-[#6B675E]"
                          }`}
                        >
                          {frame.subtitle}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {/* TAB 2: DECORATE (STICKERS & CUSTOM NOTE) */}
        {activeTab === "decorate" && (
          <>
            <div className="rounded-2xl border border-[#141414]/12 bg-[#FAF8F3]/85 backdrop-blur-sm p-4 shadow-[0_6px_20px_rgba(20,20,20,0.05)]">
              <div className="flex items-center justify-between mb-2.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#6B675E]">
                  01 · Tap to drop · Drag on strip
                </span>
                {stickers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onChangeStickers([])}
                    className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[#B42318] hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    CLEAR
                  </button>
                )}
              </div>

              <div className="grid grid-cols-4 gap-2">
                {STICKER_PRESETS.map((st) => (
                  <button
                    key={st.kind}
                    type="button"
                    onClick={() => handleAddSticker(st.kind)}
                    className="flex flex-col items-center justify-center gap-1 rounded-xl border border-[#141414]/12 bg-white/80 py-2.5 hover:bg-white hover:border-[#141414]/35 active:scale-95 transition cursor-pointer"
                  >
                    <span className="text-xl leading-none" style={{ color: st.color }}>
                      {st.glyph}
                    </span>
                    <span className="font-mono text-[9px] uppercase tracking-wider text-[#57534A]">
                      {st.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-[#141414]/12 bg-[#FAF8F3]/85 backdrop-blur-sm p-4 shadow-[0_6px_20px_rgba(20,20,20,0.05)] flex flex-col gap-3">
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#6B675E]">
                02 · Strip caption & Heart
              </span>

              <input
                type="text"
                value={customNote}
                onChange={(e) => onChangeCustomNote(e.target.value)}
                placeholder="Custom footer note (e.g. miss u ♥)"
                maxLength={36}
                className="w-full rounded-xl border border-[#141414]/20 bg-white/80 px-3.5 py-2.5 text-xs text-[#141414] placeholder:text-[#8A857A] focus:outline-none focus:border-[#141414]"
              />

              <button
                type="button"
                onClick={() => onToggleHeart(!heartAccent)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] transition cursor-pointer ${
                  heartAccent
                    ? "border-[#D92D20]/35 bg-[#D92D20]/10 text-[#B42318]"
                    : "border-[#141414]/15 bg-white/75 text-[#141414] hover:bg-white"
                }`}
              >
                <Heart
                  className={`w-3.5 h-3.5 ${
                    heartAccent ? "fill-[#D92D20] text-[#D92D20]" : ""
                  }`}
                />
                CENTER HEART {heartAccent ? "ON" : "OFF"}
              </button>
            </div>
          </>
        )}

        {/* TAB 3: EXPORT (PNG, GIF, SHARE & QR) */}
        {activeTab === "export" && (
          <div className="rounded-2xl border border-[#141414]/12 bg-[#FAF8F3]/85 backdrop-blur-sm p-4 shadow-[0_6px_20px_rgba(20,20,20,0.05)] flex flex-col gap-3">
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#6B675E]">
              03 · Download & Share
            </span>

            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={isDownloadingPng}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#141414] text-[#FAF8F3] px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#2a2a2a] active:scale-[0.99] transition cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              {isDownloadingPng ? "PREPARING PNG..." : "SAVE PHOTO STRIP (PNG)"}
            </button>

            <button
              type="button"
              onClick={handleDownloadGif}
              disabled={isDownloadingGif}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full border border-[#141414] bg-white text-[#141414] px-6 py-3 text-xs font-semibold uppercase tracking-[0.12em] hover:bg-[#141414]/5 active:scale-[0.99] transition cursor-pointer disabled:opacity-60"
            >
              <Film className="w-4 h-4 text-[#D92D20]" />
              {isDownloadingGif
                ? "ENCODING LIVE GIF..."
                : "SAVE ANIMATED STRIP (GIF)"}
            </button>

            <div className="flex items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={handleCopyLink}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#141414]/15 bg-white/80 px-3 py-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#141414] hover:bg-white transition cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    LINK COPIED
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5" />
                    COPY SHARE LINK
                  </>
                )}
              </button>
            </div>

            {shareUrl && (
              <div className="flex justify-center pt-1">
                <QrCodeBox url={shareUrl} size={106} />
              </div>
            )}
          </div>
        )}

        {/* ALWAYS-VISIBLE QUICK SAVE BUTTON ON TUNE/DECORATE TABS */}
        {activeTab !== "export" && (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={isDownloadingPng}
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#141414] text-[#FAF8F3] px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.12em] hover:bg-[#2a2a2a] transition cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              {isDownloadingPng ? "SAVING..." : "SAVE PNG"}
            </button>
            <button
              type="button"
              onClick={handleDownloadGif}
              disabled={isDownloadingGif}
              className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#141414]/25 bg-white/85 text-[#141414] px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.12em] hover:bg-white transition cursor-pointer disabled:opacity-60"
            >
              <Film className="w-3.5 h-3.5 text-[#D92D20]" />
              {isDownloadingGif ? "MAKING GIF..." : "SAVE GIF"}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
