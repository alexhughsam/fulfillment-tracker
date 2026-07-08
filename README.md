# Fulfillment Tracker

A private, single-user, mobile-first PWA for tracking daily fulfillment
(-2…+2), voice + text journaling, custom trackers, a GitHub-style year
heatmap, trends, and a complete agent-ready export (real audio + text).

- **Deploy it** → [DEPLOY.md](DEPLOY.md) (~5 minutes on Vercel)
- **Work on it** → [HANDOFF.md](HANDOFF.md) (architecture, sharp edges, runbook)
- **Why it's shaped this way** → [PLAN.md](PLAN.md) · original brief in [PROMPT.md](PROMPT.md)

## Quick start (development)

```bash
pnpm install && pnpm approve-builds   # select all
scripts/dev-db.sh start               # local Postgres 16 on :5433
export DATABASE_URL=postgres://ft@127.0.0.1:5433/ft
pnpm db:migrate
SESSION_SECRET=dev APP_PASSWORD=dev pnpm dev
```

## Verification suite

Drives the real production build like a phone user (recording, offline,
kill-mid-action, export-and-unzip):

```bash
pnpm build && pnpm test
```

Stack: SvelteKit (Svelte 5) · Drizzle + Postgres (Neon) · Vercel Blob ·
OpenAI Whisper · offline-first IndexedDB sync.
