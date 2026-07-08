# Deploying your Fulfillment Tracker (~5 minutes)

Everything is wired; you just connect the repo to Vercel, click two storage
add-ons, and paste three environment variables. Expected cost: **$0/month**
hosting (Vercel Hobby + free tiers) plus **pennies** of OpenAI Whisper for
voice transcription.

## 1. Create the Vercel project

1. Go to [vercel.com/new](https://vercel.com/new) and log in (GitHub login is easiest).
2. Import **alexhughsam/fulfillment-tracker** and pick the branch you want to
   deploy (merge to `main` first if you prefer — any branch works).
3. Don't press Deploy yet — do steps 2 and 3 first. (If you already deployed,
   no harm: just redeploy at the end.)

## 2. Add the two storage products (one click each)

In the new project → **Storage** tab:

1. **Create Database → Neon (Postgres)** → accept defaults → Connect.
   This injects `DATABASE_URL` automatically.
2. **Create Blob store** → accept defaults → Connect.
   This injects `BLOB_READ_WRITE_TOKEN` automatically (voice memo audio lives here).

## 3. Set three environment variables

Project → **Settings → Environment Variables** (apply to Production; Preview
too if you'll use preview deploys):

| Name | Value |
|---|---|
| `SESSION_SECRET` | a long random string — run `openssl rand -hex 32` or mash the keyboard for 50+ chars |
| `APP_PASSWORD_HASH` | run `node scripts/hash-password.mjs 'your-password'` locally and paste the output. (Shortcut: set `APP_PASSWORD` to the plain password instead — slightly less tidy, works fine.) |
| `OPENAI_API_KEY` | your OpenAI API key (platform.openai.com → API keys) — powers voice transcription. Skip it and the app still works; memos just keep audio without text until you add the key. |

## 4. Deploy

Press **Deploy** (or **Redeploy** if you already did). The build runs database
migrations automatically (`vercel.json` → `pnpm db:migrate && pnpm build`).

When it's green, open the URL and log in with your password.

## 5. Put it on your iPhone home screen

1. Open the URL **in Safari** on your phone and log in.
2. Tap **Share → Add to Home Screen → Add**.
3. Open it from the home screen. First time you record, allow the microphone.

You stay logged in for ~400 days per login, sliding — in practice, forever.

## Day-2 notes

- **Auto-deploys**: pushes to the connected branch deploy automatically. Future
  changes (by you or an agent) ship themselves.
- **Your data**: Settings → Export builds a ZIP (notes + values + transcripts +
  real audio) for any date range — feed it straight to Claude or any agent.
- **Backups**: Neon keeps point-in-time history on the free plan; audio in Blob
  is durable object storage. For belt-and-braces, run an export now and then.
- **Privacy note**: audio files live at unguessable public URLs (Vercel Blob's
  model — effectively capability URLs, like private YouTube links). Everything
  else is behind your password. Don't paste memo URLs anywhere public.
- **Changing your password**: update `APP_PASSWORD_HASH` (or `APP_PASSWORD`) in
  Vercel env vars and redeploy. Existing sessions stay valid until they expire;
  to force every device to log in again, also rotate `SESSION_SECRET`.
