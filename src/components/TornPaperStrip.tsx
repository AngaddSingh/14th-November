"use client";

import React from "react";
import {
  getFilterPreset,
  type StripFilterId,
  type StripFrameId,
} from "@/types/booth";

export interface TornPaperStripProps {
  leftPhotos: string[];
  rightPhotos: string[];
  activeSide?: "left" | "right" | null;
  activeRow?: number | null;
  countdown?: number | null;
  isFlashing?: boolean;
  mirrored?: boolean;
  videoRef?: React.RefObject<HTMLVideoElement | null>;
  heartAccent?: boolean;
  leftCity?: string;
  rightCity?: string;
  compact?: boolean;
  showFooter?: boolean;
  filterId?: StripFilterId;
  frameStyle?: StripFrameId;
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
  activeSide = null,
  activeRow = null,
  countdown = null,
  isFlashing = false,
  mirrored = true,
  videoRef,
  heartAccent = true,
  leftCity,
  rightCity,
  compact = false,
  showFooter = false,
  filterId = "original-bw",
  frameStyle = "torn-paper",
}: TornPaperStripProps) {
  const widthClass = compact
    ? "w-[220px] sm:w-[248px]"
    : "w-[268px] sm:w-[308px]";

  const preset = getFilterPreset(filterId);
  const cssFilterStyle =
    preset.cssFilter === "none" ? undefined : { filter: preset.cssFilter };

  const isDarkStrip = frameStyle === "classic-dark";
  const isTorn = frameStyle === "torn-paper";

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

  const renderLiveCell = () => (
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
      {countdown !== null && countdown > 0 && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="flex items-center justify-center w-12 h-12 rounded-full bg-black/45 backdrop-blur-[2px] border border-white/25">
            <span className="font-display text-3xl text-white leading-none tracking-tight drop-shadow">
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

  return (
    <div
      className={`${widthClass} relative select-none drop-shadow-[0_14px_30px_rgba(20,20,20,0.16)]`}
    >
      {isTorn && <SerratedEdge position="top" />}

      <div
        className={`px-[11px] sm:px-[13px] flex flex-col gap-[6px] transition-colors duration-200 ${
          isDarkStrip
            ? "bg-[#151515] pt-[12px] pb-[14px] rounded-[3px]"
            : isTorn
              ? "bg-[#FAF8F3] pt-[6px] pb-[10px]"
              : "bg-[#FAF8F3] pt-[12px] pb-[14px] rounded-[3px]"
        }`}
      >
        {[0, 1, 2, 3].map((rowIdx) => {
          const leftPhoto = leftPhotos[rowIdx];
          const rightPhoto = rightPhotos[rowIdx];
          const isLeftLive = activeSide === "left" && activeRow === rowIdx;
          const isRightLive = activeSide === "right" && activeRow === rowIdx;
          const isRowActive = activeRow === rowIdx;
          const showDashedHeart =
            rowIdx === 0 && isRowActive && !(leftPhoto && rightPhoto);
          const showCompletedHeart =
            rowIdx === 0 && heartAccent && Boolean(leftPhoto && rightPhoto);

          return (
            <div
              key={rowIdx}
              className={`relative grid grid-cols-2 gap-[2px] p-[2px] ${
                isDarkStrip ? "bg-[#0B0B0B]" : "bg-[#111111]"
              }`}
            >
              {/* LEFT FRAME */}
              <div className="relative aspect-[1/0.96] bg-[#0F0F0F] overflow-hidden">
                {leftPhoto ? (
                  <>
                    <img
                      src={leftPhoto}
                      alt={`Pose ${rowIdx + 1} left`}
                      style={cssFilterStyle}
                      className="w-full h-full object-cover transition-[filter] duration-200"
                    />
                    {renderFilterOverlays()}
                  </>
                ) : isLeftLive ? (
                  renderLiveCell()
                ) : (
                  <div className="w-full h-full bg-[#0F0F0F]" />
                )}
              </div>

              {/* RIGHT FRAME */}
              <div className="relative aspect-[1/0.96] bg-[#0F0F0F] overflow-hidden">
                {rightPhoto ? (
                  <>
                    <img
                      src={rightPhoto}
                      alt={`Pose ${rowIdx + 1} right`}
                      style={cssFilterStyle}
                      className="w-full h-full object-cover transition-[filter] duration-200"
                    />
                    {renderFilterOverlays()}
                  </>
                ) : isRightLive ? (
                  renderLiveCell()
                ) : (
                  <div className="relative w-full h-full bg-[#0F0F0F] flex items-end justify-center pb-2">
                    {isLeftLive && (
                      <>
                        <span className="absolute top-1.5 right-2 font-mono text-[10px] text-white/75 tracking-wider">
                          {rowIdx + 1}/4
                        </span>
                        <span className="font-sans text-[10px] tracking-wide text-white/60">
                          their half
                        </span>
                      </>
                    )}
                  </div>
                )}

                {isRightLive && (
                  <span className="absolute top-1.5 right-2 font-mono text-[10px] text-white/80 tracking-wider pointer-events-none z-20">
                    {rowIdx + 1}/4
                  </span>
                )}
              </div>

              {/* DASHED HALF-HEART GUIDE ON POSE 1 SEAM */}
              {showDashedHeart && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
                  <svg
                    viewBox="0 0 64 58"
                    className="w-11 h-11 sm:w-12 sm:h-12 opacity-90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]"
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
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20 translate-y-[6%]">
                  <svg
                    viewBox="0 0 24 24"
                    className="w-4 h-4 sm:w-[18px] sm:h-[18px] drop-shadow-[0_1px_3px_rgba(0,0,0,0.4)]"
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
              isDarkStrip ? "text-white/55" : "text-[#6B675E]"
            }`}
          >
            <span>
              {leftCity && rightCity
                ? `${leftCity} × ${rightCity}`
                : "other half ★"}
            </span>
            <span>4×2</span>
          </div>
        )}
      </div>

      {isTorn && <SerratedEdge position="bottom" />}
    </div>
  );
}
