"use client";

import React, { useEffect, useRef, useState } from "react";
import { RotateCcw, X } from "lucide-react";
import {
  getAspectPreset,
  getFilterPreset,
  getLayoutPreset,
  getSlotAssignments,
  STICKER_PRESETS,
  type BoothAspectId,
  type BoothLayoutId,
  type BoothPatternId,
  type StripFilterId,
  type StripFrameId,
  type StripSticker,
} from "@/types/booth";
import { CartoonCoupleCell } from "./CartoonCoupleSlide";

export interface TornPaperStripProps {
  leftPhotos: string[];
  rightPhotos: string[];
  leftClips?: string[][];
  rightClips?: string[][];
  playMotion?: boolean;
  activeSide?: "left" | "right" | null;
  activeShotIndex?: number | null;
  countdown?: number | null;
  isFlashing?: boolean;
  mirrored?: boolean;
  videoRef?: React.RefObject<HTMLVideoElement | null>;
  remoteVideoRef?: React.RefObject<HTMLVideoElement | null>;
  remoteSide?: "left" | "right" | null;
  remotePreviewSrc?: string | null;
  hasRemoteVideoStream?: boolean;
  heartAccent?: boolean;
  leftCity?: string;
  rightCity?: string;
  customNote?: string;
  compact?: boolean;
  showFooter?: boolean;
  filterId?: StripFilterId;
  frameStyle?: StripFrameId;
  layoutId?: BoothLayoutId;
  aspectId?: BoothAspectId;
  patternId?: BoothPatternId;
  idleCartoonTheme?: 0 | 1 | 2 | null;
  editableSide?: "left" | "right" | null;
  onRetakeShot?: (shotIndex: number) => void;
  stickers?: StripSticker[];
  stickersEditable?: boolean;
  onChangeStickers?: (next: StripSticker[]) => void;
  showSeamGhost?: boolean;
}

function SerratedEdge({ position }: { position: "top" | "bottom" }) {
  const points =
    position === "top"
      ? "0,10 5,2 10,9 15,1 20,9 25,3 30,9 35,2 40,10 45,1 50,9 55,3 60,9 65,1 70,10 75,2 80,9 85,1 90,9 95,3 100,10 105,2 110,9 115,1 120,9 125,3 130,9 135,1 140,10 145,2 150,9 155,1 160,9 165,3 170,10 175,2 180,9 185,1 190,9 195,3 200,10 205,2 210,9 215,1 220,9 225,3 230,9 235,1 240,10 245,2 250,9 255,1 260,9 265,3 270,9 275,2 280,10 280,12 0,12"
      : "0,0 280,0 280,2 275,10 270,3 265,9 260,3 255,11 250,3 245,10 240,2 235,11 230,3 225,9 220,3 215,11 210,3 205,10 200,2 195,9 190,3 185,11 180,3 175,10 170,2 165,9 160,3 155,11 150,3 145,10 140,2 135,11 130,3 125,9 120,3 115,11 110,3 105,10 100,2 95,9 90,3 85,11 80,3 75,10 70,2 65,11 60,3 55,9 50,3 45,11 40,2 35,10 30,3 25,9 20,3 15,11 10,3 5,10 0,2";

  return (
    <svg
      viewBox="0 0 280 12"
      preserveAspectRatio="none"
      className="block w-full h-[9px] select-none pointer-events-none"
      aria-hidden="true"
    >
      <polygon points={points} fill="#FAF8F3" />
    </svg>
  );
}

export function TornPaperStrip({
  leftPhotos,
  rightPhotos,
  leftClips = [],
  rightClips = [],
  playMotion = false,
  activeSide = null,
  activeShotIndex = null,
  countdown = null,
  isFlashing = false,
  mirrored = true,
  videoRef,
  remoteVideoRef,
  remoteSide = null,
  remotePreviewSrc = null,
  hasRemoteVideoStream = false,
  heartAccent = true,
  leftCity,
  rightCity,
  customNote,
  compact = false,
  showFooter = false,
  filterId = "original-bw",
  frameStyle = "torn-paper",
  layoutId = "2x4",
  aspectId = "classic",
  patternId = "split",
  idleCartoonTheme = null,
  editableSide = null,
  onRetakeShot,
  stickers = [],
  stickersEditable = false,
  onChangeStickers,
  showSeamGhost = true,
}: TornPaperStripProps) {
  const layout = getLayoutPreset(layoutId);
  const aspect = getAspectPreset(aspectId);
  const slots = getSlotAssignments(layoutId, patternId);

  const [motionStep, setMotionStep] = useState(0);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);
  const stripContainerRef = useRef<HTMLDivElement | null>(null);

  // Cycle motion frames when Live Motion is active
  useEffect(() => {
    if (!playMotion) {
      setMotionStep(0);
      return;
    }
    const maxLen = Math.max(
      1,
      ...leftClips.map((c) => c?.length ?? 0),
      ...rightClips.map((c) => c?.length ?? 0)
    );
    if (maxLen <= 1) return;

    const id = window.setInterval(() => {
      setMotionStep((s) => (s + 1) % maxLen);
    }, 190);
    return () => window.clearInterval(id);
  }, [playMotion, leftClips, rightClips]);

  // Drag stickers cleanly via pointer events
  useEffect(() => {
    if (!draggingId || !stickersEditable || !onChangeStickers) return;

    const handleMove = (e: PointerEvent) => {
      const box = stripContainerRef.current?.getBoundingClientRect();
      if (!box) return;
      const xPct = Math.max(
        4,
        Math.min(96, ((e.clientX - box.left) / box.width) * 100)
      );
      const yPct = Math.max(
        3,
        Math.min(97, ((e.clientY - box.top) / box.height) * 100)
      );
      onChangeStickers(
        stickers.map((s) => (s.id === draggingId ? { ...s, xPct, yPct } : s))
      );
    };

    const handleUp = () => setDraggingId(null);

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    };
  }, [draggingId, stickersEditable, stickers, onChangeStickers]);

  const widthClass =
    layout.cols === 1
      ? compact
        ? "w-[148px] sm:w-[168px]"
        : "w-[172px] sm:w-[196px]"
      : layout.cols === 4
        ? compact
          ? "w-[288px] sm:w-[348px]"
          : "w-[324px] sm:w-[424px]"
        : compact
          ? "w-[220px] sm:w-[248px]"
          : "w-[268px] sm:w-[308px]";

  const preset = getFilterPreset(filterId);
  const cssFilterStyle =
    preset.cssFilter === "none" ? undefined : { filter: preset.cssFilter };

  const isDarkStrip =
    frameStyle === "classic-dark" || frameStyle === "film-35mm";
  const isTorn = frameStyle === "torn-paper";
  const isFilm = frameStyle === "film-35mm";
  const isDense = layout.cols === 4;

  const frameSurfaceClass =
    frameStyle === "classic-dark" || frameStyle === "film-35mm"
      ? "bg-[#151515] rounded-[3px]"
      : frameStyle === "pastel-pink"
        ? "bg-[#FBE8EE] rounded-[4px]"
        : frameStyle === "baby-blue"
          ? "bg-[#E6F0FA] rounded-[4px]"
          : frameStyle === "gingham"
            ? "bg-[#FFF8FA] rounded-[4px]"
            : isTorn
              ? "bg-[#FAF8F3]"
              : "bg-[#FAF8F3] rounded-[3px]";

  const frameInlineStyle: React.CSSProperties | undefined =
    frameStyle === "gingham"
      ? {
          backgroundImage:
            "linear-gradient(90deg, rgba(235,168,190,0.28) 50%, transparent 50%), linear-gradient(rgba(235,168,190,0.28) 50%, transparent 50%)",
          backgroundSize: "16px 16px",
        }
      : undefined;

  let heartColSplit: number | null = null;
  if (layout.cols >= 2) {
    const row0 = slots.filter((s) => s.row === 0);
    const mid = Math.floor(layout.cols / 2) - 1;
    if (row0[mid] && row0[mid + 1] && row0[mid].owner !== row0[mid + 1].owner) {
      heartColSplit = mid;
    } else {
      for (let c = 0; c < layout.cols - 1; c++) {
        if (row0[c].owner !== row0[c + 1].owner) {
          heartColSplit = c;
          break;
        }
      }
    }
  }

  const renderFilterOverlays = () => (
    <>
      {preset.tintOverlay && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ backgroundColor: preset.tintOverlay }}
        />
      )}
      {preset.vignette && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              "radial-gradient(circle, rgba(0,0,0,0) 54%, rgba(0,0,0,0.42) 100%)",
          }}
        />
      )}
    </>
  );

  const renderLiveCell = (seamGhostSrc?: string) => (
    <div className="relative w-full h-full overflow-hidden bg-[#121212]">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        style={cssFilterStyle}
        className={`w-full h-full object-cover ${
          mirrored ? "-scale-x-100" : ""
        }`}
      />
      {renderFilterOverlays()}

      {/* Smart seam ghost alignment hint on Pose 1 (or any matched partner pose) */}
      {showSeamGhost && seamGhostSrc && (
        <img
          src={seamGhostSrc}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none grayscale contrast-125 -scale-x-100 mix-blend-screen"
        />
      )}

      {countdown !== null && countdown > 0 && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div
            className={`flex items-center justify-center rounded-full bg-black/45 backdrop-blur-[2px] border border-white/25 ${
              isDense ? "w-8 h-8" : "w-12 h-12"
            }`}
          >
            <span
              className={`font-display text-white leading-none tracking-tight drop-shadow ${
                isDense ? "text-xl" : "text-3xl"
              }`}
            >
              {countdown}
            </span>
          </div>
        </div>
      )}
      {isFlashing && (
        <div className="absolute inset-0 bg-white animate-flash pointer-events-none z-30" />
      )}
    </div>
  );

  const renderRemoteLiveCell = () => (
    <div className="relative w-full h-full overflow-hidden bg-[#121212]">
      {hasRemoteVideoStream ? (
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          muted
          style={cssFilterStyle}
          className="w-full h-full object-cover"
        />
      ) : remotePreviewSrc ? (
        <img
          src={remotePreviewSrc}
          alt="Partner live preview"
          style={cssFilterStyle}
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center font-mono text-[9px] uppercase tracking-wider text-white/55 px-2 text-center">
          PARTNER LIVE...
        </div>
      )}
      {renderFilterOverlays()}
      <span className="absolute bottom-1 left-1.5 inline-flex items-center gap-1 rounded-full bg-black/55 px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-wider text-white/90">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
        LIVE
      </span>
    </div>
  );

  const rowsArray = Array.from({ length: layout.rows }, (_, r) => r);

  return (
    <div
      ref={stripContainerRef}
      className={`${widthClass} relative select-none drop-shadow-[0_14px_30px_rgba(20,20,20,0.16)] transition-all duration-300`}
    >
      {isTorn && <SerratedEdge position="top" />}

      <div
        style={frameInlineStyle}
        className={`relative flex flex-col ${
          isDense ? "gap-[4px]" : "gap-[6px]"
        } ${
          isFilm
            ? "px-[18px] sm:px-[21px] pt-[12px] pb-[14px]"
            : isTorn
              ? "px-[10px] sm:px-[12px] pt-[6px] pb-[10px]"
              : "px-[10px] sm:px-[12px] pt-[12px] pb-[14px]"
        } transition-colors duration-200 ${frameSurfaceClass}`}
      >
        {/* 35mm Film Sprocket Holes */}
        {isFilm && (
          <>
            <div
              className="absolute left-[4px] top-3 bottom-3 w-[8px] flex flex-col justify-between pointer-events-none"
              aria-hidden="true"
            >
              {Array.from({ length: layout.rows * 3 }, (_, i) => (
                <span
                  key={i}
                  className="w-[7px] h-[11px] rounded-[2px] bg-[#EAE6DC]/90 block"
                />
              ))}
            </div>
            <div
              className="absolute right-[4px] top-3 bottom-3 w-[8px] flex flex-col justify-between pointer-events-none"
              aria-hidden="true"
            >
              {Array.from({ length: layout.rows * 3 }, (_, i) => (
                <span
                  key={i}
                  className="w-[7px] h-[11px] rounded-[2px] bg-[#EAE6DC]/90 block"
                />
              ))}
            </div>
          </>
        )}

        {rowsArray.map((rowIdx) => {
          const rowSlots = slots.filter((s) => s.row === rowIdx);
          const hasHeartSeam = rowIdx === 0 && heartColSplit !== null;

          const seamLeftSlot = hasHeartSeam ? rowSlots[heartColSplit!] : null;
          const seamRightSlot = hasHeartSeam
            ? rowSlots[heartColSplit! + 1]
            : null;

          const seamLeftFilled = seamLeftSlot
            ? Boolean(
                (seamLeftSlot.owner === "left" ? leftPhotos : rightPhotos)[
                  seamLeftSlot.photoIndex
                ]
              )
            : false;
          const seamRightFilled = seamRightSlot
            ? Boolean(
                (seamRightSlot.owner === "left" ? leftPhotos : rightPhotos)[
                  seamRightSlot.photoIndex
                ]
              )
            : false;

          const showCartoonInRow =
            idleCartoonTheme !== null &&
            leftPhotos.length === 0 &&
            rightPhotos.length === 0 &&
            activeSide === null;

          const isSeamActiveShot =
            hasHeartSeam &&
            activeShotIndex !== null &&
            (seamLeftSlot?.photoIndex === activeShotIndex ||
              seamRightSlot?.photoIndex === activeShotIndex);

          const showDashedHeart =
            hasHeartSeam &&
            isSeamActiveShot &&
            !(seamLeftFilled && seamRightFilled);

          const showCompletedHeart =
            hasHeartSeam &&
            heartAccent &&
            ((seamLeftFilled && seamRightFilled) || showCartoonInRow);

          const heartLeftPercent =
            hasHeartSeam && layout.cols > 0
              ? ((heartColSplit! + 1) / layout.cols) * 100
              : 50;

          return (
            <div
              key={rowIdx}
              style={{
                gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))`,
              }}
              className={`relative grid gap-[2px] p-[2px] ${
                isDarkStrip ? "bg-[#0B0B0B]" : "bg-[#111111]"
              }`}
            >
              {rowSlots.map((slot) => {
                const stillSrc =
                  slot.owner === "left"
                    ? leftPhotos[slot.photoIndex]
                    : rightPhotos[slot.photoIndex];

                const burst =
                  slot.owner === "left"
                    ? leftClips[slot.photoIndex]
                    : rightClips[slot.photoIndex];

                const photoSrc =
                  playMotion && burst && burst.length > 0
                    ? (burst[motionStep % burst.length] ?? stillSrc)
                    : stillSrc;

                const isLive =
                  activeSide === slot.owner &&
                  activeShotIndex === slot.photoIndex;

                const isRemoteLive =
                  remoteSide === slot.owner &&
                  activeShotIndex === slot.photoIndex &&
                  !photoSrc;

                const isPartnerMirrorSlot =
                  activeSide === "left" &&
                  slot.owner === "right" &&
                  activeShotIndex === slot.photoIndex &&
                  !isRemoteLive;

                const showCartoon =
                  idleCartoonTheme !== null &&
                  !photoSrc &&
                  !isLive &&
                  activeSide === null;

                const canRetakeSlot =
                  Boolean(photoSrc) &&
                  editableSide === slot.owner &&
                  Boolean(onRetakeShot);

                const seamPartnerSrc =
                  isLive && activeSide === "right" && slot.photoIndex === 0
                    ? leftPhotos[0]
                    : undefined;

                return (
                  <div
                    key={slot.index}
                    style={{ aspectRatio: aspect.ratio }}
                    className="group relative bg-[#0F0F0F] overflow-hidden"
                  >
                    {photoSrc ? (
                      <>
                        <img
                          src={photoSrc}
                          alt={`Pose ${slot.photoIndex + 1} ${slot.owner}`}
                          style={cssFilterStyle}
                          className="w-full h-full object-cover transition-[filter] duration-200"
                        />
                        {renderFilterOverlays()}

                        {canRetakeSlot && (
                          <button
                            type="button"
                            onClick={() => onRetakeShot?.(slot.photoIndex)}
                            title={`Retake pose ${slot.photoIndex + 1}`}
                            className="absolute inset-0 bg-black/20 sm:bg-black/50 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity flex flex-col items-center justify-end sm:justify-center pb-1.5 sm:pb-0 gap-1 text-white cursor-pointer z-20"
                          >
                            <span className="inline-flex items-center gap-1 rounded-full bg-black/65 sm:bg-transparent px-2 py-0.5 sm:p-0">
                              <RotateCcw className="w-3 h-3 sm:w-4 sm:h-4" />
                              <span className="font-mono text-[8px] sm:text-[9px] uppercase tracking-wider">
                                RETAKE #{slot.photoIndex + 1}
                              </span>
                            </span>
                          </button>
                        )}
                      </>
                    ) : isLive ? (
                      <>
                        {renderLiveCell(seamPartnerSrc)}
                        <span
                          className={`absolute top-1 right-1.5 font-mono text-white/80 tracking-wider pointer-events-none z-20 ${
                            isDense ? "text-[8px]" : "text-[10px]"
                          }`}
                        >
                          {slot.photoIndex + 1}/{layout.shotsPerPerson}
                        </span>
                      </>
                    ) : isRemoteLive ? (
                      renderRemoteLiveCell()
                    ) : showCartoon ? (
                      <div
                        key={`c-${idleCartoonTheme}-${slot.index}`}
                        className="w-full h-full animate-slide-fade"
                      >
                        <CartoonCoupleCell
                          theme={idleCartoonTheme}
                          row={slot.photoIndex % 4}
                          side={slot.owner}
                        />
                      </div>
                    ) : (
                      <div className="relative w-full h-full bg-[#0F0F0F] flex items-end justify-center pb-1.5">
                        {isPartnerMirrorSlot && (
                          <>
                            <span
                              className={`absolute top-1 right-1.5 font-mono text-white/75 tracking-wider ${
                                isDense ? "text-[8px]" : "text-[10px]"
                              }`}
                            >
                              {slot.photoIndex + 1}/{layout.shotsPerPerson}
                            </span>
                            {!isDense && (
                              <span className="font-sans text-[10px] tracking-wide text-white/60">
                                their half
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* DASHED HALF-HEART GUIDE ON POSE 1 SEAM */}
              {showDashedHeart && (
                <div
                  style={{ left: `${heartLeftPercent}%` }}
                  className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-20"
                >
                  <svg
                    viewBox="0 0 64 58"
                    className={`${
                      isDense ? "w-8 h-8" : "w-11 h-11 sm:w-12 sm:h-12"
                    } opacity-90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]`}
                    aria-hidden="true"
                  >
                    <path
                      d="M32 52 C32 52 8 36 8 19 C8 10.5 14.5 5 22 5 C26.8 5 30.2 7.5 32 10.8 C33.8 7.5 37.2 5 42 5 C49.5 5 56 10.5 56 19 C56 36 32 52 32 52 Z"
                      fill="none"
                      stroke="rgba(255,255,255,0.9)"
                      strokeWidth="2.2"
                      strokeDasharray="4 3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
              )}

              {/* COMPLETED RED HEART ACCENT */}
              {showCompletedHeart && (
                <div
                  style={{ left: `${heartLeftPercent}%` }}
                  className="absolute top-1/2 -translate-x-1/2 -translate-y-[40%] pointer-events-none z-20"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className={`${
                      isDense ? "w-3.5 h-3.5" : "w-4 h-4 sm:w-[18px] sm:h-[18px]"
                    } drop-shadow-[0_1px_3px_rgba(0,0,0,0.4)]`}
                    aria-hidden="true"
                  >
                    <path
                      fill="#D92D20"
                      d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
                    />
                  </svg>
                </div>
              )}
            </div>
          );
        })}

        {showFooter && (
          <div
            className={`flex items-center justify-between pt-1 px-0.5 font-mono text-[9px] tracking-[0.12em] uppercase ${
              isDarkStrip
                ? "text-white/60"
                : frameStyle === "pastel-pink" || frameStyle === "gingham"
                  ? "text-[#6A3649]"
                  : frameStyle === "baby-blue"
                    ? "text-[#35516B]"
                    : "text-[#6B675E]"
            }`}
          >
            <span className="truncate max-w-[75%]">
              {customNote?.trim()
                ? customNote.trim()
                : leftCity && rightCity
                  ? `${leftCity} × ${rightCity}`
                  : "14th November ★"}
            </span>
            <span>{layout.label.replace(/\s+/g, "")}</span>
          </div>
        )}
      </div>

      {/* DRAGGABLE STICKERS LAYER */}
      {stickers.length > 0 && (
        <div className="absolute inset-0 pointer-events-none z-30">
          {stickers.map((sticker) => {
            const presetSticker = STICKER_PRESETS.find(
              (s) => s.kind === sticker.kind
            );
            if (!presetSticker) return null;

            const isSelected = selectedStickerId === sticker.id;

            return (
              <div
                key={sticker.id}
                style={{
                  left: `${sticker.xPct}%`,
                  top: `${sticker.yPct}%`,
                  transform: `translate(-50%, -50%) rotate(${
                    sticker.rotate ?? 0
                  }deg) scale(${sticker.scale ?? 1})`,
                  color: presetSticker.color,
                }}
                onPointerDown={
                  stickersEditable
                    ? (e) => {
                        e.stopPropagation();
                        setSelectedStickerId(sticker.id);
                        setDraggingId(sticker.id);
                      }
                    : undefined
                }
                className={`group/stk absolute select-none leading-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.22)] ${
                  stickersEditable
                    ? "pointer-events-auto touch-none cursor-grab active:cursor-grabbing hover:scale-110 transition-transform"
                    : "pointer-events-none"
                }`}
              >
                <span className="text-2xl sm:text-[26px] block">
                  {presetSticker.glyph}
                </span>

                {stickersEditable && onChangeStickers && (
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedStickerId(null);
                      onChangeStickers(
                        stickers.filter((s) => s.id !== sticker.id)
                      );
                    }}
                    aria-label="Remove sticker"
                    className={`absolute -top-2 -right-2 w-4 h-4 rounded-full bg-[#141414] text-white transition-opacity flex items-center justify-center cursor-pointer ${
                      isSelected
                        ? "opacity-100"
                        : "opacity-0 group-hover/stk:opacity-100"
                    }`}
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {isTorn && <SerratedEdge position="bottom" />}
    </div>
  );
}
