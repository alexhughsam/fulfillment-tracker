# Fulfillment Tracker — Build Prompt

Hand the block below to your agent (Fable). It follows Matt Shumer's "How I Prompt
Fable" method: give the goal and a hard bar for "done," not a step-by-step recipe.

**Before sending, fill the two `<...>` placeholders:** where your keys/credentials
live, and a spend budget.

---

You're building something for me, and I want you to own it end to end. I'm going to
give you the goal and the bar for "done," not a recipe. You're better at figuring out
the "how" than I am — so make your own calls, and only come back to me when you're
genuinely blocked or hit something only I can decide.

## The goal

Build me a fulfillment tracker. It's a private, personal web app I live in from my
phone — a website I add to my home screen, not a native app. Every day I open it and,
in seconds and one-handed, I capture how that day actually went. Over time it becomes
the honest record of my life that I can look back on and learn from.

What it has to let me do:

- Log in. It's just me, and it's private. One password is fine.
- Track my fulfillment every day on a scale from -2 to +2 (-2, -1, 0, 1, 2). This is
  the heartbeat of the app and is always present.
- Also track whatever else I care about, and let me change my mind. Things like "did I
  exercise today," "how well did I sleep," "how well did I eat." I add these, I remove
  these, I reorder them. Fulfillment is permanent; everything else is mine to manage.
- Journal each day, by talking or typing. The voice memo experience has to be so good
  that I reach for it without thinking: open, one tap, talk about my day, done. I can
  also write instead. A day can hold a lot — several memos, a lot of text.
- Look back at everything like a calendar heat map — the way GitHub shows a year of
  commits — where each day is colored by my fulfillment that day. At a glance I should
  feel the shape of my months.
- Get everything back out. I need to export my notes and voice memos — the real audio
  AND the text — over any date range, in a form I can hand straight to Claude Code or
  any other agent to analyze. This is non-negotiable: my data is never trapped.
- Reflect on trends. Let me look across a week, a month, a quarter, a year and see what
  my fulfillment is doing and what my own words say about it. If you can surface a real
  insight, do; at minimum make the raw material effortless to analyze elsewhere.

That's the goal. How you get there is yours.

## House rules (these must always be true, however you build it)

- Simple beats clever. Don't over-engineer. If you're reaching for a special-case hack,
  step back and solve the general thing instead.
- Mobile-first and it must feel great on iPhone Safari, installed to the home screen.
  If it's awkward one-handed, it's wrong.
- My data is sacred: private behind my login, and never silently lost. Autosave. If a
  recording or a note could vanish on a flaky phone connection, that's a bug.
- Export is complete and agent-ready: every audio file plays, every note and value and
  timestamp is present, and an LLM handed the export can reconstruct my period with no
  extra context. Both raw audio and text, always.
- Fulfillment (-2..+2) is a permanent fixture; custom trackers are fully user-managed.
- Ship it real. It deploys to an actual hosted stack that stays up, with my data
  persisted and my audio stored durably — not a local toy that dies when a process
  restarts. Pick the stack; wire it end to end; leave me deploy steps.
- Before anything is considered done, spin up a separate sub-agent with a FRESH context
  window to check the work against these house rules and the bar below. The thing that
  builds it never gets to grade it.

## The bar for "done" (make this hard, and prove it against the real running app)

Don't tell me it's "high quality." Prove it passes these, by actually driving the
deployed app like a user (real taps, real audio, real pixels) — not by reading your own
code:

1. Cold start on a phone: from a fresh install on the home screen, I log in and, in
   under ~10 seconds and without typing a word, I record a voice memo and set today's
   fulfillment. One-handed the whole way.
2. A stranger handed only my exported folder for a month can reconstruct that month:
   every day's audio plays, every note is readable, and an LLM fed the export produces
   a coherent, specific summary of how my month went. Actually run that test.
3. The calendar makes my year legible at a glance — a person glancing at it can tell my
   good stretches from my bad ones as easily as reading a GitHub contribution graph.
4. I can add a custom tracker (say "gym: yes/no"), use it for a few days, reorder it,
   and remove it — and nothing about my fulfillment history is disturbed.
5. Nothing I do loses data: kill the connection mid-recording, background the app
   mid-note, come back — it's all still there.

For anything you can't already measure, invent the measuring stick yourself (record a
session, diff against a target, whatever it takes), then hold yourself to it.

## How to run it

- Loop against the bar. Build, then have the fresh-context grader try to PROVE it fails
  — cold-start timing, the export-reconstruction test, the glance test, data-loss test.
  Fix the biggest gap, go again. You don't get to declare it finished; you're done when
  the grader genuinely can't break the bar, or I say stop.
- Get moving without me. Credentials, API keys, and any accounts you need are at
  <TELL FABLE WHERE YOUR KEYS/CREDENTIALS LIVE>. If a service costs money, you have a
  budget of <SET A BUDGET, e.g. $20>; spend it as needed rather than asking each time.
  Make your own calls; only surface a decision if it's truly mine to make.
- This one exception: it's a foundation I'll use for years, so plan first. Before you
  write real code, give me your plan and ask me everything you're unsure about in one
  pass. Once I've signed off, run all the way to the bar without stopping.
- Keep me in the loop from my phone: post your progress to Simple Markdown Editor
  (simplemarkdowneditor.com) as you go — screenshots of the running app, what you just
  closed, what's next — and watch the doc for comments from me so I can nudge direction
  without interrupting the run.

Go.
