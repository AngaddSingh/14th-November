"use client";

import React, { useEffect, useState } from "react";
import { Download, Heart, Link2, Check, RotateCw } from "lucide-react";
import { TornPaperStrip } from "./TornPaperStrip";
import { downloadStripPng } from "@/lib/canvasExport";
import { soundEngine } from "@/lib/sound";
import {
  STRIP_FILTERS,
  STRIP_FRAMES,
  type StripFilterId,
  type StripFrameId,
} from "@/types/booth";

interface PrinterDispenserProps {
  sessionId: string;
  leftPhotos: string[];
  rightPhotos: string[];
  heartAccent: boolean;
  filterId: StripFilterId;
  frameStyle: StripFrameId;
  leftCity?: string;
  rightCity?: string;
  onToggleHeart: (next: boolean) => void;
  onChangeFilter: (next: StripFilterId) => void;
  onChangeFrameStyle: (next: StripFrameId) => void;
  onMakeYourOwn: () => void;
}

export function PrinterDispenser({
  sessionId,
  leftPhotos,
  rightPhotos,
  heartAccent,
  filterId,
  frameStyle,
  leftCity,
  rightCity,
  onToggleHeart,
  onChangeFilter,
  onChangeFrameStyle,
  onMakeYourOwn,
}: PrinterDispenserProps) {
  const [printCycle, setPrintCycle] = useState(0);
  const [isPrinting, setIsPrinting] = useState(true);
  const [isDownloading, setIsDownloading] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setIsPrinting(true);
    soundEngine.playPrinterFeed();
    const timer = window.setTimeout(() => {
      setIsPrinting(false);
    }, 2400);
    return () => window.clearTimeout(timer);
  }, [printCycle]);

  const handleDownload = async () => {
    try {
      setIsDownloading(true);
      await downloadStripPng({
        leftPhotos,
        rightPhotos,
        heartAccent,
        leftCity,
        rightCity,
        filterId,
        frameStyle,
      });
    } finally {
      setIsDownloading(false);
    }
  };

  const handleCopyLink = async () => {
    const shareUrl = `${window.location.origin}/?b=${sessionId}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      window.prompt("Copy your finished photo booth link:", shareUrl);
    }
  };

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-8 py-4 sm:py-8 grid grid-cols-1 lg:grid-cols-[1fr_380px] items-center gap-10 lg:gap-12">
      {/* LEFT / CENTER STAGE: SILVER RETRO PHOTO BOOTH DISPENSER */}
      <div className="flex flex-col items-center justify-center">
        <div className="mb-4 text-center">
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#6B675E] mb-1">
            {isPrinting ? "DEVELOPING IN PROGRESS..." : "FINAL TOUCHES ★"}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl uppercase tracking-tight text-[#141414]">
            {isPrinting ? "PRINTING YOUR STRIP" : "MAKE IT YOURS"}
          </h1>
        </div>

        {/* Top metallic dispenser unit */}
        <div className="relative z-20 w-[300px] sm:w-[344px] h-[58px] rounded-[12px] bg-gradient-to-b from-[#F4F4F5] via-[#DCDEE2] to-[#BFC3C9] border border-[#AEB3BA] shadow-[0_8px_20px_rgba(0,0,0,0.14),inset_0_1px_1px_rgba(255,255,255,0.9)] flex items-center justify-between px-5">
          <span className="font-sans text-[11px] tracking-[0.06em] text-[#6B7078] font-medium select-none">
            other
          </span>

          {/* Dispenser slit */}
          <div className="w-[180px] sm:w-[214px] h-[7px] rounded-full bg-gradient-to-b from-[#17181A] to-[#2B2D31] shadow-[inset_0_2px_4px_rgba(0,0,0,0.85),0_1px_0_rgba(255,255,255,0.65)]" />

          {/* Status LED */}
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
        <div className="relative w-[274px] sm:w-[316px] flex justify-center">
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
                heartAccent={heartAccent}
                leftCity={leftCity}
                rightCity={rightCity}
                filterId={filterId}
                frameStyle={frameStyle}
                compact
                showFooter
              />
            </div>
          </div>
        </div>

        {/* Bottom brushed metallic catch tray */}
        <div className="relative z-20 -mt-5 w-[288px] sm:w-[332px] flex flex-col items-center">
          <div className="w-full h-[38px] rounded-t-[6px] rounded-b-[10px] bg-gradient-to-b from-[#E3E5E8] via-[#C9CDD3] to-[#B0B5BD] border border-[#9DA2AA] shadow-[0_6px_16px_rgba(0,0,0,0.16),inset_0_1px_1px_rgba(255,255,255,0.85)]" />
          <div className="w-[308px] sm:w-[356px] h-[14px] -mt-[2px] rounded-full bg-gradient-to-b from-[#EAECEF] via-[#D2D6DC] to-[#B3B8C0] border border-[#A4A9B1] shadow-[0_10px_24px_rgba(0,0,0,0.18)]" />
        </div>

        {/* Quick secondary links beneath printer */}
        <div className="flex items-center justify-center gap-6 mt-5">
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

      {/* RIGHT SIDEBAR: FINAL FILTERS, FRAME & EXPORT */}
      <aside className="w-full max-w-md mx-auto lg:max-w-none flex flex-col gap-4">
        {/* 01 PHOTO FILTER */}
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
                  className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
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

        {/* 02 FRAME THE STRIP */}
        <div className="rounded-2xl border border-[#141414]/12 bg-[#FAF8F3]/85 backdrop-blur-sm p-4 shadow-[0_6px_20px_rgba(20,20,20,0.05)]">
          <div className="flex items-center justify-between mb-3">
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#6B675E]">
              02 · Frame the strip
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {STRIP_FRAMES.map((frame) => {
              const active = frameStyle === frame.id;
              return (
                <button
                  key={frame.id}
                  type="button"
                  onClick={() => onChangeFrameStyle(frame.id)}
                  className={`rounded-xl border px-2.5 py-2.5 text-left transition cursor-pointer ${
                    active
                      ? "border-[#141414] bg-[#141414] text-[#FAF8F3]"
                      : "border-[#141414]/12 bg-white/75 text-[#141414] hover:bg-white hover:border-[#141414]/30"
                  }`}
                >
                  <span className="block text-[11px] font-semibold leading-tight">
                    {frame.name}
                  </span>
                  <span
                    className={`block text-[9.5px] leading-tight mt-0.5 ${
                      active ? "text-white/70" : "text-[#6B675E]"
                    }`}
                  >
                    {frame.subtitle}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 03 FINISH & EXPORT */}
        <div className="rounded-2xl border border-[#141414]/12 bg-[#FAF8F3]/85 backdrop-blur-sm p-4 shadow-[0_6px_20px_rgba(20,20,20,0.05)] flex flex-col gap-2.5">
          <div className="flex items-center justify-between mb-0.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#6B675E]">
              03 · Finish & Export
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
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
              HEART {heartAccent ? "ON" : "OFF"}
            </button>

            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#141414]/15 bg-white/75 px-3 py-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#141414] hover:bg-white transition cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                  COPIED
                </>
              ) : (
                <>
                  <Link2 className="w-3.5 h-3.5" />
                  SHARE LINK
                </>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={handleDownload}
            disabled={isDownloading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#141414] text-[#FAF8F3] px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#2a2a2a] active:scale-[0.99] transition cursor-pointer disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            {isDownloading ? "PREPARING PNG..." : "SAVE IMAGE (PNG)"}
          </button>

          <p className="text-center font-mono text-[10px] uppercase tracking-[0.12em] text-[#8A857A]">
            {leftCity && rightCity
              ? `${leftCity} × ${rightCity}`
              : "4×2 HIGH-RES PHOTO STRIP"}
          </p>
        </div>
      </aside>
    </div>
  );
}
