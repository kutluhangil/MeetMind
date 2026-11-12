<div align="center">

<img src="docs/media/hero.svg" alt="MeetMind — AI meeting notes and action tracker" width="100%">

<p>
  <a href="https://meetmind-ebon.vercel.app/en"><img alt="Live" src="https://img.shields.io/badge/live-open%20MeetMind-7c8cff?style=for-the-badge&labelColor=070818"></a>
  <img alt="Turborepo" src="https://img.shields.io/badge/Turborepo-web%20%2B%20worker-4ee6b0?style=for-the-badge&labelColor=070818">
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-realtime-ff8ab3?style=for-the-badge&labelColor=070818">
  <img alt="License" src="https://img.shields.io/badge/license-MIT-7c8cff?style=for-the-badge&labelColor=070818">
</p>

<p><em>Upload a meeting recording and get a transcript, a summary of decisions and a list of action items,<br>
assigned to people and mailed to every participant.</em></p>

<img src="assets/dashboard_preview.png" alt="The MeetMind dashboard" width="100%">

</div>

<img src="docs/media/divider.svg" width="100%" alt="">

## Features

| | |
|---|---|
| **Transcription** | Whisper-based transcription for Turkish and English recordings. |
| **Summary and decisions** | A language model turns the transcript into a summary, the decisions taken and an action list. |
| **Action items** | Prioritise tasks (low, medium, high, urgent), assign them and track their status. |
| **Follow-up email** | One click sends the meeting output to every participant through Resend. |
| **Plans and billing** | Free, Pro and Team plans with Lemon Squeezy checkout. |
| **Realtime** | Supabase Realtime pushes database changes straight to the interface. |
| **TR / EN** | Full localisation with `next-intl`, mobile-first layout. |

<img src="assets/features_preview.png" alt="Feature overview" width="100%">

<img src="docs/media/divider.svg" width="100%" alt="">

## Architecture

```mermaid
flowchart LR
  U[User · Next.js on Vercel] --> UP[Upload recording]
  UP --> ST[(Supabase Storage)]
  UP --> Q[BullMQ queue · Redis]
  Q --> W[apps/worker · Express]
  W --> T[Transcribe] --> S[Summarise · actions]
  S --> DB[(Supabase Postgres)]
  DB -- realtime --> U
  S --> R[Resend · follow-up mail]
  U --> LS[Lemon Squeezy · plans]
```

The web app runs on Vercel; the background worker (Express, BullMQ and Redis) runs in Docker on a separate server.

<img src="docs/media/divider.svg" width="100%" alt="">

## Türkçe özet

**MeetMind**, toplantı kayıtlarını saniyeler içinde yazıya döken, alınan kararları özetleyen ve aksiyon maddelerini ilgili kişilere atayan bir yapay zekâ toplantı asistanı. Tek tıkla tüm katılımcılara toplantı çıktısını e-posta ile gönderiyor. Next.js arayüzü Vercel'de, arka plan işçisi (Express + BullMQ + Redis) Docker ile ayrı bir sunucuda çalışıyor; Free, Pro ve Team planları var.

<img src="docs/media/divider.svg" width="100%" alt="">

## Development

```sh
npm install
cp .env.example .env         # Supabase, AI, Resend, Lemon Squeezy, Redis
npm run dev                  # turbo: web + worker
npm run type-check
npm run build
```

```
apps/web/       Next.js app (dashboard, meetings, billing, i18n)
apps/worker/    Express + BullMQ processor
supabase/       migrations and seed
docker/         worker container
```

<div align="center">
<br>
<a href="https://github.com/kutluhangil"><img src="docs/media/signature.svg" width="100%" alt="Built by kutluhangil"></a>
<sub>Less note-taking, more deciding.</sub>
</div>
