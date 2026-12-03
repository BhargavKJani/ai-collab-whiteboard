import { describe, expect, it } from "vitest";
import { boardItems, mockNotes, notesToMarkdown, notesToWhatsApp, sanitizeNotes } from "@/lib/board/notes";
import { notes } from "@/lib/ai/handlers";
import type { BoardElement } from "@/lib/board/types";

const el = (id: string, type: BoardElement["type"], x: number, y: number, text: string): BoardElement =>
  ({ id, type, x, y, w: 200, h: 120, stroke: "#fff", strokeWidth: 2, z: 1, text }) as BoardElement;

const board = [
  el("h1", "text", 0, 0, "Marketing"),
  el("s1", "sticky", 0, 100, "Launch Instagram page @Riya"),
  el("s2", "sticky", 0, 260, "Should we run Google ads?"),
  el("h2", "text", 400, 0, "Ops"),
  el("s3", "sticky", 400, 100, "Decided: open on 1 Jan"),
];

describe("meeting notes", () => {
  it("groups notes under column headers and spots actions, owners, questions and decisions", () => {
    const n = mockNotes(boardItems(board));
    expect(n.themes.map((t) => t.name)).toEqual(["Marketing", "Ops"]);
    expect(n.actions[0]).toEqual({ task: "Launch Instagram page", owner: "Riya", due: "" });
    expect(n.questions).toContain("Should we run Google ads?");
    expect(n.decisions).toContain("open on 1 Jan");
  });

  it("exports Markdown and WhatsApp text", () => {
    const n = mockNotes(boardItems(board));
    expect(notesToMarkdown(n, "https://x/board/a")).toMatch(/## Action items\n- \[ \] Launch Instagram page — \*\*Riya\*\*/);
    expect(notesToWhatsApp(n)).toMatch(/^\*Marketing, Ops\*/);
  });

  it("sanitises model output", () => {
    const n = sanitizeNotes({ title: 5, themes: [{ name: "A", points: ["x", 3] }, { name: "", points: ["y"] }], actions: [{ task: "" }, { task: "Do it", owner: "Ana" }] });
    expect(n.title).toBe("Board notes");
    expect(n.themes).toEqual([{ name: "A", points: ["x"] }]);
    expect(n.actions).toEqual([{ task: "Do it", owner: "Ana", due: "" }]);
  });

  it("handler returns demo notes without AI and rejects an empty board", async () => {
    expect((await notes({ elements: [] }, false)).status).toBe(400);
    const r = await notes({ elements: board }, false);
    expect(r.status).toBe(200);
    expect(r.json.mode).toBe("demo");
  });
});
