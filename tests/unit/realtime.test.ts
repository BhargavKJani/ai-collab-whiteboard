import { describe, expect, it } from "vitest";
import * as Y from "yjs";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SupabaseYProvider, fromB64, toB64 } from "@/lib/board/realtime";

type Handler = (msg: { payload: Record<string, string> }) => void;

/** A tiny in-memory stand-in for Supabase Realtime broadcast (self: false). */
function fakeRealtime() {
  const members: { handlers: Map<string, Handler>; online: boolean }[] = [];
  const client = {
    channel() {
      const me = { handlers: new Map<string, Handler>(), online: false };
      members.push(me);
      const ch = {
        on(_t: string, f: { event: string }, h: Handler) {
          me.handlers.set(f.event, h);
          return ch;
        },
        subscribe(cb: (s: string) => void) {
          me.online = true;
          queueMicrotask(() => cb("SUBSCRIBED"));
          return ch;
        },
        async send({ event, payload }: { event: string; payload: Record<string, string> }) {
          for (const m of members) if (m !== me && m.online) m.handlers.get(event)?.({ payload });
          return "ok";
        },
      };
      return ch;
    },
    async removeChannel() {},
  };
  return client as unknown as SupabaseClient;
}

const tick = (ms = 80) => new Promise((r) => setTimeout(r, ms));

describe("Supabase Realtime Yjs provider", () => {
  it("round-trips base64", () => {
    const u = new Uint8Array([0, 1, 2, 250, 255]);
    expect(Array.from(fromB64(toB64(u)))).toEqual(Array.from(u));
  });

  it("syncs edits both ways and catches up a late joiner", async () => {
    const rt = fakeRealtime();
    const a = new Y.Doc();
    const pa = new SupabaseYProvider(rt, "room1", a);
    await tick();
    a.getMap("elements").set("x", { id: "x", z: 1 });

    const b = new Y.Doc();
    const pb = new SupabaseYProvider(rt, "room1", b);
    await tick(150);
    expect(b.getMap("elements").get("x")).toEqual({ id: "x", z: 1 }); // late joiner caught up

    b.getMap("elements").set("y", { id: "y", z: 2 });
    await tick(150);
    expect(a.getMap("elements").get("y")).toEqual({ id: "y", z: 2 });

    pa.destroy();
    pb.destroy();
  });

  it("shares presence (cursor) between peers", async () => {
    const rt = fakeRealtime();
    const a = new Y.Doc();
    const b = new Y.Doc();
    const pa = new SupabaseYProvider(rt, "r", a);
    const pb = new SupabaseYProvider(rt, "r", b);
    await tick();
    pa.awareness.setLocalStateField("user", { name: "Asha" });
    pa.awareness.setLocalStateField("cursor", { x: 5, y: 9 });
    await tick(150);
    const seen = pb.awareness.getStates().get(pa.awareness.clientID);
    expect(seen?.user).toEqual({ name: "Asha" });
    expect(seen?.cursor).toEqual({ x: 5, y: 9 });
    pa.destroy();
    await tick(150);
    expect(pb.awareness.getStates().has(a.clientID)).toBe(false);
    pb.destroy();
  });
});
