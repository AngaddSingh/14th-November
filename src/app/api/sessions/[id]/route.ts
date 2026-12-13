import { NextResponse } from "next/server";
import {
  getSession,
  isValidSessionId,
  saveSession,
  saveSessionClips,
  validateClipsArray,
  validatePhotosArray,
} from "@/lib/storage";
import {
  getLayoutPreset,
  STICKER_PRESETS,
  STRIP_FILTERS,
  STRIP_FRAMES,
  type StickerKind,
  type StripFilterId,
  type StripFrameId,
  type StripSticker,
} from "@/types/booth";

const VALID_FILTERS = new Set<string>(STRIP_FILTERS.map((f) => f.id));
const VALID_FRAMES = new Set<string>(STRIP_FRAMES.map((f) => f.id));
const VALID_STICKERS = new Set<string>(STICKER_PRESETS.map((s) => s.kind));

function sanitizeStickers(raw: unknown): StripSticker[] | null {
  if (!Array.isArray(raw)) return null;
  const cleaned: StripSticker[] = [];
  for (const item of raw.slice(0, 24)) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    if (
      typeof obj.id !== "string" ||
      typeof obj.kind !== "string" ||
      !VALID_STICKERS.has(obj.kind) ||
      typeof obj.xPct !== "number" ||
      typeof obj.yPct !== "number"
    ) {
      continue;
    }
    cleaned.push({
      id: obj.id.slice(0, 32),
      kind: obj.kind as StickerKind,
      xPct: Math.max(4, Math.min(96, obj.xPct)),
      yPct: Math.max(3, Math.min(97, obj.yPct)),
      scale:
        typeof obj.scale === "number"
          ? Math.max(0.6, Math.min(1.8, obj.scale))
          : 1,
      rotate:
        typeof obj.rotate === "number"
          ? Math.max(-45, Math.min(45, obj.rotate))
          : 0,
    });
  }
  return cleaned;
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!isValidSessionId(id)) {
    return NextResponse.json({ error: "Invalid booth ID." }, { status: 400 });
  }

  try {
    const session = await getSession(id);
    if (!session) {
      return NextResponse.json(
        { error: "Photo booth session not found." },
        { status: 404 }
      );
    }
    return NextResponse.json({ session });
  } catch (err) {
    console.error("GET /api/sessions/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to load booth session." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!isValidSessionId(id)) {
    return NextResponse.json({ error: "Invalid booth ID." }, { status: 400 });
  }

  try {
    const existing = await getSession(id);
    if (!existing) {
      return NextResponse.json(
        { error: "Photo booth session not found." },
        { status: 404 }
      );
    }

    const body = (await req.json()) as {
      leftPhotos?: unknown;
      leftClips?: unknown;
      rightPhotos?: unknown;
      rightClips?: unknown;
      rightCity?: unknown;
      heartAccent?: unknown;
      filter?: unknown;
      frameStyle?: unknown;
      stickers?: unknown;
      customNote?: unknown;
    };

    const expectedCount = getLayoutPreset(existing.layout).shotsPerPerson;

    if (body.leftPhotos !== undefined) {
      if (existing.rightPhotos.length === expectedCount) {
        return NextResponse.json(
          { error: "Cannot change creator photos after partner completed." },
          { status: 409 }
        );
      }
      if (!validatePhotosArray(body.leftPhotos, expectedCount)) {
        return NextResponse.json(
          { error: `Expected exactly ${expectedCount} valid photos.` },
          { status: 400 }
        );
      }
      existing.leftPhotos = body.leftPhotos;
      if (validateClipsArray(body.leftClips, expectedCount)) {
        existing.leftClips = body.leftClips;
      }
    }

    if (body.rightPhotos !== undefined) {
      if (existing.rightPhotos.length === expectedCount) {
        return NextResponse.json(
          { error: "This photo strip has already been completed." },
          { status: 409 }
        );
      }

      if (!validatePhotosArray(body.rightPhotos, expectedCount)) {
        return NextResponse.json(
          { error: `Expected exactly ${expectedCount} valid captured photos.` },
          { status: 400 }
        );
      }

      existing.rightPhotos = body.rightPhotos;
      if (validateClipsArray(body.rightClips, expectedCount)) {
        existing.rightClips = body.rightClips;
      }
      existing.completedAt = new Date().toISOString();
    }

    // Save burst clips to separate per-side files so concurrent uploads never overwrite each other
    if (
      body.leftPhotos === undefined &&
      body.rightPhotos === undefined &&
      body.filter === undefined &&
      body.frameStyle === undefined &&
      body.stickers === undefined &&
      body.customNote === undefined &&
      body.heartAccent === undefined
    ) {
      if (validateClipsArray(body.leftClips, expectedCount)) {
        await saveSessionClips(id, "left", body.leftClips);
        existing.leftClips = body.leftClips;
      }
      if (validateClipsArray(body.rightClips, expectedCount)) {
        await saveSessionClips(id, "right", body.rightClips);
        existing.rightClips = body.rightClips;
      }
      return NextResponse.json({ session: existing });
    }

    if (validateClipsArray(body.leftClips, expectedCount)) {
      await saveSessionClips(id, "left", body.leftClips);
      existing.leftClips = body.leftClips;
    }
    if (validateClipsArray(body.rightClips, expectedCount)) {
      await saveSessionClips(id, "right", body.rightClips);
      existing.rightClips = body.rightClips;
    }

    if (typeof body.rightCity === "string") {
      existing.rightCity = body.rightCity.trim().slice(0, 32) || undefined;
    }

    if (typeof body.heartAccent === "boolean") {
      existing.heartAccent = body.heartAccent;
    }

    if (typeof body.filter === "string" && VALID_FILTERS.has(body.filter)) {
      existing.filter = body.filter as StripFilterId;
    }

    if (
      typeof body.frameStyle === "string" &&
      VALID_FRAMES.has(body.frameStyle)
    ) {
      existing.frameStyle = body.frameStyle as StripFrameId;
    }

    if (body.stickers !== undefined) {
      const cleaned = sanitizeStickers(body.stickers);
      if (cleaned) {
        existing.stickers = cleaned;
      }
    }

    if (typeof body.customNote === "string") {
      existing.customNote = body.customNote.trim().slice(0, 42) || undefined;
    }

    await saveSession(existing);

    return NextResponse.json({ session: existing });
  } catch (err) {
    console.error("PATCH /api/sessions/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to complete booth session." },
      { status: 500 }
    );
  }
}
