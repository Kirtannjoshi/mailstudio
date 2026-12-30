# MailStudio — Free-Tier Cost Analysis

Target monthly cost: **₹0 / month**

| Service | Free-Tier Allowance | Credit Card Required? | Notes / Practical Limits |
|---|---|---|---|
| **Cloudflare Pages** | Unlimited static requests & bandwidth on free tier | No | 500 builds/month; ideal for React/Vite SPAs |
| **Cloudflare Workers** | 100,000 requests/day, 10 ms CPU/request (free plan) | No | Lightweight Hono API fits well within CPU budget |
| **Supabase (DB + Auth + Storage)** | 500 MB database, 50,000 MAUs, 1 GB file storage | No | Free projects pause after 7 days of inactivity |
| **Google Gemini API** | Free quota tier via Google AI Studio (model-dependent RPM/RPD limits) | No | Limits can change by model; app handles HTTP 429 gracefully & caches identical prompts for 1 hour |
| **Resend** | 3,000 emails/month, 100 emails/day | No | Verify your own domain for non-sandbox recipients |
| **Cloudflare DNS/CDN** | Free SSL, DDoS protection, global edge caching | No | Keeps static assets off origin |

> [!NOTE]
> Free-tier quotas change periodically. Always confirm current limits in each provider's dashboard before scaling traffic.

## Why This Eliminates the Vercel Overage

| Metric | Previous Vercel Usage | New Free-Tier Target |
|---|---|---|
| CDN Requests | 2.9M / 1M (Over limit) | Unlimited static requests on Cloudflare Pages |
| Active CPU | 9h 6m / 4h (Over limit) | Eliminated SSR; Worker only handles API/AI/Email with caching |
| Function Invocations | 2.1M / 1M (Over limit) | Static frontend = 0 invocations; API capped by client cache, debounce & Worker rate limits |
| Monthly Cost | Overage / Upgrade risk | **₹0** (no mandatory paid subscriptions) |

