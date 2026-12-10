export type StripFilterId =
  | "original-bw"
  | "normal"
  | "cool-bw"
  | "dreamy"
  | "warm-film"
  | "vintage-flash"
  | "sepia";

export type StripFrameId = "torn-paper" | "classic-dark" | "soft-cream";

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
    swatchGradient: "linear-gradient(135deg, #f59e0b 0%, #ec4899 50%, #3b82f6 100%)",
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
    subtitle: "Serrated cream strip",
  },
  {
    id: "classic-dark",
    name: "Classic Dark",
    subtitle: "Matte black border",
  },
  {
    id: "soft-cream",
    name: "Smooth Cream",
    subtitle: "Clean vintage card",
  },
];

export function getFilterPreset(id?: StripFilterId): StripFilterPreset {
  return (
    STRIP_FILTERS.find((f) => f.id === id) ?? STRIP_FILTERS[0]
  );
}

export interface BoothSession {
  id: string;
  createdAt: string;
  completedAt?: string;
  leftCity?: string;
  rightCity?: string;
  leftPhotos: string[];
  rightPhotos: string[];
  heartAccent: boolean;
  filter?: StripFilterId;
  frameStyle?: StripFrameId;
}

export interface PosePrompt {
  index: number;
  label: string;
  cue: string;
  hint: string;
  guide: "heart" | "glance" | "cheeks" | "point";
}

export const POSE_PROMPTS: PosePrompt[] = [
  {
    index: 0,
    label: "HALF HEART",
    cue: "MAKE HALF A HEART",
    hint: "Form half a heart toward the middle seam",
    guide: "heart",
  },
  {
    index: 1,
    label: "SIDE GLANCE",
    cue: "LOOK AT THEIR HALF",
    hint: "Turn or peek softly toward the center",
    guide: "glance",
  },
  {
    index: 2,
    label: "CHEEK PINCH",
    cue: "SQUISH YOUR CHEEKS",
    hint: "Pinch your cheeks or make a cute face",
    guide: "cheeks",
  },
  {
    index: 3,
    label: "POINT OVER",
    cue: "POINT AT EACH OTHER",
    hint: "Point across the seam to your other half",
    guide: "point",
  },
];

export const COUNTDOWN_SECONDS = 5;
export const TOTAL_POSES = 4;
