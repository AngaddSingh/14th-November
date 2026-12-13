export type StripFilterId =
  | "original-bw"
  | "normal"
  | "cool-bw"
  | "dreamy"
  | "warm-film"
  | "vintage-flash"
  | "sepia";

export type StripFrameId =
  | "torn-paper"
  | "classic-dark"
  | "soft-cream"
  | "pastel-pink"
  | "baby-blue"
  | "gingham"
  | "film-35mm";

export type BoothLayoutId = "2x4" | "2x3" | "2x2" | "4x2" | "4x4" | "1x4";

export type BoothAspectId = "classic" | "portrait" | "wide";

export type BoothPatternId =
  | "split"
  | "alternate"
  | "checkerboard"
  | "top-bottom";

export type TimerSeconds = 3 | 5 | 10;

export type StickerKind =
  | "star"
  | "heart"
  | "sparkle"
  | "bow"
  | "flower"
  | "moon"
  | "kiss"
  | "butterfly";

export interface StripSticker {
  id: string;
  kind: StickerKind;
  xPct: number;
  yPct: number;
  scale?: number;
  rotate?: number;
}

export interface StickerPreset {
  kind: StickerKind;
  label: string;
  glyph: string;
  color: string;
}

export const STICKER_PRESETS: StickerPreset[] = [
  { kind: "star", label: "Star", glyph: "★", color: "#141414" },
  { kind: "heart", label: "Heart", glyph: "♥", color: "#D92D20" },
  { kind: "sparkle", label: "Sparkle", glyph: "✦", color: "#D97706" },
  { kind: "bow", label: "Bow", glyph: "🎀", color: "#DB2777" },
  { kind: "flower", label: "Flower", glyph: "✿", color: "#E11D48" },
  { kind: "moon", label: "Moon", glyph: "☾", color: "#334155" },
  { kind: "kiss", label: "Kiss", glyph: "💋", color: "#BE123C" },
  { kind: "butterfly", label: "Butterfly", glyph: "🦋", color: "#2563EB" },
];

export interface BoothLayoutPreset {
  id: BoothLayoutId;
  label: string;
  cols: number;
  rows: number;
  shotsPerPerson: number;
  description: string;
}

export interface BoothAspectPreset {
  id: BoothAspectId;
  label: string;
  ratioLabel: string;
  ratio: number;
}

export interface BoothPatternPreset {
  id: BoothPatternId;
  label: string;
  subtitle: string;
}

export const BOOTH_LAYOUTS: BoothLayoutPreset[] = [
  {
    id: "2x4",
    label: "2 × 4",
    cols: 2,
    rows: 4,
    shotsPerPerson: 4,
    description: "Classic 8-frame strip",
  },
  {
    id: "2x3",
    label: "2 × 3",
    cols: 2,
    rows: 3,
    shotsPerPerson: 3,
    description: "6-frame strip",
  },
  {
    id: "2x2",
    label: "2 × 2",
    cols: 2,
    rows: 2,
    shotsPerPerson: 2,
    description: "4-frame mini quad",
  },
  {
    id: "4x2",
    label: "4 × 2",
    cols: 4,
    rows: 2,
    shotsPerPerson: 4,
    description: "Wide 8-frame grid",
  },
  {
    id: "4x4",
    label: "4 × 4",
    cols: 4,
    rows: 4,
    shotsPerPerson: 8,
    description: "Mega 16-frame grid",
  },
  {
    id: "1x4",
    label: "1 × 4",
    cols: 1,
    rows: 4,
    shotsPerPerson: 2,
    description: "Single vertical strip",
  },
];

export const BOOTH_ASPECTS: BoothAspectPreset[] = [
  { id: "classic", label: "Square", ratioLabel: "1:1", ratio: 1 / 0.96 },
  { id: "portrait", label: "Portrait", ratioLabel: "3:4", ratio: 3 / 4 },
  { id: "wide", label: "Wide", ratioLabel: "4:3", ratio: 4 / 3 },
];

export const BOOTH_PATTERNS: BoothPatternPreset[] = [
  { id: "split", label: "Side / Side", subtitle: "You left · Them right" },
  { id: "alternate", label: "Alternate", subtitle: "1st · 2nd · 1st · 2nd" },
  { id: "checkerboard", label: "Checker", subtitle: "Crisscross mix" },
  {
    id: "top-bottom",
    label: "Top / Bottom",
    subtitle: "You top · Them bottom",
  },
];

export function getLayoutPreset(id?: BoothLayoutId): BoothLayoutPreset {
  return BOOTH_LAYOUTS.find((l) => l.id === id) ?? BOOTH_LAYOUTS[0];
}

export function getAspectPreset(id?: BoothAspectId): BoothAspectPreset {
  return BOOTH_ASPECTS.find((a) => a.id === id) ?? BOOTH_ASPECTS[0];
}

export interface SlotAssignment {
  index: number;
  row: number;
  col: number;
  owner: "left" | "right";
  photoIndex: number;
}

export function getSlotAssignments(
  layoutId: BoothLayoutId = "2x4",
  patternId: BoothPatternId = "split"
): SlotAssignment[] {
  const layout = getLayoutPreset(layoutId);
  const { cols, rows } = layout;
  const total = cols * rows;

  let leftCounter = 0;
  let rightCounter = 0;
  const slots: SlotAssignment[] = [];

  for (let i = 0; i < total; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    let owner: "left" | "right" = "left";

    if (patternId === "alternate") {
      owner = i % 2 === 0 ? "left" : "right";
    } else if (patternId === "checkerboard") {
      owner = (row + col) % 2 === 0 ? "left" : "right";
    } else if (patternId === "top-bottom") {
      owner = i < total / 2 ? "left" : "right";
    } else {
      if (cols === 1) {
        owner = i < total / 2 ? "left" : "right";
      } else {
        owner = col < cols / 2 ? "left" : "right";
      }
    }

    const photoIndex = owner === "left" ? leftCounter++ : rightCounter++;
    slots.push({ index: i, row, col, owner, photoIndex });
  }

  return slots;
}

export interface StripFilterPreset {
  id: StripFilterId;
  name: string;
  tagline: string;
  cssFilter: string;
  tintOverlay?: string;
  vignette?: boolean;
  swatchGradient: string;
}

export interface StripFramePreset {
  id: StripFrameId;
  name: string;
  subtitle: string;
  swatch: string;
}

export const STRIP_FILTERS: StripFilterPreset[] = [
  {
    id: "original-bw",
    name: "Original B&W",
    tagline: "Classic booth film",
    cssFilter: "grayscale(100%) contrast(116%) brightness(102%)",
    swatchGradient: "linear-gradient(135deg, #1b1b1b 0%, #8c8c8c 100%)",
  },
  {
    id: "normal",
    name: "Normal",
    tagline: "No filter · natural color",
    cssFilter: "none",
    swatchGradient:
      "linear-gradient(135deg, #f59e0b 0%, #ec4899 50%, #3b82f6 100%)",
  },
  {
    id: "cool-bw",
    name: "Cool B&W",
    tagline: "Crisp silver contrast",
    cssFilter: "grayscale(100%) contrast(130%) brightness(108%)",
    tintOverlay: "rgba(186, 210, 235, 0.08)",
    swatchGradient: "linear-gradient(135deg, #0f172a 0%, #cbd5e1 100%)",
  },
  {
    id: "dreamy",
    name: "Dreamy Color",
    tagline: "Soft rosy pastel glow",
    cssFilter: "saturate(116%) contrast(94%) brightness(108%)",
    tintOverlay: "rgba(255, 212, 224, 0.14)",
    swatchGradient: "linear-gradient(135deg, #fbcfe8 0%, #fde68a 100%)",
  },
  {
    id: "warm-film",
    name: "Warm Film",
    tagline: "Golden 35mm nostalgia",
    cssFilter: "sepia(24%) saturate(114%) contrast(106%) brightness(103%)",
    tintOverlay: "rgba(255, 218, 165, 0.10)",
    swatchGradient: "linear-gradient(135deg, #f59e0b 0%, #fef3c7 100%)",
  },
  {
    id: "vintage-flash",
    name: "Vintage Flash",
    tagline: "Punchy disposable cam",
    cssFilter: "contrast(124%) saturate(108%) sepia(14%) brightness(104%)",
    vignette: true,
    swatchGradient: "linear-gradient(135deg, #44403c 0%, #fdba74 100%)",
  },
  {
    id: "sepia",
    name: "90s Sepia",
    tagline: "Warm archival print",
    cssFilter: "sepia(76%) contrast(110%) brightness(101%)",
    swatchGradient: "linear-gradient(135deg, #78350f 0%, #e7d3b7 100%)",
  },
];

export const STRIP_FRAMES: StripFramePreset[] = [
  {
    id: "torn-paper",
    name: "Torn Paper",
    subtitle: "Serrated cream",
    swatch: "#FAF8F3",
  },
  {
    id: "classic-dark",
    name: "Classic Dark",
    subtitle: "Matte black",
    swatch: "#151515",
  },
  {
    id: "soft-cream",
    name: "Smooth Cream",
    subtitle: "Vintage card",
    swatch: "#F5F0E4",
  },
  {
    id: "pastel-pink",
    name: "Pastel Pink",
    subtitle: "Soft blush",
    swatch: "#FBE8EE",
  },
  {
    id: "baby-blue",
    name: "Baby Blue",
    subtitle: "Dreamy sky",
    swatch: "#E6F0FA",
  },
  {
    id: "gingham",
    name: "Gingham",
    subtitle: "Rose picnic",
    swatch: "#F7D9E2",
  },
  {
    id: "film-35mm",
    name: "35mm Film",
    subtitle: "Sprocket strip",
    swatch: "#1D1D1F",
  },
];

export function getFilterPreset(id?: StripFilterId): StripFilterPreset {
  return STRIP_FILTERS.find((f) => f.id === id) ?? STRIP_FILTERS[0];
}

export interface BoothSession {
  id: string;
  createdAt: string;
  completedAt?: string;
  leftCity?: string;
  rightCity?: string;
  leftPhotos: string[];
  rightPhotos: string[];
  leftClips?: string[][];
  rightClips?: string[][];
  heartAccent: boolean;
  filter?: StripFilterId;
  frameStyle?: StripFrameId;
  layout?: BoothLayoutId;
  aspect?: BoothAspectId;
  pattern?: BoothPatternId;
  stickers?: StripSticker[];
  customNote?: string;
  timerSeconds?: TimerSeconds;
}

export interface LiveRoom {
  id: string;
  createdAt: string;
  layout: BoothLayoutId;
  aspect: BoothAspectId;
  pattern: BoothPatternId;
  timerSeconds: TimerSeconds;
  hostCity?: string;
  guestCity?: string;
  hostMirrored?: boolean;
  guestMirrored?: boolean;
  hostConnectedAt?: number;
  guestConnectedAt?: number;
  hostPreview?: string;
  guestPreview?: string;
  hostPreviewAt?: number;
  guestPreviewAt?: number;
  offerSdp?: string;
  answerSdp?: string;
  hostIce?: string[];
  guestIce?: string[];
  shootStartAt?: number;
  status: "waiting" | "ready" | "shooting" | "completed";
  sessionId?: string;
  hostPhotos?: string[];
  guestPhotos?: string[];
  hostClips?: string[][];
  guestClips?: string[][];
}

export interface PosePrompt {
  index: number;
  label: string;
  cue: string;
  hint: string;
}

export const POSE_PROMPTS: PosePrompt[] = [
  {
    index: 0,
    label: "HALF HEART",
    cue: "MAKE HALF A HEART",
    hint: "Form half a heart toward each other",
  },
  {
    index: 1,
    label: "SIDE GLANCE",
    cue: "LOOK AT THEIR HALF",
    hint: "Turn or peek softly toward them",
  },
  {
    index: 2,
    label: "CHEEK PINCH",
    cue: "SQUISH YOUR CHEEKS",
    hint: "Pinch your cheeks or make a cute face",
  },
  {
    index: 3,
    label: "POINT OVER",
    cue: "POINT AT EACH OTHER",
    hint: "Point across to your other half",
  },
  {
    index: 4,
    label: "PEACE SIGN",
    cue: "THROW A PEACE SIGN",
    hint: "Classic photo-booth peace pose",
  },
  {
    index: 5,
    label: "BLOW A KISS",
    cue: "SEND A LITTLE KISS",
    hint: "Pout or blow a kiss across the miles",
  },
  {
    index: 6,
    label: "FLOWER CHIN",
    cue: "REST ON YOUR HANDS",
    hint: "Cozy chin-rest smile for the camera",
  },
  {
    index: 7,
    label: "SILLY FACE",
    cue: "GO FULL SILLY",
    hint: "Wink, tongue out, or goofy expression",
  },
];

export const COUNTDOWN_SECONDS = 5;
