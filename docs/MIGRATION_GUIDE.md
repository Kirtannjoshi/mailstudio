# MailStudio — Free Hosting Migration & Deployment Guide

## Target Stack

- **Frontend**: Cloudflare Pages (`frontend/`)
- **Backend API**: Cloudflare Workers (`worker/`)
- **Database, Auth, Storage**: Supabase (`supabase/schema.sql`)
- **AI**: Google Gemini API (free tier)
- **Email**: Resend (free tier)

## 1. Prerequisites (No Credit Card Required)

1. Cloudflare account (free plan)
2. Supabase account (free project)
3. Google AI Studio API key (free Gemini quota)
4. Resend account (free tier API key)
5. Node.js 20+ and Git

## 2. Database Setup (Supabase)

1. Create a new Supabase project and note your **Project URL** and **Anon Key**.
2. Open **SQL Editor** in Supabase and execute [`supabase/schema.sql`](supabase/schema.sql).
3. Verify RLS is enabled on `email_templates`, `email_logs`, and `ai_usage_logs`.
4. Verify the private storage bucket `mailstudio-attachments` exists.

## 3. Deploy Backend API (Cloudflare Workers)

```bash
cd worker
npm install
npx wrangler login
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_ANON_KEY
npx wrangler secret put ALLOWED_ORIGINS
npx wrangler deploy
```

- When prompted for `ALLOWED_ORIGINS`, enter your Cloudflare Pages URL (e.g. `https://mailstudio.pages.dev`).
- Record the deployed Worker URL (e.g. `https://mailstudio-api.<subdomain>.workers.dev`).
- Verify `GET https://mailstudio-api.<subdomain>.workers.dev/api/health` returns `{"status":"ok",...}`.

## 4. Deploy Frontend (Cloudflare Pages)

1. Connect the GitHub repository (`Kirtannjoshi/mailstudio`) in **Cloudflare Dashboard → Workers & Pages → Create → Pages**.
2. Configure build settings:
   - **Root directory**: `frontend`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
3. Add environment variables in Pages Settings (Production & Preview):
   - `VITE_API_BASE_URL` = your Worker URL
   - `VITE_SUPABASE_URL` = your Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY` = your Supabase Anon Key
4. Deploy and verify the live site loads with zero console errors.

## 5. DNS & Custom Domain (Optional)

1. Add your domain in Cloudflare DNS (proxied orange cloud enabled).
2. Attach custom domain to Cloudflare Pages project.
3. Attach custom route (e.g. `api.yourdomain.com`) to the Worker and update `VITE_API_BASE_URL` + `ALLOWED_ORIGINS`.

## 6. Rollback Procedure

- **Pages**: Open **Deployments** in Cloudflare Pages and click **Rollback to this deployment** on the previous working build.
- **Workers**: Run `npx wrangler rollback` inside `worker/`.
- **Database**: All changes in `supabase/schema.sql` are additive (`create table if not exists`). Take a logical backup before any future destructive migrations.

## 7. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| CORS error in browser | `ALLOWED_ORIGINS` mismatch | Update Worker secret `ALLOWED_ORIGINS` to match exact frontend origin (no trailing slash) |
| `401 Unauthorized` on API calls | Missing/expired Supabase session | Sign out and sign back in; verify `SUPABASE_URL` & `SUPABASE_ANON_KEY` match the frontend project |
| `429 Quota exceeded` on AI | Gemini free-tier minute/day limit hit | Wait 60s; cached prompts continue to work; switch `GEMINI_MODEL` in `wrangler.jsonc` if needed |
| `503` on email send | `RESEND_API_KEY` not set | Run `npx wrangler secret put RESEND_API_KEY` |

