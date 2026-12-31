# MailStudio — Performance Audit & Optimization Plan

This document addresses the Vercel overrun categories reported in the brief:
- **CDN Requests**: 2.9M / 1M
- **Fluid Active CPU**: 9h 6m / 4h
- **Function Invocations**: 2.1M / 1M

Because the original repository was empty, every common root cause below is **prevented by design** in this MailStudio implementation.

## Issue Matrix & Implemented Mitigations

| # | Root Cause (Typical Overrun Driver) | Affected Component | Expected Impact | Implemented Fix |
|---|---|---|---|---|
| 1 | SSR page renders triggering function invocations on every navigation | Frontend hosting | Eliminates 100% of page-level function invocations | Static React + Vite SPA on Cloudflare Pages (`_redirects` SPA fallback) |
| 2 | Missing immutable cache headers causing repeated static asset fetches | `frontend/public/_headers` | Cuts repeat CDN asset requests drastically | `Cache-Control: public, max-age=31536000, immutable` on `/assets/*`; `max-age=0, must-revalidate` on `/index.html` |
| 3 | Duplicate/concurrent API fetches on mount & React re-renders | `frontend/src/lib/api.ts` | Eliminates duplicate network round-trips | In-flight request deduplication (`inFlightRequests` map) + short-lived TTL GET cache (15–30s) |
| 4 | Un-debounced search firing API call on every keystroke | `frontend/src/components/TemplateList.tsx` | Reduces search API calls by ~70–85% | `useDebouncedValue(search, 300)` |
| 5 | Unbounded table queries loading all rows into memory | `worker/src/index.ts`, `supabase/schema.sql` | Cuts Worker CPU, payload size, and DB egress | Strict pagination (`page`, `limit <= 50`) using Supabase `Range` header + composite indexes |
| 6 | Repeated Supabase Auth checks on every request | `worker/src/lib/auth.ts`, `frontend/src/context/AuthContext.tsx` | Cuts Auth network calls during active bursts | Single root `onAuthStateChange` listener on client; 60s Edge Cache of `{ id, email }` keyed by SHA-256 hash of Bearer token on Worker |
| 7 | Repeated identical Gemini API calls wasting quota & CPU | `worker/src/lib/gemini.ts` | Saves Gemini free-tier quota & lowers latency | 1-hour Cloudflare Edge Cache keyed by SHA-256 hash of `{ model, action, tone, prompt, context }` |
| 8 | Background polling loops (`setInterval`) hammering endpoints | Entire frontend | Eliminates idle traffic & CPU consumption | Zero polling; manual refresh button in Usage & Status view |
| 9 | Blocking telemetry/logging writes slowing request completion | `worker/src/index.ts` | Reduces response latency | Non-blocking `ctx.waitUntil(...)` for `ai_usage_logs` and `email_logs` writes |
| 10 | Missing rate limiting enabling accidental loops or abuse | `worker/src/lib/rateLimit.ts` | Protects Worker & Gemini/Resend quotas | Fixed-window limits: 60 req/min general, 15 req/min AI, 10 req/min email send |

