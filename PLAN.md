# Fulfillment Tracker — Build Plan

This is the plan requested by PROMPT.md ("plan first, ask everything in one pass").
Everything below is my call unless marked **OPEN** — those are the questions I need
answered once, then I run to the bar without stopping.

## Architecture (decided)

One small app, one container, one place your data lives. Simple beats clever.

| Piece | Choice | Why |
|---|---|---|
| App | SvelteKit + TypeScript, single deployable | Fast on phones, tiny bundle, SSR + API routes in one codebase |
| Database | SQLite via Drizzle, on a persistent volume | One file, zero ops, trivially exportable; replicated off-box with Litestream |
| Audio storage | S3-compatible object storage (Tigris on Fly.io) | Durable, cheap, survives any container restart |
| Durability | Litestream streams the SQLite file to the same bucket continuously | DB and audio both survive total machine loss |
| Hosting | Fly.io: one shared-cpu VM + 1GB volume + Tigris bucket (~$0–5/mo) | Single `fly deploy`, persistent volume, integrated object storage |
| Auth | One password → argon2 hash → long-lived httpOnly session cookie | It's just you; stays logged in on your home-screen app for months |
| PWA | Web manifest + service worker, installable, app-like on iOS Safari | The "website on my home screen" requirement |

## The data-can-never-vanish design (bar #5)

- Every capture (fulfillment tap, tracker tap, note keystroke-debounced, memo) writes
  to **IndexedDB first**, then syncs to the server with retry + exponential backoff.
  Airplane mode mid-anything = data is on-device and syncs when you're back.
- Voice memos record via MediaRecorder with **chunks flushed to IndexedDB every few
  seconds while recording** — kill the app mid-recording and the partial memo survives
  and uploads later.
- A visible sync indicator (synced / pending) so you always know where your data is.

## Screens

1. **Today (home)** — thumb-zone layout: five big fulfillment buttons (-2..+2), your
   custom trackers as one-tap rows, a giant record button (tap → talk → tap), and a
   text box. Everything autosaves. Cold-start-to-captured in seconds, one-handed.
2. **Calendar** — GitHub-style year heatmap, each day colored by fulfillment on a
   5-step diverging scale (red → gray → green), gray = no entry. Tap a day → that
   day's full record (playable memos, notes, values).
3. **Trends** — week/month/quarter/year: fulfillment line + per-tracker aggregates,
   plus your own words for the period, laid out to be read.
4. **Trackers** — add / rename / reorder (drag) / archive custom trackers. Types:
   yes/no, 1–5 scale, number. Archiving hides, never deletes — history is preserved.
   Fulfillment is not in this list; it can't be touched.
5. **Export** — pick a date range → ZIP: `YYYY-MM-DD/` folder per day containing the
   real audio files, `day.md` (values, notes, transcripts, timestamps), plus
   `data.json` (everything, machine-readable) and a `README.md` telling an LLM exactly
   what it's holding. Hand the folder to Claude Code, done.

## Voice memos

- MediaRecorder → AAC/MP4 (what iOS Safari produces) → chunked local save → upload to
  object storage via the server.
- Server-side transcription after upload (**OPEN: which engine** — see questions), text
  stored alongside the audio; both always in exports.

## Verification loop (the bar)

The builder never grades its own work. After the build:

- A **fresh-context grader sub-agent** gets PROMPT.md + the running app and tries to
  prove it fails each bar item.
- Instrumented Playwright runs against the real deployed app (or a production build if
  I don't get deploy credentials): cold-start-to-memo-recorded timing, mid-recording
  kill + recovery, offline capture + resync, add/use/reorder/remove a tracker and diff
  fulfillment history before/after.
- Export test: seed a realistic month, export it, hand the ZIP to another fresh agent
  with zero context and require a coherent, specific month summary; verify every audio
  file plays (decode check).
- Glance test: screenshot the year heatmap, fresh agent must identify the good and bad
  stretches.
- Loop: grader finds biggest gap → fix → grade again, until the grader can't break it.

## Milestones

1. Scaffold + auth + PWA shell (installable, logged in, stays logged in)
2. Today screen: fulfillment + custom trackers + autosave/offline queue
3. Voice memo pipeline (record → chunk-save → upload → transcribe) + text journal
4. Year heatmap + day detail
5. Export (ZIP, agent-ready)
6. Trends
7. Deploy end-to-end (Fly.io, Litestream, Tigris) + deploy docs
8. Grader loop until the bar holds

## OPEN questions (the one pass)

1. **Deploy access.** No credentials exist in this environment — the placeholders in
   PROMPT.md were left unfilled. Either give me a Fly.io API token (I deploy and verify
   against the live app, which is what the bar asks for), or I ship everything
   deploy-ready with a one-command script + step-by-step docs and you run the deploy.
2. **Transcription engine.** OpenAI Whisper API (best quality, ~$0.006/min, needs your
   API key as a deploy secret) vs self-hosted whisper.cpp (free, private, needs a
   slightly bigger VM) vs none (audio-only, weakens the export bar).
3. **Budget.** The prompt's budget placeholder is unfilled. ~$5/mo covers the
   recommended stack.
4. **Progress doc.** I can't post to simplemarkdowneditor.com without a doc URL or
   account. Default: progress via commits + this session; or give me an editable doc
   link and I'll post screenshots/status there and watch it for your comments.
