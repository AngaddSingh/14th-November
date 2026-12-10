import { NextResponse } from "next/server";
import {
  getSession,
  isValidSessionId,
  saveSession,
  validatePhotosArray,
} from "@/lib/storage";
import {
  STRIP_FILTERS,
  STRIP_FRAMES,
  type StripFilterId,
  type StripFrameId,
} from "@/types/booth";

const VALID_FILTERS = new Set<string>(STRIP_FILTERS.map((f) => f.id));
const VALID_FRAMES = new Set<string>(STRIP_FRAMES.map((f) => f.id));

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
      rightPhotos?: unknown;
      rightCity?: unknown;
      heartAccent?: unknown;
      filter?: unknown;
      frameStyle?: unknown;
    };

    if (body.rightPhotos !== undefined) {
      if (existing.rightPhotos.length === 4) {
        return NextResponse.json(
          { error: "This photo strip has already been completed." },
          { status: 409 }
        );
      }

      if (!validatePhotosArray(body.rightPhotos)) {
        return NextResponse.json(
          { error: "Expected exactly 4 valid captured photos." },
          { status: 400 }
        );
      }

      existing.rightPhotos = body.rightPhotos;
      existing.completedAt = new Date().toISOString();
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
