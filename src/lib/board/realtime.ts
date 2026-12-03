"use client";

import * as Y from "yjs";
import * as awarenessProtocol from "y-protocols/awareness";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";

/**
 * Yjs sync over Supabase Realtime broadcast: no extra socket server to host.
 *
 * - Board edits are sent as Yjs updates (batched every 40 ms).
 * - On join, a peer asks for what it is missing (its state vector); every peer answers
 *   with the diff, and the newcomer sends back its own state so offline edits merge.
 * - Presence (cursors, names, selection) uses the standard Yjs awareness protocol,
 *   throttled so cursor moves stay under Supabase's message limits.
 */

type Status = "connecting" | "connected" | "disconnected";
type Listener = (e: { status: Status }) => void;

const ORIGIN = Symbol("supabase-realtime");

export function toB64(u: Uint8Array): string {
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}

export function fromB64(s: string): Uint8Array {
  const bin = atob(s);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}

export class SupabaseYProvider {
  readonly awareness: awarenessProtocol.Awareness;
  wsconnected = false;
  private channel: RealtimeChannel;
  private listeners = new Set<Listener>();
  private pending: Uint8Array[] = [];
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private awTimer: ReturnType<typeof setTimeout> | null = null;
  private awDirty = new Set<number>();
  private destroyed = false;

  constructor(
    private client: SupabaseClient,
    room: string,
    private doc: Y.Doc,
  ) {
    this.awareness = new awarenessProtocol.Awareness(doc);
    this.channel = client.channel(`board:${room}`, { config: { broadcast: { self: false, ack: false } } });

    this.channel
      .on("broadcast", { event: "u" }, ({ payload }) => {
        Y.applyUpdate(doc, fromB64(payload.d), ORIGIN);
      })
      .on("broadcast", { event: "sync" }, ({ payload }) => {
        // Someone joined: send them what they lack, plus our presence.
        const diff = Y.encodeStateAsUpdate(doc, fromB64(payload.sv));
        if (diff.length > 2) this.send("u", { d: toB64(diff) });
        this.sendAwareness([this.awareness.clientID]);
      })
      .on("broadcast", { event: "aw" }, ({ payload }) => {
        awarenessProtocol.applyAwarenessUpdate(this.awareness, fromB64(payload.d), ORIGIN);
      })
      .subscribe((state) => {
        if (this.destroyed) return;
        if (state === "SUBSCRIBED") {
          this.wsconnected = true;
          this.emit("connected");
          this.send("sync", { sv: toB64(Y.encodeStateVector(doc)) });
          // Share local/offline edits with whoever is already here.
          const full = Y.encodeStateAsUpdate(doc);
          if (full.length > 2) this.send("u", { d: toB64(full) });
          this.sendAwareness([this.awareness.clientID]);
        } else if (state === "CHANNEL_ERROR" || state === "TIMED_OUT" || state === "CLOSED") {
          this.wsconnected = false;
          this.emit("disconnected");
        }
      });

    doc.on("update", this.onDocUpdate);
    this.awareness.on("update", this.onAwarenessUpdate);
  }

  on(_event: "status", fn: Listener) {
    this.listeners.add(fn);
  }

  off(_event: "status", fn: Listener) {
    this.listeners.delete(fn);
  }

  private emit(status: Status) {
    this.listeners.forEach((fn) => fn({ status }));
  }

  private send(event: string, payload: Record<string, string>) {
    if (!this.wsconnected) return;
    void this.channel.send({ type: "broadcast", event, payload });
  }

  private onDocUpdate = (update: Uint8Array, origin: unknown) => {
    if (origin === ORIGIN) return;
    this.pending.push(update);
    if (!this.flushTimer) this.flushTimer = setTimeout(this.flush, 40);
  };

  private flush = () => {
    this.flushTimer = null;
    if (!this.pending.length) return;
    const merged = Y.mergeUpdates(this.pending);
    this.pending = [];
    this.send("u", { d: toB64(merged) });
  };

  private onAwarenessUpdate = (
    { added, updated, removed }: { added: number[]; updated: number[]; removed: number[] },
    origin: unknown,
  ) => {
    if (origin === ORIGIN) return;
    [...added, ...updated, ...removed].forEach((id) => this.awDirty.add(id));
    if (!this.awTimer) {
      this.awTimer = setTimeout(() => {
        this.awTimer = null;
        const ids = Array.from(this.awDirty);
        this.awDirty.clear();
        this.sendAwareness(ids);
      }, 70);
    }
  };

  private sendAwareness(ids: number[]) {
    if (!ids.length) return;
    this.send("aw", { d: toB64(awarenessProtocol.encodeAwarenessUpdate(this.awareness, ids)) });
  }

  destroy() {
    this.destroyed = true;
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flush();
    }
    if (this.awTimer) clearTimeout(this.awTimer);
    this.doc.off("update", this.onDocUpdate);
    this.awareness.off("update", this.onAwarenessUpdate);
    awarenessProtocol.removeAwarenessStates(this.awareness, [this.awareness.clientID], "destroy");
    this.sendAwareness([this.awareness.clientID]);
    this.awareness.destroy();
    void this.client.removeChannel(this.channel);
    this.listeners.clear();
  }
}
