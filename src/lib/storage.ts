import { promises as fs } from "fs";
import path from "path";
import crypto from "crypto";
import type { BoothSession } from "@/types/booth";

const LOCAL_DIR = path.join(process.cwd(), ".booth-sessions");
const SESSION_ID_REGEX = /^[a-zA-Z0-9_-]{6,24}$/;

const SUPABASE_URL = process.env.SUPABASE_URL?.replace(/\/$/, "");
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SUPABASE_BUCKET = process.env.SUPABASE_BUCKET || "booth-photos";

export function isValidSessionId(id: string): boolean {
  return SESSION_ID_REGEX.test(id);
}

export function generateSessionId(): string {
  return crypto.randomBytes(7).toString("base64url").slice(0, 10);
}

export function validatePhotosArray(photos: unknown): photos is string[] {
  if (!Array.isArray(photos) || photos.length !== 4) {
    return false;
  }
  return photos.every(
    (item) =>
      typeof item === "string" &&
      item.startsWith("data:image/") &&
      item.length < 1_500_000
  );
}

function useSupabase(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_KEY);
}

async function ensureLocalDir(): Promise<void> {
  await fs.mkdir(LOCAL_DIR, { recursive: true });
}

export async function getSession(id: string): Promise<BoothSession | null> {
  if (!isValidSessionId(id)) return null;

  if (useSupabase()) {
    const res = await fetch(
      `${SUPABASE_URL}/storage/v1/object/${SUPABASE_BUCKET}/${id}.json`,
      {
        headers: {
          Authorization: `Bearer ${SUPABASE_KEY}`,
          apikey: SUPABASE_KEY!,
        },
        cache: "no-store",
      }
    );
    if (res.status === 404 || res.status === 400) return null;
    if (!res.ok) {
      throw new Error(`Supabase read failed: ${res.status}`);
    }
    return (await res.json()) as BoothSession;
  }

  try {
    const filePath = path.join(LOCAL_DIR, `${id}.json`);
    const raw = await fs.readFile(filePath, "utf8");
    return JSON.parse(raw) as BoothSession;
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }
    throw err;
  }
}

export async function saveSession(session: BoothSession): Promise<void> {
  if (!isValidSessionId(session.id)) {
    throw new Error("Invalid session ID");
  }

  const payload = JSON.stringify(session);

  if (useSupabase()) {
    const res = await fetch(
      `${SUPABASE_URL}/storage/v1/object/${SUPABASE_BUCKET}/${session.id}.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${SUPABASE_KEY}`,
          apikey: SUPABASE_KEY!,
          "Content-Type": "application/json",
          "x-upsert": "true",
        },
        body: payload,
      }
    );
    if (!res.ok) {
      const detail = await res.text();
      throw new Error(`Supabase write failed (${res.status}): ${detail}`);
    }
    return;
  }

  await ensureLocalDir();
  const filePath = path.join(LOCAL_DIR, `${session.id}.json`);
  await fs.writeFile(filePath, payload, "utf8");
}
