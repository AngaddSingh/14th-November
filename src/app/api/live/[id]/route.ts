import { NextResponse } from "next/server";
import {
  generateSessionId,
  getLivePeerState,
  getLiveRoom,
  getLiveRoomMeta,
  isValidSessionId,
  mergeLiveRoom,
  saveLivePeerState,
  saveLiveRoom,
  saveSession,
  validateClipsArray,
  validatePhotosArray,
} from "@/lib/storage";
import { getLayoutPreset, type BoothSession } from "@/types/booth";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!isValidSessionId(id)) {
    return NextResponse.json({ error: "Invalid room ID." }, { status: 400 });
  }

  try {
    const room = await getLiveRoom(id);
    if (!room) {
      return NextResponse.json(
        { error: "Live booth room not found." },
        { status: 404 }
      );
    }
    return NextResponse.json({ room });
  } catch (err) {
    console.error("GET /api/live/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to fetch live room." },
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
    return NextResponse.json({ error: "Invalid room ID." }, { status: 400 });
  }

  try {
    const meta = await getLiveRoomMeta(id);
    if (!meta) {
      return NextResponse.json(
        { error: "Live booth room not found." },
        { status: 404 }
      );
    }

    const body = (await req.json()) as {
      role?: "host" | "guest";
      city?: unknown;
      preview?: unknown;
      offerSdp?: unknown;
      answerSdp?: unknown;
      iceCandidate?: unknown;
      iceCandidates?: unknown;
      startShoot?: unknown;
      photos?: unknown;
      clips?: unknown;
    };

    const now = Date.now();
    const expectedCount = getLayoutPreset(meta.layout).shotsPerPerson;
    const role = body.role;

    let hostState = await getLivePeerState(id, "host");
    let guestState = await getLivePeerState(id, "guest");

    if (role === "host" || role === "guest") {
      const peer = (role === "host" ? hostState : guestState) ?? {};
      peer.connectedAt = now;

      if (typeof body.city === "string") {
        peer.city = body.city.trim().slice(0, 32) || undefined;
      }
      if (
        typeof body.preview === "string" &&
        body.preview.startsWith("data:image/") &&
        body.preview.length < 180_000
      ) {
        peer.preview = body.preview;
        peer.previewAt = now;
      }
      if (role === "host" && typeof body.offerSdp === "string") {
        peer.sdp = body.offerSdp;
      }
      if (role === "guest" && typeof body.answerSdp === "string") {
        peer.sdp = body.answerSdp;
      }
      if (Array.isArray(body.iceCandidates)) {
        const validCands = body.iceCandidates.filter(
          (c): c is string => typeof c === "string" && c.length < 2048
        );
        const merged = Array.from(new Set([...(peer.ice ?? []), ...validCands]));
        peer.ice = merged.slice(-40);
      } else if (typeof body.iceCandidate === "string") {
        const merged = Array.from(
          new Set([...(peer.ice ?? []), body.iceCandidate])
        );
        peer.ice = merged.slice(-40);
      }
      if (validatePhotosArray(body.photos, expectedCount)) {
        peer.photos = body.photos;
        if (validateClipsArray(body.clips, expectedCount)) {
          peer.clips = body.clips;
        }
      }

      await saveLivePeerState(id, role, peer);
      if (role === "host") {
        hostState = peer;
      } else {
        guestState = peer;
      }
    }

    let metaChanged = false;

    if (role === "guest" && meta.status === "waiting") {
      meta.status = "ready";
      metaChanged = true;
    }

    if (body.startShoot === true && meta.status !== "shooting") {
      meta.status = "shooting";
      meta.shootStartAt = now + 1500;
      meta.sessionId = undefined;
      // Clear previous round's final photos if re-shooting
      if (hostState?.photos) {
        hostState.photos = undefined;
        hostState.clips = undefined;
        await saveLivePeerState(id, "host", hostState);
      }
      if (guestState?.photos) {
        guestState.photos = undefined;
        guestState.clips = undefined;
        await saveLivePeerState(id, "guest", guestState);
      }
      metaChanged = true;
    }

    if (
      !meta.sessionId &&
      hostState?.photos?.length === expectedCount &&
      guestState?.photos?.length === expectedCount
    ) {
      const session: BoothSession = {
        id: generateSessionId(),
        createdAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
        leftCity: hostState.city ?? meta.hostCity,
        rightCity: guestState.city ?? meta.guestCity,
        leftPhotos: hostState.photos,
        rightPhotos: guestState.photos,
        leftClips: hostState.clips,
        rightClips: guestState.clips,
        heartAccent: true,
        filter: "original-bw",
        frameStyle: "torn-paper",
        layout: meta.layout,
        aspect: meta.aspect,
        pattern: meta.pattern,
        stickers: [],
        timerSeconds: meta.timerSeconds,
      };
      await saveSession(session);
      meta.sessionId = session.id;
      meta.status = "completed";
      metaChanged = true;
    }

    if (metaChanged) {
      await saveLiveRoom(meta);
    }

    return NextResponse.json({
      room: mergeLiveRoom(meta, hostState, guestState),
    });
  } catch (err) {
    console.error("PATCH /api/live/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update live room." },
      { status: 500 }
    );
  }
}
