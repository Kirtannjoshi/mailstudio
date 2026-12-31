# MailStudio

MailStudio is a lightweight email template manager built so product, marketing, and support teams can write, preview, and test emails without waiting on an engineering deploy.

**Live demo:** https://mailstudio-web.pages.dev  
**API status:** https://mailstudio-api.cultpop.workers.dev/api/health

---

## Why I Built This

As SaaS products grow, email templates pile up quickly — welcome notes, password resets, billing receipts, follow-ups, milestones. Most of the time, the people who actually care about the wording cannot update a template without opening a ticket and shipping code.

MailStudio puts that workflow in one calm, fast workspace while keeping the entire hosting bill at **₹0 / month** on free-tier infrastructure.

## What Is Included

- **Template library** — Browse, search (debounced), filter by category, duplicate, archive/restore, and delete templates. Includes 6 starter SaaS templates ready to import with one click.
- **Visual editor with dynamic placeholders** — Edit the name, category, subject, and body in one card. Variables like `{{first_name}}` and `{{plan_name}}` are detected automatically so you can type sample values inline and watch them update in real time.
- **Live desktop & mobile preview** — Toggle between desktop and mobile email widths right beside the editor on desktop, or switch between `Edit` and `Preview & send` tabs on mobile without endless scrolling.
- **Real test email delivery (Resend)** — Send a rendered test email straight from the preview panel (or from the standalone **Compose** view). Every sent message is logged under **Sent**.
- **Built-in writing assistant (Gemini)** — Open the inline `Write` / `Help me write` helper to draft a new email, improve clarity, shorten a message, or generate subject lines in a chosen tone.
- **Themes & responsive layout** — Supports `Light`, `Dusty`, and `Dark` themes, a desktop sidebar with quick sign-out, and a bottom navigation bar on mobile.

> **Note on test emails:** The live demo currently uses Resend's sandbox sender (`onboarding@resend.dev`), which only delivers to the verified Resend account email address until a custom sending domain is verified in Resend.

---

## How It Works

```text
Browser (React + Vite on Cloudflare Pages)
   │
   ├── Auth & database sessions ──► Supabase Auth (PostgreSQL + RLS)
   │
   └── API requests (Bearer JWT) ─► Cloudflare Worker (Hono + Zod)
                                       ├── Edge Cache (auth 60s, AI 1h)
                                       ├── Google Gemini API (server-side)
                                       ├── Resend API (server-side)
                                       └── Supabase REST (user JWT forwarded)
```

- **No SSR overhead:** The frontend is a static Vite build served from Cloudflare Pages with immutable caching on hashed assets.
- **Private keys stay off the browser:** `GEMINI_API_KEY` and `RESEND_API_KEY` only live inside Cloudflare Workers.
- **Database security:** Every query forwards the signed-in user's JWT to Supabase so PostgreSQL Row Level Security (`auth.uid() = user_id`) enforces access. No `service_role` key is used anywhere.
- **Request protection:** Fixed-window rate limits (`60/min` general, `15/min` AI, `10/min` email send), strict CORS allowlist, 200 KB max payload guard, Zod input validation, HTML escaping on plain-text fallbacks, and HSTS/security headers.

---

## Project Structure

```text
mailstudio/
├── frontend/                  # React 19 + Vite + Tailwind CSS (Cloudflare Pages)
│   ├── public/                # _headers (security/cache) and _redirects (SPA routing)
│   └── src/
│       ├── components/        # AuthPage, Layout, TemplateList, TemplateEditor,
│       │                      # Composer, CampaignHistory, SettingsView
│       ├── context/           # AuthContext, ThemeContext, ToastContext
│       ├── hooks/             # useDebouncedValue
│       └── lib/               # api, supabase, config, templateUtils, types
├── worker/                    # Cloudflare Worker API (Hono + Zod + Vitest)
│   ├── src/
│   │   ├── index.ts           # Routes, CORS, auth guard, rate limits, security headers
│   │   ├── lib/               # auth, cache, gemini, rateLimit, resend, validation
│   │   └── __tests__/         # Vitest unit tests
│   └── wrangler.jsonc         # Worker configuration
├── supabase/
│   ├── migrations/            # Timestamped PostgreSQL migration
│   └── schema.sql             # Tables, indexes, RLS policies, storage bucket
├── docs/                      # Architecture, audit, cost & deployment notes
├── .env.example
└── package.json
```

---

## Running Locally

**Requirements:** Node.js 20+, a free Supabase project, a Google AI Studio key, and a Resend API key.

1. **Install dependencies**
   ```bash
   npm run install:all
   ```

2. **Set up the database**
   Run `supabase/schema.sql` in your Supabase SQL Editor (or push via Supabase CLI: `npx supabase db push --yes --remote`).

3. **Configure environment files**
   - Copy `frontend/.env.example` to `frontend/.env` and set `VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY`.
   - Copy `worker/.dev.vars.example` to `worker/.dev.vars` and set `GEMINI_API_KEY`, `RESEND_API_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `ALLOWED_ORIGINS`.

   Both `.env` and `.dev.vars` are ignored by Git.

4. **Start dev servers**
   ```bash
   # Terminal 1 — API
   npm run dev:worker

   # Terminal 2 — Frontend
   npm run dev:frontend
   ```

5. **Run checks**
   ```bash
   npm run typecheck
   npm test
   npm run build
   ```

---

## Deployment

Both services run on Cloudflare's free tier:

- **Worker API (`worker/`):** Set `GEMINI_API_KEY` and `RESEND_API_KEY` with `npx wrangler secret put`, then run `npx wrangler deploy`.
- **Frontend (`frontend/`):** Build with `npm run build` and deploy `frontend/dist` to Cloudflare Pages with your production `VITE_*` variables.

Detailed architecture, security, cost, and troubleshooting notes live in [`docs/`](docs/).
