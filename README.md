<div align="center">

<img src="docs/media/hero.svg" alt="MeetMind — a meeting recording moves through transcription and summary, then decisions and prioritised action items appear" width="100%">

<p>
  <img alt="Turborepo" src="https://img.shields.io/badge/Turborepo-web%20%2B%20worker-7c8cff?style=for-the-badge&labelColor=2d3270">
  <img alt="AI" src="https://img.shields.io/badge/Whisper%20%2B%20GPT--4o-TR%20%2F%20EN-4ee6b0?style=for-the-badge&labelColor=2d3270">
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-Realtime%20%2B%20RLS-ff8a5b?style=for-the-badge&labelColor=2d3270">
  <img alt="License" src="https://img.shields.io/badge/license-MIT-7c8cff?style=for-the-badge&labelColor=2d3270">
</p>

<p><em>Upload a meeting recording, get back what was decided and who does what next.<br>
Transcript, summary, decisions and action items, then one click to Slack, Notion or everyone's inbox.</em></p>

<img src="assets/dashboard_preview.png" alt="The MeetMind dashboard" width="100%">

</div>

<img src="docs/media/divider.svg" width="100%" alt="">

## The idea

The useful part of a meeting is a few lines long: what was decided, what has to happen, and who owns it. MeetMind turns the recording into exactly that. Pick the kind of meeting it was, upload the audio, and a background worker transcribes it, summarises it with a prompt shaped for that meeting type, and writes the decisions and action items back to the page while you watch.

> **Long uploads never block the page.** The web app only stores the file and queues a job. A separate worker (Express, BullMQ, Redis) does the slow part, splitting long recordings into chunks under Whisper's size limit, and reports back through a signed webhook. The meeting's status updates live through Supabase Realtime.

<img src="docs/media/divider.svg" width="100%" alt="">

## Features

| | |
|---|---|
| **Transcription** | Whisper with Turkish, English or automatic language detection; audio is normalised and split into 24 MB chunks so long meetings fit the API limit. |
| **Meeting types** | General, daily standup, sales call, brainstorming and interview / 1-on-1, each with its own summary focus (blockers for a standup, objections and next steps for a sales call). |
| **Summary and decisions** | GPT-4o returns structured JSON: summary, key decisions, participants, speaker-labelled transcript segments, sentiment and a duration estimate. |
| **Action items** | Each with owner, due date, confidence and priority (low, medium, high, urgent); edit, assign and tick them off on their own page. |
| **Ask the meeting** | A chat on every meeting page that answers questions from its transcript; the conversation is saved per meeting. |
| **Send it on** | Push the summary and tasks to a Slack channel (webhook) or a Notion database. |
| **Follow-up email** | One click sends the output to every participant through Resend, logged per meeting. |
| **Live status** | Pending, queued, transcribing, summarising, completed or failed, pushed over Realtime; a failed job can be retried. |
| **Teams** | A Team plan with an organisation and shared meetings; invite existing users by email. |
| **Plans and billing** | Free (5 meetings a month), Pro and Team through Lemon Squeezy, monthly or yearly, prices in USD or TRY, with a customer portal. |
| **TR / EN** | Locale-prefixed routes with `next-intl` and a mobile-first layout. |

<img src="assets/features_preview.png" alt="Feature overview" width="100%">

<img src="docs/media/divider.svg" width="100%" alt="">

## How a recording becomes tasks

```mermaid
flowchart LR
  U[Next.js on Vercel] -- upload --> ST[(Supabase Storage)]
  U -- queue --> Q[transcription queue<br/>BullMQ · Redis]
  Q --> W1[transcribe<br/>ffmpeg normalise · chunk · Whisper]
  W1 --> Q2[summary queue] --> W2[summarise<br/>GPT-4o · JSON by meeting type]
  W2 --> DB[(Postgres<br/>meetings · action items · messages)]
  W2 -- x-worker-secret --> WH[/api/webhooks/worker/]
  DB -- Realtime --> U
  U --> Q3[email queue] --> R[Resend]
  U --> SL[Slack · Notion]
```

| Stage | Detail |
|---|---|
| Upload | `/api/upload` stores the file; `/api/meetings` creates the row and queues the job. |
| Transcribe | The worker normalises the audio with ffmpeg, splits it when it is over 24 MB, and sends each chunk to Whisper. |
| Summarise | The prompt adds a focus for the meeting type and asks for JSON only, so the result can be written straight into tables. |
| Report | The worker calls back with a shared secret header; anything else is rejected. |
| Usage | A usage table counts meetings for the free plan's monthly limit. |
| Data | Row-level security on every table, including chat messages, which only the meeting's owner or organisation can read. |

<img src="docs/media/divider.svg" width="100%" alt="">

## Pages

| Route | Page |
|---|---|
| `/[locale]` · `/pricing` · `/about` | Marketing site |
| `/login` · `/register` | Supabase auth |
| `/dashboard` | Recent meetings with live status |
| `/meetings` · `/meetings/new` | All meetings and the upload form |
| `/meetings/[id]` · `/meetings/[id]/actions` | Summary, transcript, chat · the action list |
| `/team` | Organisation members and invites |
| `/settings` · `profile` · `integrations` · `billing` | Account, Slack and Notion, plan |

<img src="docs/media/divider.svg" width="100%" alt="">

## Türkçe özet

**MeetMind**, toplantı kayıtlarını yazıya döken, alınan kararları özetleyen ve aksiyon maddelerini sahibi, tarihi ve önceliğiyle çıkaran bir yapay zekâ toplantı asistanı. Toplantı türünü (genel, günlük stand-up, satış, beyin fırtınası, mülakat) seçiyorsun; Whisper yazıya döküyor, GPT-4o özetliyor. Her toplantıya soru sorulabiliyor, çıktı Slack'e, Notion'a veya tek tıkla tüm katılımcılara e-postayla gidiyor. Next.js arayüzü Vercel'de; Express + BullMQ + Redis işçisi Docker ile ayrı bir sunucuda çalışıyor. Free, Pro ve Team planları var.

<img src="docs/media/divider.svg" width="100%" alt="">

## Development

```sh
npm install
cp .env.example .env
npm run dev              # turbo: web + worker
npm run dev:web          # only the Next.js app
npm run dev:worker       # only the worker (needs Redis)
npm run type-check
npm run build
```

The web app needs `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_URL`, `RESEND_API_KEY`, the Lemon Squeezy trio (`LEMON_API_KEY`, `LEMON_STORE_ID`, `LEMON_WEBHOOK_SECRET`), `REDIS_URL` and `WORKER_API_SECRET`. The worker adds `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `OPENAI_API_KEY`, `RESEND_FROM_EMAIL` / `RESEND_FROM_NAME`, `WORKER_CONCURRENCY` and `TMP_DIR`.

```
apps/web/        Next.js: marketing, auth, dashboard, meetings, team, settings, API routes
apps/worker/     Express + BullMQ: transcription, summary and email processors
supabase/        4 migrations: schema, RLS, functions, chat messages
docker/          compose for the worker, Redis, nginx, certbot and a Cloudflare tunnel
```

<div align="center">
<br>
<a href="https://github.com/kutluhangil"><img src="docs/media/signature.svg" width="100%" alt="Built by kutluhangil"></a>
<sub>MIT licensed · recordings in, decisions out · the meeting in the banner is invented.</sub>
</div>
