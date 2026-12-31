# MailStudio — Security Audit

## 1. Secret Management
- [x] `GEMINI_API_KEY` and `RESEND_API_KEY` are strictly server-side inside Cloudflare Workers.
- [x] No secrets exist in `frontend/` or any `VITE_*` variable.
- [x] `.gitignore` excludes `.env`, `.env.*`, `.dev.vars`, `worker/.dev.vars`, and `frontend/.env`.
- [x] `SUPABASE_SERVICE_ROLE_KEY` is **not used** — Worker forwards the caller's Bearer JWT to Supabase so PostgreSQL RLS enforces access.

## 2. Authentication & Authorization
- [x] Protected Worker routes verify Supabase JWT via `/auth/v1/user` and reject invalid tokens with `401`.
- [x] Auth cache (`60s`) stores only `{ id, email }` keyed by SHA-256 hash of the token (never the raw JWT).
- [x] Supabase Row Level Security (`auth.uid() = user_id`) enabled on `email_templates`, `email_logs`, and `ai_usage_logs`.
- [x] Supabase Storage bucket `mailstudio-attachments` is private (`public = false`) and restricted to folder prefix `auth.uid()`.

## 3. Input Validation & Output Safety
- [x] All API bodies and pagination params validated with Zod schemas (`worker/src/lib/validation.ts`).
- [x] UUID format checked on `DELETE /api/templates/:id`.
- [x] Plain-text email fallback HTML-escapes `<`, `>`, `&`, `"`, `'` before rendering (`worker/src/lib/resend.ts`).
- [x] Structured error handler returns generic error messages + `requestId` without leaking stack traces or secrets.

## 4. Network & Abuse Protection
- [x] Strict CORS allowlist driven by `ALLOWED_ORIGINS`.
- [x] Security headers set on both Pages (`_headers`) and Worker (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`).
- [x] Fixed-window rate limits per hashed user ID:
  - General API: 60 req/min
  - AI generation: 15 req/min
  - Email send: 10 req/min

## 5. Known Hardening Follow-Up (Optional)
- In-isolate rate limiting protects against single-POP bursts at ₹0 cost. For strict globally synchronized rate limiting under distributed traffic, add Cloudflare's native Rate Limiting binding in `wrangler.jsonc` or a KV namespace.
- Consider adding CSP headers once your final production API domain and custom domain are fixed.

