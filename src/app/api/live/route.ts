import { NextResponse } from "next/server";
import { generateSessionId, saveLiveRoom } from "@/lib/storage";
import {
  BOOTH_ASPECTS,
  BOOTH_LAYOUTS,
  BOOTH_PATTERNS,
  type BoothAspectId,
  type BoothLayoutId,
  type BoothPatternId,
  type LiveRoom,
  type TimerSeconds,
} from "@/types/booth";

const VALID_LAYOUTS = new Set<string>(BOOTH_LAYOUTS.map((l) => l.id));
const VALID_ASPECTS = new Set<string>(BOOTH_ASPECTS.map((a) => a.id));
const VALID_PATTERNS = new Set<string>(BOOTH_PATTERNS.map((p) => p.id));

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      hostCity?: unknown;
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

    const hostCity =
      typeof body.hostCity === "string"
        ? body.hostCity.trim().slice(0, 32)
        : undefined;

    const room: LiveRoom = {
      id: generateSessionId(),
      createdAt: new Date().toISOString(),
      layout,
      aspect,
      pattern,
      timerSeconds,
      hostCity: hostCity || undefined,
      hostConnectedAt: Date.now(),
      status: "waiting",
      hostIce: [],
      guestIce: [],
    };

    await saveLiveRoom(room);
    return NextResponse.json({ room }, { status: 201 });
  } catch (err) {
    console.error("POST /api/live error:", err);
    const detail =
      err instanceof Error ? err.message : "Failed to create live booth room.";
    return NextResponse.json({ error: detail }, { status: 500 });
  }
}
