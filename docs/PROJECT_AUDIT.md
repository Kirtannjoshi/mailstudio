# MailStudio — Project Audit

## 1. Repository Baseline

The provided repository (`https://github.com/Kirtannjoshi/mailstudio.git`) was empty (`No commits yet`, no remote branches or source files) at audit time. Accordingly, MailStudio was built from scratch in this repository using a **free-tier-native architecture** designed to avoid the Vercel quota overruns reported in the project brief (2.9M CDN requests, 9h 6m active CPU, 2.1M function invocations).

## 2. Architecture & Technology Stack

| Layer | Technology | Hosting |
|---|---|---|
| Frontend | React 19, TypeScript, Vite 6, Tailwind CSS 4 | Cloudflare Pages (static SPA) |
| Backend API | Hono 4, Zod, TypeScript | Cloudflare Workers |
| Database | PostgreSQL with RLS & composite indexes | Supabase (free tier) |
| Authentication | Supabase Auth (Email/Password JWT) | Supabase (free tier) |
| File Storage | Private bucket `mailstudio-attachments` (5 MB limit) | Supabase Storage |
| AI / LLM | Google Gemini API (configurable model via `GEMINI_MODEL`) | Server-side via Worker |
| Email Delivery | Resend REST API | Server-side via Worker |
| DNS / CDN | Cloudflare | Cloudflare |

## 3. Repository Structure

- `frontend/` — Static React/Vite SPA with `_headers` and `_redirects` for Cloudflare Pages.
- `worker/` — Cloudflare Worker API (`mailstudio-api`) with Hono, Zod validation, Edge Cache API, rate limiting, Gemini service, Resend service, and Vitest unit tests.
- `supabase/schema.sql` — Database tables (`email_templates`, `email_logs`, `ai_usage_logs`), indexes, `updated_at` trigger, RLS policies, and storage bucket policy.

## 4. Environment Variables

- **Frontend (`frontend/.env`)**: `VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (public only).
- **Worker (`worker/.dev.vars` locally, `wrangler secret put` in production)**: `GEMINI_API_KEY`, `GEMINI_MODEL`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `ALLOWED_ORIGINS`.

## 5. Compatibility & Cost Summary

- **Vercel dependency**: None. Zero Next.js SSR middleware or serverless edge functions.
- **Estimated monthly infrastructure cost**: **₹0 / month** within free-tier quotas (see `FREE_TIER_COST_ANALYSIS.md`).

