import { describe, expect, it } from "vitest";
import * as Y from "yjs";
import { saveSnapshot, type SnapshotStore } from "@/lib/board/snapshots";

function memStore(): SnapshotStore & { data: Map<string, Uint8Array> } {
  const data = new Map<string, Uint8Array>();
  return { data, get: async (r) => data.get(r) ?? null, put: async (r, b) => void data.set(r, b) };
}

function docWith(key: string) {
  const d = new Y.Doc();
  d.getMap("elements").set(key, { id: key });
  return Y.encodeStateAsUpdate(d);
}

describe("board snapshots", () => {
  it("merges saves from two people instead of overwriting", async () => {
    const s = memStore();
    expect((await saveSnapshot(s, "team-1", docWith("a"))).status).toBe(200);
    expect((await saveSnapshot(s, "team-1", docWith("b"))).status).toBe(200);
    const d = new Y.Doc();
    Y.applyUpdate(d, s.data.get("team-1")!);
    expect(Array.from(d.getMap("elements").keys()).sort()).toEqual(["a", "b"]);
  });

  it("rejects bad ids and junk data", async () => {
    const s = memStore();
    expect((await saveSnapshot(s, "../etc", docWith("a"))).status).toBe(400);
    expect((await saveSnapshot(s, "ok", new Uint8Array([9, 9, 9, 9, 9]))).status).toBe(400);
    expect(s.data.size).toBe(0);
  });
});
