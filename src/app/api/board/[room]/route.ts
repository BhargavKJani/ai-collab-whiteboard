import { connection } from "next/server";
import { ROOM_RE, MAX_BYTES, saveSnapshot, snapshotsEnabled, supabaseSnapshotStore } from "@/lib/board/snapshots";

const off = () => Response.json({ error: "Board saving is not set up" }, { status: 503 });

export async function GET(_: Request, ctx: RouteContext<"/api/board/[room]">) {
  await connection();
  if (!snapshotsEnabled()) return off();
  const { room } = await ctx.params;
  if (!ROOM_RE.test(room)) return Response.json({ error: "Bad board id" }, { status: 400 });
  const data = await supabaseSnapshotStore().get(room);
  if (!data) return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  return new Response(data as BodyInit, {
    headers: { "Content-Type": "application/octet-stream", "Cache-Control": "no-store" },
  });
}

export async function PUT(request: Request, ctx: RouteContext<"/api/board/[room]">) {
  await connection();
  if (!snapshotsEnabled()) return off();
  const { room } = await ctx.params;
  const len = Number(request.headers.get("content-length") ?? 0);
  if (len > MAX_BYTES) return Response.json({ error: "Board too large" }, { status: 413 });
  const bytes = new Uint8Array(await request.arrayBuffer());
  const { status, body } = await saveSnapshot(supabaseSnapshotStore(), room, bytes);
  return Response.json(body, { status });
}
