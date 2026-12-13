import { promises as fs } from "fs";
import path from "path";
import crypto from "crypto";
import type { BoothSession, LiveRoom } from "@/types/booth";

const LOCAL_DIR = path.join(process.cwd(), ".booth-sessions");
const SESSION_ID_REGEX = /^[a-zA-Z0-9_-]{6,24}$/;

const SUPABASE_URL = process.env.SUPABASE_URL?.trim().replace(/\/$/, "");
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const SUPABASE_BUCKET = process.env.SUPABASE_BUCKET?.trim() || "booth-photos";

function getSupabaseHeaders(
  extra?: Record<string, string>
): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: SUPABASE_KEY!,
    ...extra,
  };
  // Legacy JWT keys (eyJ...) need Bearer auth; new sb_secret_... keys only use apikey
  if (SUPABASE_KEY && SUPABASE_KEY.startsWith("eyJ")) {
    headers.Authorization = `Bearer ${SUPABASE_KEY}`;
  }
  return headers;
}

export function isValidSessionId(id: string): boolean {
  return SESSION_ID_REGEX.test(id);
}

export function generateSessionId(): string {
  return crypto.randomBytes(7).toString("base64url").slice(0, 10);
}

export function validatePhotosArray(
  photos: unknown,
  expectedCount = 4
): photos is string[] {
  if (!Array.isArray(photos) || photos.length !== expectedCount) {
    return false;
  }
  return photos.every(
    (item) =>
      typeof item === "string" &&
      item.startsWith("data:image/") &&
      item.length < 1_500_000
  );
}

export function validateClipsArray(
  clips: unknown,
  expectedCount = 4
): clips is string[][] {
  if (!Array.isArray(clips) || clips.length !== expectedCount) {
    return false;
  }
  return clips.every(
    (burst) =>
      Array.isArray(burst) &&
      burst.length <= 8 &&
      burst.every(
        (frame) =>
          typeof frame === "string" &&
          frame.startsWith("data:image/") &&
          frame.length < 250_000
      )
  );
}

function useSupabase(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_KEY);
}

async function ensureLocalDir(): Promise<void> {
  await fs.mkdir(LOCAL_DIR, { recursive: true });
}

async function readJsonDoc<T>(key: string): Promise<T | null> {
  if (useSupabase()) {
    const res = await fetch(
      `${SUPABASE_URL}/storage/v1/object/${SUPABASE_BUCKET}/${key}?cb=${Date.now()}`,
      {
        headers: getSupabaseHeaders({
          "Cache-Control": "no-cache, no-store",
          Pragma: "no-cache",
        }),
        cache: "no-store",
      }
    );
    if (res.status === 404 || res.status === 400) return null;
    if (!res.ok) {
      const detail = await res.text();
      throw new Error(`Supabase read failed (${res.status}): ${detail}`);
    }
    return (await res.json()) as T;
  }

  try {
    const filePath = path.join(LOCAL_DIR, key);
    const raw = await fs.readFile(filePath, "utf8");
    return JSON.parse(raw) as T;
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }
    throw err;
  }
}

async function writeJsonDoc<T>(key: string, doc: T): Promise<void> {
  const payload = JSON.stringify(doc);

  if (useSupabase()) {
    const upload = () =>
      fetch(`${SUPABASE_URL}/storage/v1/object/${SUPABASE_BUCKET}/${key}`, {
        method: "POST",
        headers: getSupabaseHeaders({
          "Content-Type": "application/json",
          "x-upsert": "true",
        }),
        body: payload,
      });

    let res = await upload();
    if (!res.ok) {
      const detail = await res.text();
      // If bucket doesn't exist yet, attempt to create it automatically once
      if (res.status === 404 || detail.toLowerCase().includes("bucket")) {
        const createRes = await fetch(`${SUPABASE_URL}/storage/v1/bucket`, {
          method: "POST",
          headers: getSupabaseHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            id: SUPABASE_BUCKET,
            name: SUPABASE_BUCKET,
            public: false,
          }),
        });
        if (createRes.ok) {
          res = await upload();
          if (res.ok) return;
        }
      }
      throw new Error(`Supabase write failed (${res.status}): ${detail}`);
    }
    return;
  }

  if (!useSupabase() && process.env.VERCEL) {
    throw new Error(
      "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in Vercel Environment Variables."
    );
  }

  await ensureLocalDir();
  const filePath = path.join(LOCAL_DIR, key);
  await fs.writeFile(filePath, payload, "utf8");
}

export async function getSession(id: string): Promise<BoothSession | null> {
  if (!isValidSessionId(id)) return null;
  const [session, leftClips, rightClips] = await Promise.all([
    readJsonDoc<BoothSession>(`${id}.json`),
    readJsonDoc<string[][]>(`${id}-left-clips.json`),
    readJsonDoc<string[][]>(`${id}-right-clips.json`),
  ]);
  if (!session) return null;
  return {
    ...session,
    leftClips: leftClips ?? session.leftClips,
    rightClips: rightClips ?? session.rightClips,
  };
}

export async function saveSession(session: BoothSession): Promise<void> {
  if (!isValidSessionId(session.id)) {
    throw new Error("Invalid session ID");
  }
  await writeJsonDoc(`${session.id}.json`, session);
}

export async function saveSessionClips(
  id: string,
  side: "left" | "right",
  clips: string[][]
): Promise<void> {
  if (!isValidSessionId(id)) {
    throw new Error("Invalid session ID");
  }
  await writeJsonDoc(`${id}-${side}-clips.json`, clips);
}

export interface LivePeerState {
  city?: string;
  mirrored?: boolean;
  connectedAt?: number;
  preview?: string;
  previewAt?: number;
  sdp?: string;
  ice?: string[];
  photos?: string[];
  clips?: string[][];
}

export async function getLiveRoom(id: string): Promise<LiveRoom | null> {
  if (!isValidSessionId(id)) return null;
  const [meta, host, guest] = await Promise.all([
    readJsonDoc<LiveRoom>(`live-${id}.json`),
    readJsonDoc<LivePeerState>(`live-${id}-host.json`),
    readJsonDoc<LivePeerState>(`live-${id}-guest.json`),
  ]);
  if (!meta) return null;
  return mergeLiveRoom(meta, host, guest);
}

export function mergeLiveRoom(
  meta: LiveRoom,
  host: LivePeerState | null,
  guest: LivePeerState | null
): LiveRoom {
  return {
    ...meta,
    hostCity: host?.city ?? meta.hostCity,
    guestCity: guest?.city ?? meta.guestCity,
    hostMirrored: host?.mirrored ?? meta.hostMirrored ?? true,
    guestMirrored: guest?.mirrored ?? meta.guestMirrored ?? true,
    hostConnectedAt: host?.connectedAt ?? meta.hostConnectedAt,
    guestConnectedAt: guest?.connectedAt ?? meta.guestConnectedAt,
    hostPreview: host?.preview ?? meta.hostPreview,
    guestPreview: guest?.preview ?? meta.guestPreview,
    hostPreviewAt: host?.previewAt ?? meta.hostPreviewAt,
    guestPreviewAt: guest?.previewAt ?? meta.guestPreviewAt,
    offerSdp: host?.sdp ?? meta.offerSdp,
    answerSdp: guest?.sdp ?? meta.answerSdp,
    hostIce: host?.ice ?? meta.hostIce,
    guestIce: guest?.ice ?? meta.guestIce,
    hostPhotos: host?.photos ?? meta.hostPhotos,
    guestPhotos: guest?.photos ?? meta.guestPhotos,
    hostClips: host?.clips ?? meta.hostClips,
    guestClips: guest?.clips ?? meta.guestClips,
  };
}

export async function getLiveRoomMeta(id: string): Promise<LiveRoom | null> {
  if (!isValidSessionId(id)) return null;
  return readJsonDoc<LiveRoom>(`live-${id}.json`);
}

export async function saveLiveRoom(room: LiveRoom): Promise<void> {
  if (!isValidSessionId(room.id)) {
    throw new Error("Invalid live room ID");
  }
  await writeJsonDoc(`live-${room.id}.json`, room);
}

export async function getLivePeerState(
  id: string,
  role: "host" | "guest"
): Promise<LivePeerState | null> {
  if (!isValidSessionId(id)) return null;
  return readJsonDoc<LivePeerState>(`live-${id}-${role}.json`);
}

export async function saveLivePeerState(
  id: string,
  role: "host" | "guest",
  state: LivePeerState
): Promise<void> {
  if (!isValidSessionId(id)) {
    throw new Error("Invalid live room ID");
  }
  await writeJsonDoc(`live-${id}-${role}.json`, state);
}
