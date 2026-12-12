"use client";

import React from "react";

interface CartoonCoupleCellProps {
  theme: 0 | 1 | 2;
  row: number; // 0..3
  side: "left" | "right";
}

function CharacterHead({
  theme,
  side,
  row,
}: {
  theme: 0 | 1 | 2;
  side: "left" | "right";
  row: number;
}) {
  const isLeft = side === "left";
  const lookOffset = row === 1 ? (isLeft ? 3.5 : -3.5) : 0;
  const isWink = row === 1 && isLeft;
  const isSquish = row === 2;
  const isSilly = row === 2 && !isLeft;

  // Palette keeps the editorial B&W/sepia booth vibe with soft blush & tiny accents
  const skin = theme === 0 ? "#F5F2EB" : theme === 1 ? (isLeft ? "#FAF8F3" : "#E6DEC8") : isLeft ? "#F4F1EA" : "#EBE3D2";
  const hairOrEar = theme === 0 ? "#1C1C1C" : theme === 1 ? (isLeft ? "#FAF8F3" : "#262320") : isLeft ? "#222222" : "#3A332C";

  return (
    <g className={isSquish ? "animate-cartoon-squish origin-center" : "animate-cartoon-bob"}>
      {/* Ears for animal themes */}
      {theme === 1 && isLeft && (
        <>
          <ellipse cx="43" cy="21" rx="6.5" ry="15" transform="rotate(-10 43 21)" fill={skin} stroke="#141414" strokeWidth="2.4" />
          <ellipse cx="43" cy="22" rx="3" ry="9" transform="rotate(-10 43 22)" fill="#E8B4B8" />
          <ellipse cx="67" cy="21" rx="6.5" ry="15" transform="rotate(10 67 21)" fill={skin} stroke="#141414" strokeWidth="2.4" />
          <ellipse cx="67" cy="22" rx="3" ry="9" transform="rotate(10 67 22)" fill="#E8B4B8" />
        </>
      )}
      {theme === 1 && !isLeft && (
        <>
          <circle cx="34" cy="30" r="9" fill={hairOrEar} stroke="#141414" strokeWidth="2.4" />
          <circle cx="34" cy="30" r="4.5" fill="#D4C7B0" />
          <circle cx="76" cy="30" r="9" fill={hairOrEar} stroke="#141414" strokeWidth="2.4" />
          <circle cx="76" cy="30" r="4.5" fill="#D4C7B0" />
        </>
      )}
      {theme === 2 && isLeft && (
        <>
          <polygon points="31,38 35,17 48,29" fill={hairOrEar} stroke="#141414" strokeWidth="2.4" strokeLinejoin="round" />
          <polygon points="79,38 75,17 62,29" fill={hairOrEar} stroke="#141414" strokeWidth="2.4" strokeLinejoin="round" />
        </>
      )}
      {theme === 2 && !isLeft && (
        <>
          <ellipse cx="29" cy="46" rx="7" ry="13" transform="rotate(14 29 46)" fill={hairOrEar} stroke="#141414" strokeWidth="2.4" />
          <ellipse cx="81" cy="46" rx="7" ry="13" transform="rotate(-14 81 46)" fill={hairOrEar} stroke="#141414" strokeWidth="2.4" />
        </>
      )}

      {/* Long hair back for theme 0 left character */}
      {theme === 0 && isLeft && (
        <path
          d="M27 46 C24 30, 35 18, 55 18 C75 18, 86 30, 83 46 L86 76 C86 78, 78 78, 76 74 L76 58 L34 58 L34 74 C32 78, 24 78, 24 76 Z"
          fill={hairOrEar}
          stroke="#141414"
          strokeWidth="2.2"
        />
      )}

      {/* Shoulders / Sweater */}
      <path
        d="M26 98 C28 77, 40 72, 55 72 C70 72, 82 77, 84 98 Z"
        fill={isLeft ? "#222222" : "#D9D4C7"}
        stroke="#141414"
        strokeWidth="2.4"
      />
      {/* Collar detail */}
      <path
        d="M46 73 Q55 81 64 73"
        fill="none"
        stroke={isLeft ? "#FAF8F3" : "#141414"}
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Head */}
      <ellipse
        cx="55"
        cy="49"
        rx={isSquish ? 24 : 22}
        ry={isSquish ? 19 : 21}
        fill={skin}
        stroke="#141414"
        strokeWidth="2.5"
      />

      {/* Hair bangs for theme 0 */}
      {theme === 0 && isLeft && (
        <path
          d="M33 43 C36 27, 48 23, 55 24 C63 23, 74 27, 77 43 C70 36, 62 35, 55 39 C48 35, 40 36, 33 43 Z"
          fill={hairOrEar}
        />
      )}
      {theme === 0 && !isLeft && (
        <path
          d="M32 45 C31 27, 42 20, 56 20 C70 20, 80 28, 78 45 C73 36, 67 33, 60 36 C56 32, 49 32, 45 36 C40 33, 35 37, 32 45 Z"
          fill={hairOrEar}
        />
      )}

      {/* Cute Kitty whiskers for theme 2 left */}
      {theme === 2 && isLeft && (
        <g stroke="#141414" strokeWidth="1.6" strokeLinecap="round" opacity="0.7">
          <line x1="27" y1="50" x2="36" y2="51" />
          <line x1="27" y1="55" x2="36" y2="54" />
          <line x1="83" y1="50" x2="74" y2="51" />
          <line x1="83" y1="55" x2="74" y2="54" />
        </g>
      )}

      {/* Rosy Blush */}
      <ellipse cx="40" cy="54" rx="4.2" ry="2.4" fill="#F29B9B" opacity="0.75" />
      <ellipse cx="70" cy="54" rx="4.2" ry="2.4" fill="#F29B9B" opacity="0.75" />

      {/* Eyes */}
      <g className="animate-cartoon-blink origin-[55px_47px]">
        {isWink ? (
          <>
            <path
              d={`M${41 + lookOffset} 47 Q${45 + lookOffset} 43 ${49 + lookOffset} 47`}
              fill="none"
              stroke="#141414"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <circle cx={65 + lookOffset} cy="47" r="2.7" fill="#141414" />
            <circle cx={64.2 + lookOffset} cy="46" r="0.9" fill="#FFFFFF" />
          </>
        ) : (
          <>
            <circle cx={45 + lookOffset} cy="47" r="2.7" fill="#141414" />
            <circle cx={44.2 + lookOffset} cy="46" r="0.9" fill="#FFFFFF" />
            <circle cx={65 + lookOffset} cy="47" r="2.7" fill="#141414" />
            <circle cx={64.2 + lookOffset} cy="46" r="0.9" fill="#FFFFFF" />
          </>
        )}
      </g>

      {/* Nose for animal themes */}
      {theme !== 0 && (
        <ellipse cx={55 + lookOffset * 0.5} cy="51.5" rx="2.3" ry="1.6" fill="#141414" />
      )}

      {/* Mouth */}
      {isSilly ? (
        <g>
          <path d="M50 56 Q55 59 60 56" fill="none" stroke="#141414" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M52 57 Q55 65 58 57 Z" fill="#E66A6A" stroke="#141414" strokeWidth="1.4" />
        </g>
      ) : row === 0 || row === 3 ? (
        <path
          d={`M${50 + lookOffset * 0.4} 55 Q${55 + lookOffset * 0.4} 60 ${60 + lookOffset * 0.4} 55`}
          fill="none"
          stroke="#141414"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      ) : (
        <path
          d={`M${51 + lookOffset * 0.5} 56 Q${55 + lookOffset * 0.5} 58.5 ${59 + lookOffset * 0.5} 56`}
          fill="none"
          stroke="#141414"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      )}

      {/* Pose Hands / Gestures */}
      {row === 0 && (
        /* Half-heart arm reaching toward center seam */
        <path
          d={
            isLeft
              ? "M76 80 C88 73, 98 63, 106 60 C108 65, 102 72, 92 78"
              : "M34 80 C22 73, 12 63, 4 60 C2 65, 8 72, 18 78"
          }
          fill={skin}
          stroke="#141414"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}

      {row === 2 && (
        /* Cheek pinch paws/hands */
        <>
          <circle cx="32" cy="57" r="4.8" fill={skin} stroke="#141414" strokeWidth="2.2" />
          <circle cx="78" cy="57" r="4.8" fill={skin} stroke="#141414" strokeWidth="2.2" />
        </>
      )}

      {row === 3 && (
        /* Pointing across the seam */
        <g className="animate-cartoon-point">
          <path
            d={
              isLeft
                ? "M78 79 L101 70 C105 69, 106 74, 101 76 L83 84"
                : "M32 79 L9 70 C5 69, 4 74, 9 76 L27 84"
            }
            fill={skin}
            stroke="#141414"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}
    </g>
  );
}

export function CartoonCoupleCell({
  theme,
  row,
  side,
}: CartoonCoupleCellProps) {
  const isLeft = side === "left";

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#ECE7DC]">
      {/* Soft striped photo-booth curtain backdrop */}
      <div
        className="absolute inset-0 opacity-35"
        style={{
          backgroundImage:
            "repeating-linear-gradient(90deg, transparent 0px, transparent 10px, rgba(20,20,20,0.08) 10px, rgba(20,20,20,0.08) 12px)",
        }}
      />

      <svg
        viewBox="0 0 110 100"
        className="relative z-10 w-full h-full"
        aria-label={`Cartoon couple pose ${row + 1} ${side}`}
      >
        <CharacterHead theme={theme} side={side} row={row} />

        {/* Playful floating sparkles / mini hearts */}
        {row === 0 && (
          <path
            d={
              isLeft
                ? "M20 24 C20 21, 16 20, 16 23 C16 26, 20 29, 20 29 C20 29, 24 26, 24 23 C24 20, 20 21, 20 24 Z"
                : "M90 24 C90 21, 86 20, 86 23 C86 26, 90 29, 90 29 C90 29, 94 26, 94 23 C94 20, 90 21, 90 24 Z"
            }
            fill="#D92D20"
            className="animate-cartoon-float"
          />
        )}

        {row === 3 && (
          <path
            d={
              isLeft
                ? "M20 24 L22 19 L24 24 L29 26 L24 28 L22 33 L20 28 L15 26 Z"
                : "M90 24 L92 19 L94 24 L99 26 L94 28 L92 33 L90 28 L85 26 Z"
            }
            fill="#141414"
            opacity="0.7"
            className="animate-cartoon-float"
          />
        )}
      </svg>
    </div>
  );
}
