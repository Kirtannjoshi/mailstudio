# MailStudio — Architecture Overview

```mermaid
flowchart LR
  User["Browser (User)"] --> Pages["Cloudflare Pages\n(React + Vite Static SPA)"]
  Pages -->|"Auth & Storage\n(Anon Key + JWT)"| Supabase["Supabase\n(Auth, Postgres RLS, Storage)"]
  Pages -->|"API Requests\n(Bearer JWT)"| Worker["Cloudflare Workers\n(Hono API)"]
  Worker -->|"Cache Hit/Miss\n(SHA-256 Key)"| EdgeCache["Cloudflare Edge Cache"]
  Worker -->|"Server-side Only"| Gemini["Google Gemini API"]
  Worker -->|"Server-side Only"| Resend["Resend API"]
  Worker -->|"Forwarded User JWT\n(RLS Enforced)"| Supabase
```

## API Endpoints

| Method | Path | Auth | Rate Limit | Description |
|---|---|---|---|---|
| `GET` | `/api/health` | Public | None (cached 30s) | Service readiness & configured feature flags |
| `POST` | `/api/ai/generate` | Bearer JWT | 15 req/min | Gemini AI generate, rewrite, subject lines, summarize (1h cached) |
| `POST` | `/api/emails/send` | Bearer JWT | 10 req/min | Sends email via Resend & logs to `email_logs` |
| `GET` | `/api/templates` | Bearer JWT | 60 req/min | Paginated templates with category & search filters |
| `POST` | `/api/templates` | Bearer JWT | 60 req/min | Create reusable template |
| `DELETE` | `/api/templates/:id` | Bearer JWT | 60 req/min | Delete template owned by caller |
| `GET` | `/api/emails/history` | Bearer JWT | 60 req/min | Paginated sent email history |
| `GET` | `/api/usage` | Bearer JWT | 60 req/min | AI request & token usage summary |

## Switching AI Models

Set `GEMINI_MODEL` in `worker/wrangler.jsonc` (or as a Worker secret) to any supported Gemini model name without changing application code.

