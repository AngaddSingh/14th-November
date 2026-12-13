import { NextResponse } from "next/server";
import {
  generateSessionId,
  saveSession,
  validateClipsArray,
  validatePhotosArray,
} from "@/lib/storage";
import {
  BOOTH_ASPECTS,
  BOOTH_LAYOUTS,
  BOOTH_PATTERNS,
  getLayoutPreset,
  type BoothAspectId,
  type BoothLayoutId,
  type BoothPatternId,
  type BoothSession,
  type TimerSeconds,
} from "@/types/booth";

const VALID_LAYOUTS = new Set<string>(BOOTH_LAYOUTS.map((l) => l.id));
const VALID_ASPECTS = new Set<string>(BOOTH_ASPECTS.map((a) => a.id));
const VALID_PATTERNS = new Set<string>(BOOTH_PATTERNS.map((p) => p.id));

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      leftPhotos?: unknown;
      leftClips?: unknown;
      leftCity?: unknown;
      layout?: unknown;
      aspect?: unknown;
      pattern?: unknown;
      timerSeconds?: unknown;
    };

    const layout: BoothLayoutId =
      typeof body.layout === "string" && VALID_LAYOUTS.has(body.layout)
        ? (body.layout as BoothLayoutId)
        : "2x4";

    const aspect: BoothAspectId =
      typeof body.aspect === "string" && VALID_ASPECTS.has(body.aspect)
        ? (body.aspect as BoothAspectId)
        : "classic";

    const pattern: BoothPatternId =
      typeof body.pattern === "string" && VALID_PATTERNS.has(body.pattern)
        ? (body.pattern as BoothPatternId)
        : "split";

    const timerSeconds: TimerSeconds =
      body.timerSeconds === 3 || body.timerSeconds === 10
        ? body.timerSeconds
        : 5;

    const expectedCount = getLayoutPreset(layout).shotsPerPerson;

    if (!validatePhotosArray(body.leftPhotos, expectedCount)) {
      return NextResponse.json(
        {
          error: `Expected exactly ${expectedCount} valid captured photos for ${layout}.`,
        },
        { status: 400 }
      );
    }

    const leftClips = validateClipsArray(body.leftClips, expectedCount)
      ? body.leftClips
      : undefined;

    const leftCity =
      typeof body.leftCity === "string"
        ? body.leftCity.trim().slice(0, 32)
        : undefined;

    const session: BoothSession = {
      id: generateSessionId(),
      createdAt: new Date().toISOString(),
      leftCity: leftCity || undefined,
      leftPhotos: body.leftPhotos,
      rightPhotos: [],
      leftClips,
      heartAccent: true,
      filter: "original-bw",
      frameStyle: "torn-paper",
      layout,
      aspect,
      pattern,
      stickers: [],
      timerSeconds,
    };

    await saveSession(session);

    return NextResponse.json({ session }, { status: 201 });
  } catch (err) {
    console.error("POST /api/sessions error:", err);
    const detail =
      err instanceof Error
        ? err.message
        : "Failed to save your photo booth session.";
    return NextResponse.json({ error: detail }, { status: 500 });
  }
}
