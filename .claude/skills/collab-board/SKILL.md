---
name: collab-board
description: Work on Collab Board (real-time AI whiteboard): canvas tools, live sync, cloud save, AI Tidy, Sketch→UI, Brainstorm, Meeting notes or its ₹ plans. Use for any feature, bug or copy change in this repo.
---

# Collab Board — AI whiteboard

Collab Board is a multiplayer whiteboard (Yjs CRDT) with Claude-powered tools for dev teams and classrooms.

**Live:** https://ai-collab-whiteboard.vercel.app · **AI use name:** "AI action" (Free 3 · ₹9/day: 15 · ₹99/month: 60 · 1 call per action)

> **Demo-only mode (current default).** Payments and Claude are OFF unless the Vercel env var `APP_MODE=live` is set (`demoOnly()` in `src/lib/billing/config.ts`). In demo mode every feature uses its free demo engine, Pro features are unlocked, pricing shows the ₹ plans as "coming soon", and `/api/status` returns `demoOnly: true`. To start selling: set `APP_MODE=live` in Vercel → Redeploy → smoke test must show `billing:true, ai:true`.

## Features → code

| Feature | Code | AI? |
|---|---|---|
| Canvas: pen, shapes, stickies, text, per-user undo | `src/components/board/*`, `src/hooks/useYBoard.ts` | no |
| **Live sync** over Supabase Realtime broadcast (no extra server) | `src/lib/board/realtime.ts` (`SupabaseYProvider`: Yjs updates batched 40 ms, state-vector sync on join, awareness throttled 70 ms) | no |
| **Cloud save** (private Storage bucket `boards`, auto-created) | `src/lib/board/snapshots.ts`, `/api/board/[room]` (GET/PUT, merge on server) | no |
| Offline + cross-device merge | `y-indexeddb` in `useYBoard.ts` | no |
| AI Tidy / Sketch → UI / Brainstorm | `src/lib/ai/handlers.ts`, `/api/ai/*` | 1 action each |
| **Meeting notes** → Markdown / WhatsApp | `src/lib/board/notes.ts`, `/api/ai/notes`, `NotesModal.tsx` | 1 action |

## Rules specific to Collab Board

- Provider choice: `?ws=` or `NEXT_PUBLIC_WS_URL` → self-hosted y-websocket (`server/ws.mjs`, used by e2e); else Supabase Realtime when the public Supabase keys exist; else local only.
- Supabase broadcast limits: keep messages small (batch updates, throttle cursors). Never broadcast on every pointer move without the awareness throttle.
- Snapshots: room ids `^[A-Za-z0-9_-]{1,64}$`, max 4 MB, server validates bytes are a real Yjs update before storing. Each client saves only its own (`LOCAL`-origin) edits, debounced 2.5 s, plus `keepalive` on page hide.
- Board links are the access control (anyone with the link can edit) — say so in the UI; never put private data in room ids.

## Stack and conventions (all of Bhargav's apps)

- **Next.js 16 App Router** — this is NOT the Next.js in your training data. Read `AGENTS.md` and the guide in `node_modules/next/dist/docs/` before using a Next API. Route params are async (`RouteContext<"/api/x/[id]">`, `await ctx.params`); run `npx next typegen` before `tsc`.
- Fonts are self-hosted in `src/app/fonts/` via `next/font/local` (builds must not fetch Google Fonts).
- **Claude:** model `claude-haiku-5-5` (keeps each AI use under ₹1). Clients send `anthropic-workspace-id` when `ANTHROPIC_WORKSPACE_ID` is set. Every AI feature has a deterministic **demo engine** used without a key, without sign-in, when uses run out, or when Claude errors — the app must never break because AI is off.
- **Payments (shared billing kit, `src/lib/billing/*`):** Google sign-in via Supabase (PKCE) → `POST /api/billing/start` opens one *AI use* (a session with `MAX_CALLS_PER_USE` Claude calls) → AI routes call `aiGate(request, body)`, which is true only for a signed-in user whose session has calls left. Plans: Free (3 uses) / Day pass ₹9 / Monthly; Razorpay Orders + Checkout, signature-verified, webhook as backup; no auto-renew. Supabase tables `entitlements`, `payments`, `ai_sessions` with RPCs in `supabase/schema.sql` (RLS on, service-role only). Don't edit the kit in one app only — it is shared (`/home/claude/kit` or copy across all apps).
- **New AI feature checklist:** pure logic + demo engine in `src/lib/…` (unit-tested) → route in `src/app/api/…` that validates input, calls `aiGate`, falls back to the demo engine, and returns `mode` (and `sessionOk` for chat-style features) → UI uses `startAiUse`/`postAi` (or the app's session helper) and shows "Claude" vs "Quick/demo" → add a Playwright test in demo mode → update landing features, `PLAN_FEATURES` in `src/lib/billing/config.ts` and the FAQ.
- **India-first:** ₹ with `en-IN` grouping (₹1,25,000), UPI first, WhatsApp share links (`https://wa.me/?text=…`), Hindi where it helps.
- **Privacy:** send Claude aggregates or the minimum needed, never raw statements, camera video, IDs, UPI handles or account numbers. Say so in the UI.
- **Health/finance safety:** no medical, investment, tax or legal advice; gentle calorie deficits only; no comments on bodies or looks.

## Commands

```bash
npm run dev                 # local dev
npx next typegen && npx tsc --noEmit && npx eslint . --quiet && npx vitest run
npx next build && npx playwright test --reporter=line
```

Shipping, CI and rollback: use the **release** skill.
