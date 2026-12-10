import { NextResponse } from "next/server";
import {
  generateSessionId,
  saveSession,
  validatePhotosArray,
} from "@/lib/storage";
import type { BoothSession } from "@/types/booth";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      leftPhotos?: unknown;
      leftCity?: unknown;
    };

    if (!validatePhotosArray(body.leftPhotos)) {
      return NextResponse.json(
        { error: "Expected exactly 4 valid captured photos." },
        { status: 400 }
      );
    }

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
      heartAccent: true,
      filter: "original-bw",
      frameStyle: "torn-paper",
    };

    await saveSession(session);

    return NextResponse.json({ session }, { status: 201 });
  } catch (err) {
    console.error("POST /api/sessions error:", err);
    return NextResponse.json(
      { error: "Failed to save your photo booth session." },
      { status: 500 }
    );
  }
}
