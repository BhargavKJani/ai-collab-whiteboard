"use client";

import { Check, Copy, Download, MessageCircle, X } from "lucide-react";
import { useState } from "react";
import { notesToMarkdown, notesToWhatsApp, type BoardNotes } from "@/lib/board/notes";

export function NotesModal({ notes, mode, boardUrl, onClose }: { notes: BoardNotes; mode: string; boardUrl: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const md = notesToMarkdown(notes, boardUrl);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked */
    }
  };
  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([md], { type: "text/markdown" }));
    a.download = `${notes.title.replace(/[^\w-]+/g, "-").slice(0, 50) || "board-notes"}.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(notesToWhatsApp(notes, boardUrl))}`;

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Meeting notes"
      data-testid="notes-modal"
      onClick={onClose}
    >
      <div className="glass-strong flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl animate-pop-in" onClick={(e) => e.stopPropagation()}>
        <div className="flex flex-wrap items-center gap-2 border-b border-white/10 px-4 py-3">
          <span className="text-sm font-semibold text-white">Meeting notes</span>
          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] uppercase tracking-wide text-slate-300">
            {mode === "live" ? "By Claude" : "Quick notes"}
          </span>
          <div className="ml-auto flex items-center gap-1">
            <a href={whatsapp} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-lg bg-emerald-500/20 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/30" data-testid="notes-whatsapp">
              <MessageCircle size={14} /> WhatsApp
            </a>
            <button type="button" onClick={copy} className="flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20" data-testid="notes-copy">
              {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy"}
            </button>
            <button type="button" onClick={download} className="flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20">
              <Download size={14} /> .md
            </button>
            <button type="button" aria-label="Close" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white">
              <X size={18} />
            </button>
          </div>
        </div>
        <div className="flex-1 space-y-5 overflow-auto px-6 py-5 text-sm text-slate-200" data-testid="notes-body">
          <div>
            <h2 className="text-xl font-semibold text-white">{notes.title}</h2>
            {notes.summary && <p className="mt-2 text-slate-300">{notes.summary}</p>}
          </div>
          {notes.decisions.length > 0 && (
            <Section title="Decisions">
              {notes.decisions.map((d, i) => <li key={i}>✅ {d}</li>)}
            </Section>
          )}
          {notes.actions.length > 0 && (
            <Section title="Action items">
              {notes.actions.map((a, i) => (
                <li key={i} className="flex gap-2">
                  <span className="mt-0.5 h-4 w-4 shrink-0 rounded border border-white/30" />
                  <span>
                    {a.task}
                    {a.owner && <span className="ml-1.5 rounded bg-cyan-400/15 px-1.5 text-xs text-cyan-200">{a.owner}</span>}
                    {a.due && <span className="ml-1.5 text-xs text-slate-400">by {a.due}</span>}
                  </span>
                </li>
              ))}
            </Section>
          )}
          {notes.themes.map((t, i) => (
            <Section key={i} title={t.name}>
              {t.points.map((p, j) => <li key={j}>• {p}</li>)}
            </Section>
          ))}
          {notes.questions.length > 0 && (
            <Section title="Open questions">
              {notes.questions.map((q, i) => <li key={i}>❓ {q}</li>)}
            </Section>
          )}
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-fuchsia-300">{title}</h3>
      <ul className="space-y-1.5">{children}</ul>
    </section>
  );
}
