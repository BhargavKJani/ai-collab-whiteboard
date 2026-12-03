import type { BoardElement } from "./types";

/** Meeting notes generated from a board: summary, decisions, action items and open questions. */
export interface BoardNotes {
  title: string;
  summary: string;
  themes: { name: string; points: string[] }[];
  decisions: string[];
  actions: { task: string; owner: string; due: string }[];
  questions: string[];
}

export interface BoardItem {
  kind: string;
  text: string;
  x: number;
  y: number;
  author?: string;
}

/** Text-bearing elements, top-to-bottom then left-to-right (how people read a board). */
export function boardItems(elements: BoardElement[], max = 300): BoardItem[] {
  return elements
    .filter((e) => typeof e.text === "string" && e.text.trim())
    .map((e) => ({
      kind: e.type,
      text: e.text!.trim().slice(0, 300),
      x: Math.round(e.x),
      y: Math.round(e.y),
      author: (e as { author?: string }).author,
    }))
    .sort((a, b) => Math.round(a.y / 120) - Math.round(b.y / 120) || a.x - b.x)
    .slice(0, max);
}

const ACTION_RE =
  /^(?:\[ ?\]|todo:?|action:?|ai:?|@\w+)|\b(?:ship|build|write|call|email|send|fix|add|create|schedule|book|launch|hire|interview|test|review|draft|plan|set ?up|update|prepare|share|follow up|decide)\b/i;
const QUESTION_RE = /\?\s*$|^(?:q:|question:)|\b(?:how|what|why|who|when|should we)\b/i;
const DECISION_RE = /^(?:decided?:?|decision:?|✅|agreed:?)|\b(?:we will|let'?s go with|final:)\b/i;

const clean = (s: string) => s.replace(/^(?:\[ ?\]|todo:?|action:?|decided?:?|decision:?|q:|question:|agreed:?|✅)\s*/i, "").trim();
const owner = (s: string) => s.match(/@([A-Za-z][\w.-]*)/)?.[1] ?? "";

/** Deterministic notes for demo mode: groups by column (headers) and spots actions/questions by wording. */
export function mockNotes(items: BoardItem[]): BoardNotes {
  const headers = items.filter((i) => i.kind === "text" || i.kind === "rect");
  const notes = items.filter((i) => !headers.includes(i));
  const themes = headers
    .map((h) => ({
      name: h.text.split("\n")[0].slice(0, 60),
      points: notes.filter((n) => Math.abs(n.x - h.x) < 160 && n.y > h.y).map((n) => n.text),
    }))
    .filter((t) => t.points.length);
  const grouped = new Set(themes.flatMap((t) => t.points));
  const rest = notes.filter((n) => !grouped.has(n.text)).map((n) => n.text);
  if (rest.length) themes.push({ name: themes.length ? "Other notes" : "Key points", points: rest });

  const all = items.map((i) => i.text);
  const actions = all
    .filter((t) => ACTION_RE.test(t) && !QUESTION_RE.test(t))
    .slice(0, 12)
    .map((t) => ({ task: clean(t).replace(/@[\w.-]+/g, "").trim(), owner: owner(t), due: "" }));
  const questions = all.filter((t) => QUESTION_RE.test(t)).map(clean).slice(0, 8);
  const decisions = all.filter((t) => DECISION_RE.test(t)).map(clean).slice(0, 8);
  const title = themes.length > 1 ? `${themes.slice(0, 3).map((t) => t.name).join(", ")}` : "Board notes";
  return {
    title,
    summary: `${items.length} notes across ${Math.max(1, themes.length)} theme${themes.length === 1 ? "" : "s"}, with ${actions.length} action item${actions.length === 1 ? "" : "s"} and ${questions.length} open question${questions.length === 1 ? "" : "s"}.`,
    themes,
    decisions,
    actions,
    questions,
  };
}

const str = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const strs = (v: unknown, max: number, n = 300) =>
  Array.isArray(v) ? v.map((x) => str(x, n)).filter(Boolean).slice(0, max) : [];

/** Trust nothing from the model: clamp sizes and shapes. */
export function sanitizeNotes(raw: unknown): BoardNotes {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    title: str(r.title, 120) || "Board notes",
    summary: str(r.summary, 1200),
    themes: (Array.isArray(r.themes) ? r.themes : [])
      .slice(0, 10)
      .map((t) => ({ name: str((t as { name?: unknown }).name, 80), points: strs((t as { points?: unknown }).points, 15) }))
      .filter((t) => t.name && t.points.length),
    decisions: strs(r.decisions, 12),
    actions: (Array.isArray(r.actions) ? r.actions : [])
      .slice(0, 20)
      .map((a) => {
        const o = a as Record<string, unknown>;
        return { task: str(o.task, 300), owner: str(o.owner, 60), due: str(o.due, 40) };
      })
      .filter((a) => a.task),
    questions: strs(r.questions, 12),
  };
}

export function notesToMarkdown(n: BoardNotes, boardUrl?: string): string {
  const out: string[] = [`# ${n.title}`, ""];
  if (n.summary) out.push(n.summary, "");
  if (n.decisions.length) out.push("## Decisions", ...n.decisions.map((d) => `- ${d}`), "");
  if (n.actions.length)
    out.push(
      "## Action items",
      ...n.actions.map((a) => `- [ ] ${a.task}${a.owner ? ` — **${a.owner}**` : ""}${a.due ? ` (by ${a.due})` : ""}`),
      "",
    );
  for (const t of n.themes) out.push(`## ${t.name}`, ...t.points.map((p) => `- ${p}`), "");
  if (n.questions.length) out.push("## Open questions", ...n.questions.map((q) => `- ${q}`), "");
  if (boardUrl) out.push(`_Board: ${boardUrl}_`);
  return out.join("\n").trim() + "\n";
}

/** WhatsApp-friendly plain text (WhatsApp uses *bold*, not Markdown headings). */
export function notesToWhatsApp(n: BoardNotes, boardUrl?: string): string {
  const out: string[] = [`*${n.title}*`];
  if (n.summary) out.push(n.summary);
  if (n.decisions.length) out.push("", "*Decisions*", ...n.decisions.map((d) => `• ${d}`));
  if (n.actions.length)
    out.push("", "*Action items*", ...n.actions.map((a) => `☐ ${a.task}${a.owner ? ` – ${a.owner}` : ""}${a.due ? ` (by ${a.due})` : ""}`));
  if (n.questions.length) out.push("", "*Open questions*", ...n.questions.map((q) => `• ${q}`));
  if (boardUrl) out.push("", boardUrl);
  return out.join("\n").slice(0, 3500);
}
