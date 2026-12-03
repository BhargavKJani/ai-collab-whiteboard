import * as Y from "yjs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** Saved boards live in a private Supabase Storage bucket, so a board survives when everyone leaves. */
export const BUCKET = "boards";
export const MAX_BYTES = 4 * 1024 * 1024;
export const ROOM_RE = /^[A-Za-z0-9_-]{1,64}$/;

export interface SnapshotStore {
  get(room: string): Promise<Uint8Array | null>;
  put(room: string, data: Uint8Array): Promise<void>;
}

/** Merge an incoming board state with the saved one (Yjs merges are order-independent). */
export function mergeSnapshot(saved: Uint8Array | null, incoming: Uint8Array): Uint8Array {
  const doc = new Y.Doc();
  if (saved) Y.applyUpdate(doc, saved);
  Y.applyUpdate(doc, incoming);
  // A full board state never leaves gaps; leftovers mean the bytes weren't a real board.
  if (doc.store.pendingStructs || doc.store.pendingDs) {
    doc.destroy();
    throw new Error("incomplete update");
  }
  const out = Y.encodeStateAsUpdate(doc);
  doc.destroy();
  return out;
}

export async function saveSnapshot(store: SnapshotStore, room: string, incoming: Uint8Array) {
  if (!ROOM_RE.test(room)) return { status: 400, body: { error: "Bad board id" } };
  if (incoming.length === 0 || incoming.length > MAX_BYTES) return { status: 413, body: { error: "Board too large" } };
  try {
    // Reject anything that isn't a valid Yjs update before storing it.
    const merged = mergeSnapshot(await store.get(room), incoming);
    if (merged.length > MAX_BYTES) return { status: 413, body: { error: "Board too large" } };
    await store.put(room, merged);
    return { status: 200, body: { ok: true, bytes: merged.length } };
  } catch {
    return { status: 400, body: { error: "Invalid board data" } };
  }
}

let cached: SupabaseClient | null = null;
let bucketReady = false;

export function snapshotsEnabled() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export function supabaseSnapshotStore(): SnapshotStore {
  cached ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const sb = cached;
  return {
    async get(room) {
      const { data, error } = await sb.storage.from(BUCKET).download(`${room}.yjs`);
      if (error || !data) return null;
      return new Uint8Array(await data.arrayBuffer());
    },
    async put(room, bytes) {
      if (!bucketReady) {
        // Creates the private bucket on first use; "already exists" is fine.
        await sb.storage.createBucket(BUCKET, { public: false }).catch(() => undefined);
        bucketReady = true;
      }
      const { error } = await sb.storage
        .from(BUCKET)
        .upload(`${room}.yjs`, new Blob([bytes as BlobPart]), { upsert: true, contentType: "application/octet-stream" });
      if (error) throw error;
    },
  };
}
