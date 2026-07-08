# HANDOFF — Fulfillment Tracker

You are taking this over. This document is everything I know: what's decided, what's
built and verified, what remains (with exact specs), and every sharp edge I hit. Read
PROMPT.md first — it is the contract. Read PLAN.md second — it is the signed-off
shape. This file is the engineering truth.

## 1. Mission and the bar

The owner wants a private, single-user, mobile-first PWA he opens daily on iPhone
Safari (installed to home screen) to: set a fulfillment score (-2..+2, permanent
fixture), record voice memos + write journal text, track custom metrics he fully
manages, see a GitHub-style year heatmap, export everything (real audio + text) as an
agent-ready archive, and view trends.

**The bar (PROMPT.md, "done" section) is graded adversarially.** You do not declare
done; a FRESH-context sub-agent tries to prove failure against the real running app:

1. Cold start → memo recorded + fulfillment set in under ~10s, one-handed, no typing.
2. A month's export alone lets a stranger/LLM reconstruct the month; every audio plays.
3. Year heatmap legible at a glance (good vs bad stretches).
4. Add/use/reorder/remove a custom tracker without disturbing fulfillment history.
5. Nothing loses data: kill connection mid-recording, background mid-note — all survives.

House rules: simple beats clever; mobile-first; data sacred (autosave, offline-safe);
export complete + agent-ready; fulfillment permanent; ships to a real hosted stack;
builder never grades own work.

## 2. Decisions already made with the owner — do not re-litigate

Asked in one pass, answered 2026-07-06 (see session / PLAN.md "Decisions"):

- **Hosting: Vercel** (owner: "better long-term, I can prob just do Vercel"). Vercel
  Hobby + **Neon Postgres** + **Vercel Blob**, all one-click from the Vercel
  dashboard. We build deploy-ready and verify against a local production build; the
  owner runs the ~5-minute deploy. **No cloud credentials exist in this environment**
  — the PROMPT.md placeholders were never filled. Don't waste time hunting for keys;
  the AWS_/CLOUDSDK_ env vars here are agent-proxy placeholders, not real.
- **Transcription: OpenAI Whisper API** (`whisper-1`, ~$0.006/min). Owner's key goes
  in as a Vercel env var. App must degrade gracefully without it (audio kept,
  transcript marked `disabled`, retryable later).
- **Budget: ~$5/month** (expected ~$0 + transcription pennies).
- **Progress: commits + chat session.** Do NOT try to post to simplemarkdowneditor.com
  (no doc URL/account — asked, owner said commits are fine).
- Design decisions that are mine but settled (owner delegated the "how"): SvelteKit +
  TypeScript + Drizzle; red↔blue diverging fulfillment palette (validated, see §7.9);
  bottom tab nav (Today / Year / Trends / Settings); one journal text per day +
  unlimited memos per day.

## 3. Architecture

One SvelteKit app (runes mode, Svelte 5), one Postgres, one blob store.

```
iPhone PWA (installed, standalone)
  │  every capture writes IndexedDB FIRST, then syncs
  ├─ ops queue ──────────► POST /api/ops        (LWW, idempotent, batched)
  ├─ memo queue ─────────► Vercel Blob (direct client upload, prod)
  │                         └► POST /api/memos  (register + inline Whisper)
  │                        or POST /api/upload-local (dev/verification driver)
  └─ reads: local daycache instantly, then GET /api/day/[date] refresh
Server (SvelteKit endpoints, Node 22)
  ├─ Neon Postgres via Drizzle (days, trackers, tracker_values, memos)
  └─ storage driver: 'blob' iff BLOB_READ_WRITE_TOKEN set, else 'local' (DATA_DIR)
```

### 3.1 Offline-first protocol (this is the heart — don't break it)

- **Ops** (`src/lib/client/sync.svelte.ts`): every fulfillment tap / tracker tap /
  note edit becomes an op `{id, type, day, payload, updatedAt(client ISO)}` stored in
  IndexedDB keyed by TARGET (`fulfillment:2026-07-06`, `tv:day:trackerId`,
  `note:day`), so bursts coalesce and the queue is bounded. Flush triggers: enqueue,
  `online` event, visibilitychange→visible, 20s interval; exponential backoff to 60s
  on failure. 401 → redirect to /login.
- **Server LWW** (`src/routes/api/ops/+server.ts`): upsert guarded by
  `stored.updatedAt <= op.updatedAt` (per-field timestamps on `days`:
  `fulfillment_updated_at`, `note_updated_at`). Replays and reordering are safe.
  VERIFIED: older op does not clobber newer value.
- **Recording** (`src/lib/client/recorder.svelte.ts`): MediaRecorder with
  `start(3000)` — every ~3s chunk goes straight to IndexedDB `recChunks`. Stop →
  assemble Blob (concatenation of MediaRecorder chunks in seq order = valid file) →
  `memoQueue` → uploader. `recoverOrphanedRecordings()` runs at app start (called in
  `+layout.svelte`): any leftover recChunks from a crash become a memo — partial
  beats lost. Discard path exists.
- **Memo upload** (`flushMemos` in sync.svelte.ts): driver 'blob' →
  `@vercel/blob/client upload()` with `handleUploadUrl:'/api/blob-upload'` (browser →
  Blob direct; dodges Vercel's 4.5MB serverless body limit); driver 'local' → POST
  whole blob to `/api/upload-local`. Then POST `/api/memos` (idempotent by client
  UUID; 409/conflict-safe). Driver is written to `localStorage['ft:storage']` by the
  layout from server data.
- **Day reads**: `getCachedDay()` renders instantly; `refreshDay()` fetches server
  truth, RE-APPLIES pending local ops on top, merges still-local memos, caches.
  Un-uploaded memos play from their IndexedDB blob via object URLs (MemoList).

### 3.2 Transcription

`src/lib/server/transcribe.ts`. Attempted inline in POST /api/memos (client isn't
waiting — the sync queue made that request). States: `pending` → `done` | `failed` |
`disabled` (no OPENAI_API_KEY). Retry endpoint POST `/api/memos/[id]/transcribe`;
`refreshDay()` auto-kicks it once per session for pending/failed memos. 25MB Whisper
cap → oversize marked failed. Blob driver fetches audio by URL; local driver reads
disk.

### 3.3 Auth

Single password. `APP_PASSWORD_HASH` (scrypt, make with `node scripts/hash-password.mjs`)
or `APP_PASSWORD` (plain) — both timing-safe compared. Session = stateless HMAC
cookie (`ft_session`, httpOnly, secure, 400-day, sliding renewal on page GETs),
signed with `SESSION_SECRET`. `hooks.server.ts` gates EVERYTHING except `/login`,
`/api/login`, `/api/health`, `/manifest.webmanifest`; APIs get 401 JSON, pages get
303→/login. `INSECURE_COOKIES=1` lets Playwright use plain http.

### 3.4 Storage privacy trade-off (documented, accepted)

Vercel Blob only does public-but-unguessable URLs (long random suffix; effectively
capability URLs). DB + app are fully behind auth; audio URLs are the one soft spot.
Owner-facing docs should say: don't paste memo URLs anywhere. If this ever bothers
the owner, the fix is proxying audio through an authed endpoint with Range support —
deliberately not built (response-size limits + complexity vs a personal app's threat
model).

## 4. Repo map

```
PROMPT.md                    the contract (owner's build prompt)
PLAN.md                      signed-off plan + decisions
HANDOFF.md                   this file
.env.example                 every env var, commented
drizzle.config.ts            drizzle-kit config (needs DATABASE_URL)
drizzle/0000_*.sql           initial migration (days, trackers, tracker_values, memos)
vite.config.ts               ⚠ SvelteKit options live HERE (adapter switch, runes) — see §7.2
scripts/dev-db.sh            local Postgres 16 on :5433 (start|stop|status), root-safe
scripts/hash-password.mjs    prints APP_PASSWORD_HASH value
scripts/make-icons.mjs       regenerates static/icons/*.png from inline SVG (sharp)
src/app.html                 PWA meta (viewport-fit, apple-*, manifest, icons)
src/app.css                  design tokens light+dark incl. validated fulfillment ramp
src/hooks.server.ts          auth gate + sliding cookie renewal
src/lib/server/auth.ts       scrypt verify, HMAC session tokens, cookie helpers
src/lib/server/db/schema.ts  Drizzle schema — the data model, read it
src/lib/server/db/index.ts   ⚠ lazy Proxy singleton — see §7.1
src/lib/server/storage.ts    blob|local driver selection + local fs io
src/lib/server/transcribe.ts Whisper w/ status machine
src/lib/types.ts             shared types, localDay(), fulfillmentLabel()
src/lib/client/idb.ts        promise IndexedDB wrapper; stores: daycache, ops,
                             memoQueue, recChunks, kv
src/lib/client/sync.svelte.ts    op queue, memo uploader, flush loop, refreshDay
src/lib/client/recorder.svelte.ts chunk-to-IDB recorder + orphan recovery
src/lib/components/          FulfillmentPicker, TrackerRows, RecordButton, MemoList,
                             DayEditor (composes the capture surface)
src/routes/+layout.svelte    tab bar, sync pill, SW registration, startup hooks
src/routes/+layout.server.ts passes {authed, storage} to client
src/routes/+page.svelte      Today (re-derives local day on foreground)
src/routes/day/[date]/       past-day view (same DayEditor)
src/routes/login/            login page (fetches /api/login)
src/routes/api/...           see §3; all thin, validated, idempotent
static/manifest.webmanifest  PWA manifest
static/icons/                180/192/512 PNGs (generated)
```

DB objects: `days(day PK, fulfillment, fulfillment_updated_at, note, note_updated_at)`,
`trackers(id, name, type yesno|scale|number, position, archived_at, created_at)`,
`tracker_values(day+tracker_id PK, value real, updated_at)`,
`memos(id, day, storage_key, url, mime, size_bytes, duration_seconds, transcript,
transcript_status, recorded_at, created_at)`. Archive ≠ delete: archiving a tracker
only sets `archived_at`; values rows are never touched (bar item 4 depends on this).

## 5. Current state — what is DONE and how I know

Commit history tells the story; as of this handoff:

- `pnpm build` green (adapter-node locally, adapter-vercel under `VERCEL=1`);
  `pnpm check` green (0 errors, 1 benign warning, see §7.6).
- Smoke-tested against the real production build (`node build`) + local Postgres:
  login sets cookie; unauthed API → 401; `/api/ops` applies batch; **LWW verified**
  (older-timestamp op refused); `/api/day/x` returns merged day. Migrations apply.
- Whole client capture layer (IndexedDB, queues, recorder, DayEditor UI) is written
  and typechecks, but has NOT yet been driven in a browser. Treat it as untested
  until the Playwright suite (§6.6) passes.
- Icons generated; manifest + apple meta in place; layout/tab-bar/login/Today/day
  pages built.

UPDATE (post-handoff, same session): everything in §6 is now BUILT — service
worker, heatmap, trends, settings, export, the 13-test Playwright suite (all
green against the production build), seed + grader tooling, DEPLOY.md and
vercel.json. The fresh-context grader loop ran: export-reconstruction PASS,
adversarial grader found no bar-breaker (its S3/M1/M3–M7 findings are fixed;
see the two accepted trade-offs added to §7). Remaining honest caveats:
1. **Prod audio privacy (grader S1)**: Vercel Blob audio is public-but-
   unguessable (capability URLs); disclosed in DEPLOY.md — an owner decision,
   the alternative is an authed streaming proxy.
2. **Two-simultaneous-editors note (grader S2)**: the day note is whole-value
   LWW; editing the same day's note on two devices at once silently keeps
   only the later write. Accepted for a single-user app (simple beats
   clever); a merge/CRDT is the fix if it ever bites.

## 6. Remaining work — ordered, specified, with acceptance criteria

### 6.1 Service worker (`src/service-worker.ts`)

SvelteKit's built-in SW convention (`import { build, files, version } from
'$service-worker'`). Registration is already wired (manual, prod-only) in
+layout.svelte. Spec:

- Install: precache `build` + `files` (skip `data/**` if any) under cache `ft-${version}`.
- Activate: delete old caches.
- Fetch: cache-first for precached assets. For same-origin **page navigations**:
  network-first, falling back to a cached shell so the installed app opens offline
  (cache `/` on install; DayEditor renders from IndexedDB when fetches fail).
- **NEVER intercept/cache** `/api/**` or blob-store URLs (audio). Let them hit
  network and fail naturally — the sync layer owns retries.
- Acceptance: build, run `node build`, load once, go offline (devtools), reload →
  app shell renders, Today shows cached data, sync pill says offline; nothing 500s.

### 6.2 Calendar heatmap (`src/routes/calendar/+page.svelte`)

Data: `GET /api/heatmap?from&to` (only non-null fulfillment days come back).

- GitHub layout rotated for phone if needed, but default: 53 week-columns × 7 rows
  (Mon-start), horizontally scrollable with **current week scrolled into view on
  load**, month labels above column of each month's first week, Mon/Wed/Fri row
  labels. Cell ~12px, gap 2px (the gap is the CVD relief), radius 3.
- Colors: css vars `--f-neg2..--f-pos2` (set fulfillment value), `--f-empty` for
  no-entry days (must stay visually distinct from `--f-zero` — validated), future
  days transparent.
- Year switcher (‹ 2026 ›). Legend row: `Awful … Great` five swatches + separate
  "No entry" swatch. Tap cell → `/day/YYYY-MM-DD`.
- A short stats line is welcome (e.g. "182 days logged · avg +0.8") but optional.
- Acceptance: with a seeded year (§6.7 seed script), a screenshot passes the glance
  test (fresh agent identifies good/bad stretches); tap-through works; renders in
  light AND dark.

### 6.3 Trends (`src/routes/trends/+page.svelte`)

Data: reuse `GET /api/export?from&to` (it already returns days+values+trackers+memos).

- Range picker: Week / Month / Quarter / Year (7/30/90/365 days ending today) as a
  segmented control.
- Fulfillment: single-series line (accent blue, 2px, dots ≥8px on sparse data) over
  the range + summary tiles (avg, best day, worst day, days logged). One y-axis
  −2..+2, gridlines hairline. No dual axes ever.
- Per-tracker (active only): yesno → % yes + count; scale/number → avg (one decimal)
  + count. Simple stat rows, not charts, unless trivial.
- "In your words": chronological list of `note`s and memo `transcript`s for the
  range with day links — the owner reading his own month is the primary insight.
- Acceptance: renders correctly for seeded data at all four ranges; empty state sane.

### 6.4 Settings (`src/routes/settings/+page.svelte`)

- Trackers: list active (name, type badge); add form (name + type select — types are
  yesno/scale/number, LOCKED after creation); rename inline; reorder with ↑/↓
  buttons (calls `/api/trackers/reorder` with full id order — simpler and more
  reliable one-handed than drag); archive with confirm (copy: "History is kept.");
  collapsed "Archived" section with restore buttons.
- Fulfillment does NOT appear here — it is not a tracker (bar item 4 + house rule).
- Export link/card → /export. Logout button → POST /api/logout then location=/login.
- Acceptance: bar item 4 scenario driven end-to-end by test (§6.6): add "gym"
  yes/no, set values 3 days, reorder, archive — fulfillment history byte-identical
  before/after (diff /api/export output).

### 6.5 Export (`src/routes/export/+page.svelte` + `src/lib/client/exporter.ts`)

Client-side ZIP via `fflate` (already a dependency) — no serverless limits.

- UI: from/to date inputs (default: last 30 days), presets (This month / Last month /
  Last 90 days / This year), progress ("fetching 12/31 audio files…"), then a
  download of `fulfillment-export_FROM_TO.zip` via object URL + `<a download>`.
  iOS note under button: "Safari saves to Files → Downloads."
- ZIP layout:
  ```
  README.md                 ← for the LLM: what this is, schema, how to read it
  data.json                 ← verbatim /api/export payload
  2026-07-06/day.md         ← one per day WITH any content
  2026-07-06/memo-1420.m4a  ← real audio, HH MM of recordedAt; -2 suffix if collision
  ```
- `day.md` template (keep exactly this shape — it's what the reconstruction test
  grades):
  ```md
  # 2026-07-06 (Monday)

  Fulfillment: +2 (Great)   [set 2026-07-06T20:14:03Z]

  ## Trackers
  - Exercised: yes
  - Sleep quality: 4/5

  ## Journal
  <note text verbatim>

  ## Voice memos
  ### memo-1420.m4a — 14:20, 1:47
  Transcript: <text, or "(no transcript: disabled|failed|pending)">
  ```
- README.md in zip: purpose, date range, file conventions, tracker list with types
  (incl. archived, marked), fulfillment scale meaning (-2 Awful … +2 Great), pointer
  to data.json for machine parsing.
- Audio fetch: memo.url per memo (same-origin in local driver; blob URLs in prod are
  CORS-fetchable). Collect failures and SHOW them ("2 files failed — retry") rather
  than silently shipping an incomplete archive.
- Acceptance: bar item 2 — unzip a seeded month; every audio decodes (ffmpeg -v
  error), day.md complete; feed the folder to a fresh agent with zero context → it
  produces a specific, correct month summary. This test actually runs in §6.7.

### 6.6 Playwright verification suite (`tests/`, `playwright.config.ts`)

Drives the REAL production build: `webServer: { command: 'node build', port: 3199,
env: {...} }` — build first in CI script. Use env from §8 smoke test + `DATA_DIR`
pointing at a temp dir. Chromium with fake mic so recordings contain real audio:
`launchOptions.args: ['--use-fake-device-for-media-capture',
'--use-fake-ui-for-media-capture']` (fake device emits a tone — good enough for
decode checks; Whisper is off in tests). iPhone viewport (`devices['iPhone 14']`
minus isMobile quirks as needed).

Tests (map 1:1 to the bar):
1. **cold-start-capture.spec**: fresh context → login → measure: tap record, wait
   3.5s, stop, tap fulfillment +1 → assert both persisted (reload, memo row + selected
   state) and elapsed wall time < 10s excluding the deliberate 3.5s talk time.
2. **data-loss.spec**:
   a. Record 6s, `context.setOffline(true)` mid-way, stop → memo listed as "Saved on
      phone — uploading…", reload still there, `setOffline(false)` → becomes synced,
      file exists in DATA_DIR with size>0.
   b. Type a note, immediately `page.close()` (no blur/debounce grace), reopen →
      text present after sync flush.
   c. Kill mid-recording: start recording, wait 7s, `page.close()` WITHOUT stopping
      → reopen → recovered memo exists and its audio file (after sync) decodes.
3. **tracker-lifecycle.spec** (bar 4): snapshot `/api/export` fulfillment section →
   add gym → set 3 days (via /day/[date] pages) → reorder → archive → snapshot again
   → fulfillment sections deep-equal; gym values still present in export.
4. **export.spec**: seed via API, run the export page, intercept download, unzip in
   node (fflate), assert README+data.json+day.md count, assert every audio entry
   nonzero and decodable (spawn ffmpeg if present, else accept nonzero+mime).
5. **heatmap-glance.spec**: seed a year with an obvious pattern (bad winter, great
   summer), screenshot calendar light+dark → artifacts for the grader.
6. **auth.spec**: wrong password rejected; unauthed page → /login; unauthed API 401.

Acceptance: all green headless in this container (`pnpm build && pnpm test`).

### 6.7 Seed + grader loop (the PROMPT.md "How to run it" loop)

- `scripts/seed.mjs`: hits the API (or DB direct) to build a realistic month+ :
  varied fulfillment with narrative arc, 2 trackers, notes that tell a story, and
  8-10 real small audio files (generate speech-free tones OR check in tiny fixture
  m4a files; transcripts can be inserted directly into DB to simulate Whisper).
- Loop: (1) run Playwright suite; (2) run export → hand ZIP CONTENTS to a fresh
  sub-agent, no other context: "Here is an exported folder. Reconstruct this
  person's month."; grade specificity against seed; (3) hand heatmap screenshots to
  another fresh agent: "identify the good and bad stretches"; (4) hand the deployed
  (or local prod) app + PROMPT.md's bar to a fresh grader agent instructed to PROVE
  failure. Fix the biggest gap, repeat until the grader can't break it. The builder
  (you) never grades.

### 6.8 Deploy artifacts

- `vercel.json`: `{ "buildCommand": "pnpm db:migrate && pnpm build" }` (migrations
  run with the Neon DATABASE_URL present at build time; Vercel sets `VERCEL=1` so
  the Vercel adapter engages automatically).
- `DEPLOY.md` for the owner, exact steps: (1) vercel.com → New Project → import
  `alexhughsam/fulfillment-tracker`; (2) Storage tab → add **Neon Postgres** and
  **Blob** (both one-click; they inject DATABASE_URL + BLOB_READ_WRITE_TOKEN);
  (3) env vars: `SESSION_SECRET` (openssl rand -hex 32), `APP_PASSWORD_HASH` (from
  scripts/hash-password.mjs), `OPENAI_API_KEY`; (4) Deploy; (5) iPhone: open URL in
  Safari → log in → Share → Add to Home Screen; (6) mic permission prompts once on
  first recording — Allow. Include cost note (~$0 + Whisper pennies) and a "your
  data/export" paragraph.
- Push everything to branch `claude/execute-prompt-v5twns` (already tracking).
  Owner asked for NO PR flow specifics; commits to the branch are the progress feed.

## 7. Sharp edges I already cut myself on (read before touching)

1. **db client must stay lazy** (`src/lib/server/db/index.ts` Proxy): SvelteKit's
   post-build "analyse" step imports every server chunk with no env; a module-scope
   `throw` breaks `vite build`. Don't "simplify" it back.
2. **svelte.config.js does not exist and must not be created**: this scaffold passes
   SvelteKit options through `sveltekit({...})` in `vite.config.ts`; a
   svelte.config.js is silently IGNORED (the build even warns). Adapter selection
   (`process.env.VERCEL`) and `serviceWorker.register:false` live in vite.config.ts.
3. **Drizzle raw `sql` + JS Date**: interpolating a `Date` into a `sql\`\`` template
   sends `Date.toString()` ("Mon Jul 06...") and Postgres rejects it. Always
   `.toISOString()` inside `sql` templates (typed column values are fine). Already
   fixed in /api/ops — keep the pattern.
4. **pnpm blocks postinstall scripts** (esbuild, sharp): fresh clone → `pnpm install`
   then `pnpm approve-builds` (select all) or builds mysteriously fail.
5. **Postgres won't run as root**; this container runs as root. `scripts/dev-db.sh`
   wraps everything in `su postgres`. Cluster on :5433 user `ft` db `ft` trust auth.
6. **svelte-check warning** in DayEditor ("reference captures initial value of
   `day`"): benign — `data = $state(emptyDay(day))` initial value only; day changes
   are handled by `$effect(load)` + `{#key day}` in the pages. ALSO NOTE: onMount
   calls `load(day)` AND the `$effect` runs on mount → possible double fetch. Verify
   in the browser and, if doubled, drop the onMount `load` (keep `loadTrackers`).
   Untested-by-me; first thing to check when you boot the UI.
7. **iOS Safari reality** (can't be tested in this container — Playwright-Chromium
   approximates): MediaRecorder emits `audio/mp4` (AAC); mime preference list in
   recorder.ts handles Chrome (webm) vs Safari (mp4). getUserMedia requires HTTPS
   (Vercel fine) or localhost, and a user gesture. `user-scalable=no` +
   `viewport-fit=cover` + `apple-mobile-web-app-*` metas are already set. Audio
   `<audio controls>` renders natively fine. Home-screen PWA keeps httpOnly cookies;
   400-day sliding session means login ~never reappears.
8. **Vercel limits shape the audio path**: 4.5MB serverless request/response body
   cap is WHY memo upload is browser→Blob direct (`/api/blob-upload` token route) in
   prod and why export ZIP is assembled client-side. Don't route audio bytes through
   serverless functions.
9. **Fulfillment palette is validated** (dataviz skill, CVD checks run): light
   `#c9302f/#efa5a4/#d8d7d0/#86b6ef/#256abf`, dark
   `#e35c5b/#b15250/#454541/#3b6fb0/#5ea0ee`, empty `#f3f2ee`/`#232321`. They're in
   app.css as `--f-*` with paired `--f-*-ink` text colors. Red=bad, blue=good, gray
   =0, near-invisible=no entry. Keep the 2px cell gaps (that's the CVD relief);
   don't swap in red↔green.
10. **Day boundary is the phone's local day**: `localDay()` (types.ts) computed
    client-side, sent as string; server NEVER derives a day from UTC now. Today page
    re-derives on visibilitychange (overnight-open PWA rolls over). Keep it that way
    or day entries shift for the owner's timezone.
11. **Op queue keys**: coalescing by target key is what keeps the queue tiny and
    idempotent. If you add a new op type, give it a stable target key and a
    server-side LWW guard.
12. **`ft:trackers` in localStorage** is the offline tracker list; settings page must
    refresh it after any tracker mutation, or Today shows stale trackers offline.
13. Minor known debts: MemoList never `URL.revokeObjectURL`s (harmless at this
    scale); recorder's 150ms wait for the final IDB chunk write is empirical — if a
    test flakes on very short recordings, await the last put explicitly instead.

## 8. Runbook

```bash
pnpm install && pnpm approve-builds        # select all
scripts/dev-db.sh start                    # postgres on :5433
export DATABASE_URL=postgres://ft@127.0.0.1:5433/ft
pnpm db:migrate
# dev:
SESSION_SECRET=dev APP_PASSWORD=dev pnpm dev
# production-build verification (what the tests use):
pnpm build
DATABASE_URL=$DATABASE_URL SESSION_SECRET=dev APP_PASSWORD=dev \
  INSECURE_COOKIES=1 PORT=3199 node build
# smoke:
curl -s http://127.0.0.1:3199/api/health
curl -s -c /tmp/cj -X POST :3199/api/login -H 'content-type: application/json' \
  -d '{"password":"dev"}'
```

Env vars: see `.env.example` — DATABASE_URL, SESSION_SECRET, APP_PASSWORD[_HASH],
OPENAI_API_KEY (prod), BLOB_READ_WRITE_TOKEN (prod, auto), DATA_DIR (local driver),
INSECURE_COOKIES (tests only). Storage driver = blob iff BLOB_READ_WRITE_TOKEN set.

## 9. Working agreement with the owner

Plan is signed off; run to the bar WITHOUT stopping for questions unless something
is genuinely his to decide (spending beyond ~$5/mo, privacy trade-off changes, scope
changes). Progress = descriptive commits on `claude/execute-prompt-v5twns` + session
updates with screenshots. Finish = the fresh-context grader can't break the bar
(§6.7), then hand him DEPLOY.md.

Good luck. It's a nice little app. Ship it.
