---
name: release
description: Ship a change to this app safely — local checks, push, watch GitHub Actions CI, confirm the Vercel deploy with the smoke test, and roll back if production breaks. Use for any "deploy", "ship", "release", "push live", "is it live?" or "CI failed" request.
---

# Release (CI/CD) for this app

Pipeline: **local checks → push to `main` → GitHub Actions CI → Vercel auto-deploy → post-deploy smoke test**.

| Stage | Where | What runs |
|---|---|---|
| CI | `.github/workflows/ci.yml` (push + PR) | `npm ci` → `next typegen` → `tsc` → `eslint` → `vitest` → `next build` → Playwright (Chromium) |
| CD | Vercel Git integration | Every push to `main` deploys to production; PRs get preview URLs |
| Verify | `.github/workflows/smoke.yml` (on `deployment_status`) | `scripts/smoke.sh`: key pages 200, unknown page 404, `/api/status` JSON; in production also `billing:true` and `ai:true` |

Production URL lives in `.github/production-url`; pages the smoke test opens are in `.github/smoke-paths`.

## 1. Before pushing (always)

```bash
npm ci                      # only if package-lock changed
npx next typegen            # route types for RouteContext<...>; tsc fails without it
npx tsc --noEmit && npx eslint . --quiet && npx vitest run
npx next build
npx playwright test --reporter=line   # browser tests; needs a build
```

All must pass. Never push with a failing check "to see if CI passes". If Playwright can't find Chromium locally, run `npx playwright install chromium`.

## 2. Commit and push

- Small, focused commits with a message that says what users get ("Ask Moneytwin chat", not "update files").
- Push to `main` only when the owner asked to ship; otherwise push a branch and open a PR (`gh pr create`) so Vercel builds a preview.
- Never commit `.env*` (except `.env.example`), keys, or `node_modules`.

## 3. Watch CI

```bash
gh run list --limit 3
gh run watch            # follow the latest run
gh run view --log-failed  # on failure: read the failing step, fix locally, push again
```

Playwright failures upload `playwright-report` and `test-results` as artifacts: `gh run download <id> -n playwright-report`.

## 4. Confirm the deploy

- Vercel deploys `main` automatically (~1–2 min). The smoke workflow runs when Vercel reports success: `gh run list --workflow smoke.yml --limit 1`.
- Manual check: `gh api -X POST repos/BhargavKJani/<repo>/actions/workflows/smoke.yml/dispatches -f ref=main` (no URL = strict production check; it also runs daily at 07:47 IST) or `bash scripts/smoke.sh <url> production`.
- In a browser, open the site and `/api/status`. Demo-only (no `APP_MODE=live`): must show `"demoOnly":true,"billing":false,"ai":false`. Live: must show `"billing":true,"ai":true`. If either is `false`, an env var is missing in Vercel → Settings → Environment Variables (then Redeploy).

## 5. If production breaks

1. **Fastest:** Vercel dashboard → Deployments → last good deployment → **Promote to Production** (instant rollback, no rebuild).
2. Then fix forward: `git revert <bad-sha> && git push`, or a proper fix with a test that reproduces the bug.
3. Payments broken? Check Razorpay → Webhooks deliveries and Supabase → Logs before touching code. Users who paid get their plan via the webhook even if the page failed.

## Rules

- Keep `main` green: a red CI on `main` is fixed before any new feature work.
- Env vars change only in Vercel (never in code). Secret keys (`SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `ANTHROPIC_API_KEY`) are never pasted into chat, code, logs or issues.
- Database changes go in `supabase/schema.sql` and are run by the owner in the Supabase SQL editor; code must keep working until they are applied.
- Recommended once: GitHub → Settings → Branches → protect `main` and require the **CI** checks, so a broken change can't merge.
