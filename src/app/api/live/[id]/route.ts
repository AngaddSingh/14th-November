import { NextResponse } from "next/server";
import {
  generateSessionId,
  getLivePeerState,
  getLiveRoomMeta,
  isValidSessionId,
  mergeLiveRoom,
  saveLivePeerState,
  saveLiveRoom,
  saveSession,
  validateClipsArray,
  validatePhotosArray,
  type LivePeerState,
} from "@/lib/storage";
import {
  getLayoutPreset,
  type BoothSession,
  type LiveRoom,
} from "@/types/booth";

async function ensureCompletedSession(
  id: string,
  meta: LiveRoom,
  hostState: LivePeerState | null,
  guestState: LivePeerState | null
): Promise<LiveRoom> {
  const expectedCount = getLayoutPreset(meta.layout).shotsPerPerson;

  const hostComplete =
    hostState?.photos?.length === expectedCount &&
    hostState.photos.every((p) => typeof p === "string" && p.length > 0);
  const guestComplete =
    guestState?.photos?.length === expectedCount &&
    guestState.photos.every((p) => typeof p === "string" && p.length > 0);

  if (!meta.sessionId && hostComplete && guestComplete) {
    // Re-read fresh meta to avoid duplicate session creation under concurrent requests
    const freshMeta = (await getLiveRoomMeta(id)) ?? meta;
    if (!freshMeta.sessionId) {
      const session: BoothSession = {
        id: generateSessionId(),
        createdAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
        leftCity: hostState!.city ?? freshMeta.hostCity,
        rightCity: guestState!.city ?? freshMeta.guestCity,
        leftPhotos: hostState!.photos!,
        rightPhotos: guestState!.photos!,
        leftClips: hostState!.clips,
        rightClips: guestState!.clips,
        heartAccent: true,
        filter: "original-bw",
        frameStyle: "torn-paper",
        layout: freshMeta.layout,
        aspect: freshMeta.aspect,
        pattern: freshMeta.pattern,
        stickers: [],
        timerSeconds: freshMeta.timerSeconds,
      };
      await saveSession(session);
      freshMeta.sessionId = session.id;
      freshMeta.status = "completed";
      await saveLiveRoom(freshMeta);
    }
    return freshMeta;
  }

  return meta;
}

function sanitizeRoomResponse(room: LiveRoom, lite = false): LiveRoom {
  const base: LiveRoom = {
    ...room,
    hostClips: undefined,
    guestClips: undefined,
  };
  if (lite) {
    base.hostPreview = undefined;
    base.guestPreview = undefined;
    base.offerSdp = undefined;
    base.answerSdp = undefined;
    base.hostIce = undefined;
    base.guestIce = undefined;
  }
  return base;
}

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!isValidSessionId(id)) {
    return NextResponse.json({ error: "Invalid room ID." }, { status: 400 });
  }

  try {
    const lite = new URL(req.url).searchParams.get("lite") === "1";
    const [meta, hostState, guestState] = await Promise.all([
      getLiveRoomMeta(id),
      getLivePeerState(id, "host"),
      getLivePeerState(id, "guest"),
    ]);
    if (!meta) {
      return NextResponse.json(
        { error: "Live booth room not found." },
        { status: 404 }
      );
    }

    const updatedMeta = await ensureCompletedSession(
      id,
      meta,
      hostState,
      guestState
    );

    return NextResponse.json({
      room: sanitizeRoomResponse(
        mergeLiveRoom(updatedMeta, hostState, guestState),
        lite
      ),
    });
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
      mirrored?: unknown;
      preview?: unknown;
      offerSdp?: unknown;
      answerSdp?: unknown;
      iceCandidate?: unknown;
      iceCandidates?: unknown;
      startShoot?: unknown;
      shotIndex?: unknown;
      shotPhoto?: unknown;
      partialPhotos?: unknown;
      photos?: unknown;
      clips?: unknown;
    };

    const now = Date.now();
    const expectedCount = getLayoutPreset(meta.layout).shotsPerPerson;
    const role = body.role;

    let [hostState, guestState] = await Promise.all([
      getLivePeerState(id, "host"),
      getLivePeerState(id, "guest"),
    ]);

    if (role === "host" || role === "guest") {
      const peer = (role === "host" ? hostState : guestState) ?? {};
      peer.connectedAt = now;

      if (typeof body.city === "string") {
        peer.city = body.city.trim().slice(0, 32) || undefined;
      }
      if (typeof body.mirrored === "boolean") {
        peer.mirrored = body.mirrored;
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
        const merged = Array.from(
          new Set([...(peer.ice ?? []), ...validCands])
        );
        peer.ice = merged.slice(-40);
      } else if (typeof body.iceCandidate === "string") {
        const merged = Array.from(
          new Set([...(peer.ice ?? []), body.iceCandidate])
        );
        peer.ice = merged.slice(-40);
      }

      // Cumulative partialPhotos update so earlier frames are never wiped by a stale read
      if (
        Array.isArray(body.partialPhotos) &&
        body.partialPhotos.length > 0 &&
        body.partialPhotos.length <= expectedCount &&
        body.partialPhotos.every(
          (p) =>
            typeof p === "string" &&
            p.startsWith("data:image/") &&
            p.length < 1_500_000
        )
      ) {
        peer.photos = body.partialPhotos as string[];
      } else if (
        typeof body.shotIndex === "number" &&
        Number.isInteger(body.shotIndex) &&
        body.shotIndex >= 0 &&
        body.shotIndex < expectedCount &&
        typeof body.shotPhoto === "string" &&
        body.shotPhoto.startsWith("data:image/") &&
        body.shotPhoto.length < 1_500_000
      ) {
        const nextPhotos = Array.from(
          { length: expectedCount },
          (_, i) => peer.photos?.[i] ?? ""
        );
        nextPhotos[body.shotIndex] = body.shotPhoto;
        peer.photos = nextPhotos;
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

    if (body.startShoot === true) {
      meta.status = "shooting";
      meta.shootStartAt = now + 1300;
      meta.sessionId = undefined;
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

    if (metaChanged) {
      await saveLiveRoom(meta);
    }

    const updatedMeta = await ensureCompletedSession(
      id,
      meta,
      hostState,
      guestState
    );

    return NextResponse.json({
      room: sanitizeRoomResponse(
        mergeLiveRoom(updatedMeta, hostState, guestState),
        false
      ),
    });
  } catch (err) {
    console.error("PATCH /api/live/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update live room." },
      { status: 500 }
    );
  }
}
