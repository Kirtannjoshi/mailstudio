import { Hono } from "hono";
import { cors } from "hono/cors";
import { verifySupabaseToken } from "./lib/auth";
import { sha256Hex } from "./lib/cache";
import { callGemini, GeminiServiceError } from "./lib/gemini";
import { checkRateLimit } from "./lib/rateLimit";
import { ResendServiceError, sendEmailWithResend } from "./lib/resend";
import type { AppVariables, WorkerEnv } from "./lib/types";
import {
  aiRequestSchema,
  createTemplateSchema,
  paginationSchema,
  sendEmailSchema,
} from "./lib/validation";

const app = new Hono<{ Bindings: WorkerEnv; Variables: AppVariables }>();

// Assign request ID, enforce max payload size, & apply security headers on every response
app.use("*", async (c, next) => {
  const requestId = crypto.randomUUID();
  c.set("requestId", requestId);

  const contentLength = Number(c.req.header("Content-Length") ?? "0");
  if (contentLength > 200_000) {
    return c.json({ error: "Request payload too large.", requestId }, 413);
  }

  await next();
  c.header("X-Request-Id", requestId);
  c.header("X-Content-Type-Options", "nosniff");
  c.header("X-Frame-Options", "DENY");
  c.header("Referrer-Policy", "strict-origin-when-cross-origin");
  c.header("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
  c.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
});

// Strict CORS allowlist driven by ALLOWED_ORIGINS env var
app.use("*", async (c, next) => {
  const rawOrigins = c.env.ALLOWED_ORIGINS || "http://localhost:5173";
  const allowlist = rawOrigins
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  const middleware = cors({
    origin: (origin) => {
      if (!origin) return "";
      const normalized = origin.replace(/\/+$/, "");
      return allowlist.includes(normalized) ? normalized : "";
    },
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
    exposeHeaders: ["X-Request-Id", "X-RateLimit-Remaining", "Retry-After"],
    maxAge: 86400,
  });

  return middleware(c, next);
});

// Structured JSON error handler (never leaks secrets or stack traces)
app.onError((err, c) => {
  const requestId = c.get("requestId");
  console.error(
    JSON.stringify({
      level: "error",
      requestId,
      path: c.req.path,
      method: c.req.method,
      error: err.name,
      message: err.message,
    })
  );
  return c.json(
    {
      error: "An unexpected server error occurred.",
      requestId,
    },
    500
  );
});

// ---------------------------------------------------------------------------
// Public health endpoint (cached briefly to minimize Worker invocation churn)
// ---------------------------------------------------------------------------
app.get("/api/health", (c) => {
  c.header("Cache-Control", "public, max-age=30");
  return c.json({
    status: "ok",
    service: "mailstudio-api",
    timestamp: new Date().toISOString(),
    features: {
      supabaseConfigured: Boolean(c.env.SUPABASE_URL && c.env.SUPABASE_ANON_KEY),
      geminiConfigured: Boolean(c.env.GEMINI_API_KEY),
      geminiModel: (c.env.GEMINI_MODEL || "gemini-3.5-flash-lite").trim(),
      resendConfigured: Boolean(c.env.RESEND_API_KEY),
    },
  });
});

// ---------------------------------------------------------------------------
// Auth & Rate Limit helpers for protected /api/* routes
// ---------------------------------------------------------------------------
function getSupabaseRestConfig(env: WorkerEnv) {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return null;
  return {
    baseUrl: env.SUPABASE_URL.replace(/\/+$/, ""),
    anonKey: env.SUPABASE_ANON_KEY,
  };
}

function isValidUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

app.use("/api/*", async (c, next) => {
  if (c.req.path === "/api/health" || c.req.method === "OPTIONS") {
    return next();
  }

  const authResult = await verifySupabaseToken(c.req.header("Authorization"), c.env);
  if (!authResult.user) {
    return c.json({ error: authResult.error ?? "Unauthorized." }, (authResult.status ?? 401) as 401 | 503);
  }

  c.set("user", authResult.user);

  // General per-user rate limit: 60 req/min
  const key = `general:${await sha256Hex(authResult.user.id)}`;
  const limit = checkRateLimit(key, 60, 60_000);
  c.header("X-RateLimit-Remaining", String(limit.remaining));
  if (!limit.allowed) {
    c.header("Retry-After", String(limit.retryAfterSeconds));
    return c.json(
      { error: "Rate limit exceeded. Please wait before making more requests." },
      429
    );
  }

  return next();
});

// ---------------------------------------------------------------------------
// POST /api/ai/generate — Centralized Gemini AI endpoint
// ---------------------------------------------------------------------------
app.post("/api/ai/generate", async (c) => {
  const user = c.get("user");

  // Stricter rate limit for AI quota protection: 15 req/min per user
  const aiKey = `ai:${await sha256Hex(user.id)}`;
  const limit = checkRateLimit(aiKey, 15, 60_000);
  c.header("X-RateLimit-Remaining", String(limit.remaining));
  if (!limit.allowed) {
    c.header("Retry-After", String(limit.retryAfterSeconds));
    return c.json(
      { error: "AI rate limit reached (15/min). Please pause briefly to protect free-tier quota." },
      429
    );
  }

  const body = await c.req.json().catch(() => null);
  const parsed = aiRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: "Invalid AI request payload.", details: parsed.error.flatten().fieldErrors },
      400
    );
  }

  try {
    const result = await callGemini(parsed.data, c.env);

    // Log AI usage non-blocking via ctx.waitUntil when Supabase is configured
    const sb = getSupabaseRestConfig(c.env);
    const authHeader = c.req.header("Authorization");
    if (sb && authHeader) {
      const logPromise = fetch(`${sb.baseUrl}/rest/v1/ai_usage_logs`, {
        method: "POST",
        headers: {
          apikey: sb.anonKey,
          Authorization: authHeader,
          "Content-Type": "application/json",
          Prefer: "return=minimal",
        },
        body: JSON.stringify({
          user_id: user.id,
          model: result.model,
          action: parsed.data.action,
          prompt_tokens: result.promptTokens,
          output_tokens: result.outputTokens,
          cached: result.cached,
        }),
      }).catch(() => undefined);

      try {
        c.executionCtx.waitUntil(logPromise);
      } catch {
        // Ignore when running outside Workers runtime (e.g., unit tests)
      }
    }

    return c.json({
      text: result.text,
      model: result.model,
      cached: result.cached,
      usage: {
        promptTokens: result.promptTokens,
        outputTokens: result.outputTokens,
      },
    });
  } catch (err) {
    if (err instanceof GeminiServiceError) {
      if (err.code === "QUOTA_EXCEEDED") {
        c.header("Retry-After", "60");
      }
      return c.json({ error: err.message, code: err.code }, err.statusCode as 429 | 502 | 503);
    }
    throw err;
  }
});

// ---------------------------------------------------------------------------
// POST /api/emails/send — Resend delivery + Supabase log
// ---------------------------------------------------------------------------
app.post("/api/emails/send", async (c) => {
  const user = c.get("user");

  // Email sending rate limit: 10 req/min per user
  const sendKey = `send:${await sha256Hex(user.id)}`;
  const limit = checkRateLimit(sendKey, 10, 60_000);
  c.header("X-RateLimit-Remaining", String(limit.remaining));
  if (!limit.allowed) {
    c.header("Retry-After", String(limit.retryAfterSeconds));
    return c.json(
      { error: "Email sending rate limit reached (10/min). Please try again shortly." },
      429
    );
  }

  const body = await c.req.json().catch(() => null);
  const parsed = sendEmailSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: "Invalid email payload.", details: parsed.error.flatten().fieldErrors },
      400
    );
  }

  try {
    const sendResult = await sendEmailWithResend(parsed.data, c.env);

    // Record sent email in Supabase under the user's RLS context
    const sb = getSupabaseRestConfig(c.env);
    const authHeader = c.req.header("Authorization");
    if (sb && authHeader) {
      const insertPromise = fetch(`${sb.baseUrl}/rest/v1/email_logs`, {
        method: "POST",
        headers: {
          apikey: sb.anonKey,
          Authorization: authHeader,
          "Content-Type": "application/json",
          Prefer: "return=minimal",
        },
        body: JSON.stringify({
          user_id: user.id,
          template_id: parsed.data.templateId ?? null,
          recipient: parsed.data.to,
          subject: parsed.data.subject,
          body_text: parsed.data.bodyText,
          body_html: parsed.data.bodyHtml ?? null,
          status: "sent",
          provider_message_id: sendResult.id,
        }),
      }).catch(() => undefined);

      try {
        c.executionCtx.waitUntil(insertPromise);
      } catch {
        // Ignore outside Workers runtime
      }
    }

    return c.json({
      success: true,
      messageId: sendResult.id,
    });
  } catch (err) {
    if (err instanceof ResendServiceError) {
      return c.json(
        { error: err.message, code: err.code },
        err.statusCode as 400 | 403 | 429 | 502 | 503
      );
    }
    throw err;
  }
});

// ---------------------------------------------------------------------------
// GET /api/templates — Paginated templates query (RLS enforced)
// ---------------------------------------------------------------------------
app.get("/api/templates", async (c) => {
  const sb = getSupabaseRestConfig(c.env);
  const authHeader = c.req.header("Authorization");
  if (!sb || !authHeader) {
    return c.json({ error: "Database is not configured." }, 503);
  }

  const parsed = paginationSchema.safeParse({
    page: c.req.query("page"),
    limit: c.req.query("limit"),
    search: c.req.query("search"),
    category: c.req.query("category"),
  });
  if (!parsed.success) {
    return c.json({ error: "Invalid query parameters." }, 400);
  }

  const { page, limit, search, category } = parsed.data;
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  const params = new URLSearchParams({
    select: "id,name,category,subject,body_text,created_at,updated_at",
    order: "updated_at.desc",
  });
  if (category && category !== "all") {
    params.set("category", `eq.${category}`);
  }
  if (search) {
    const safeSearch = search.replace(/[%,()]/g, "");
    params.set("or", `(name.ilike.*${safeSearch}*,subject.ilike.*${safeSearch}*)`);
  }

  const res = await fetch(`${sb.baseUrl}/rest/v1/email_templates?${params.toString()}`, {
    headers: {
      apikey: sb.anonKey,
      Authorization: authHeader,
      Range: `${from}-${to}`,
      Prefer: "count=exact",
    },
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    console.error(JSON.stringify({ level: "error", route: "/api/templates", status: res.status, detail: errText.slice(0, 300) }));
    return c.json({ error: "Failed to load templates." }, 502);
  }

  const contentRange = res.headers.get("Content-Range") ?? "";
  const total = Number(contentRange.split("/")[1] ?? 0);
  const items = await res.json();

  c.header("Cache-Control", "private, max-age=15");
  return c.json({ items, page, limit, total });
});

// ---------------------------------------------------------------------------
// POST /api/templates — Create template
// ---------------------------------------------------------------------------
app.post("/api/templates", async (c) => {
  const user = c.get("user");
  const sb = getSupabaseRestConfig(c.env);
  const authHeader = c.req.header("Authorization");
  if (!sb || !authHeader) {
    return c.json({ error: "Database is not configured." }, 503);
  }

  const body = await c.req.json().catch(() => null);
  const parsed = createTemplateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: "Invalid template payload.", details: parsed.error.flatten().fieldErrors },
      400
    );
  }

  const res = await fetch(`${sb.baseUrl}/rest/v1/email_templates`, {
    method: "POST",
    headers: {
      apikey: sb.anonKey,
      Authorization: authHeader,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify({
      user_id: user.id,
      name: parsed.data.name,
      category: parsed.data.category,
      subject: parsed.data.subject,
      body_text: parsed.data.bodyText,
      body_html: parsed.data.bodyHtml ?? null,
    }),
  });

  if (!res.ok) {
    return c.json({ error: "Failed to save template." }, 502);
  }

  const rows = (await res.json()) as unknown[];
  return c.json({ item: rows[0] ?? null }, 201);
});

// ---------------------------------------------------------------------------
// PUT /api/templates/:id — Update existing template (RLS enforced)
// ---------------------------------------------------------------------------
app.put("/api/templates/:id", async (c) => {
  const id = c.req.param("id");
  if (!isValidUuid(id)) {
    return c.json({ error: "Invalid template ID format." }, 400);
  }

  const sb = getSupabaseRestConfig(c.env);
  const authHeader = c.req.header("Authorization");
  if (!sb || !authHeader) {
    return c.json({ error: "Database is not configured." }, 503);
  }

  const body = await c.req.json().catch(() => null);
  const parsed = createTemplateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: "Invalid template payload.", details: parsed.error.flatten().fieldErrors },
      400
    );
  }

  const res = await fetch(`${sb.baseUrl}/rest/v1/email_templates?id=eq.${id}`, {
    method: "PATCH",
    headers: {
      apikey: sb.anonKey,
      Authorization: authHeader,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify({
      name: parsed.data.name,
      category: parsed.data.category,
      subject: parsed.data.subject,
      body_text: parsed.data.bodyText,
      body_html: parsed.data.bodyHtml ?? null,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    console.error(JSON.stringify({ level: "error", route: "PUT /api/templates/:id", status: res.status, detail: errText.slice(0, 300) }));
    return c.json({ error: "Failed to update template." }, 502);
  }

  const rows = (await res.json()) as unknown[];
  if (!rows[0]) {
    return c.json({ error: "Template not found." }, 404);
  }
  return c.json({ item: rows[0] });
});

// ---------------------------------------------------------------------------
// DELETE /api/templates/:id — Delete template (RLS enforced)
// ---------------------------------------------------------------------------
app.delete("/api/templates/:id", async (c) => {
  const id = c.req.param("id");
  if (!isValidUuid(id)) {
    return c.json({ error: "Invalid template ID format." }, 400);
  }

  const sb = getSupabaseRestConfig(c.env);
  const authHeader = c.req.header("Authorization");
  if (!sb || !authHeader) {
    return c.json({ error: "Database is not configured." }, 503);
  }

  const res = await fetch(`${sb.baseUrl}/rest/v1/email_templates?id=eq.${id}`, {
    method: "DELETE",
    headers: {
      apikey: sb.anonKey,
      Authorization: authHeader,
    },
  });

  if (!res.ok) {
    return c.json({ error: "Failed to delete template." }, 502);
  }

  return c.json({ deleted: true, id });
});

// ---------------------------------------------------------------------------
// GET /api/emails/history — Paginated sent email history (RLS enforced)
// ---------------------------------------------------------------------------
app.get("/api/emails/history", async (c) => {
  const sb = getSupabaseRestConfig(c.env);
  const authHeader = c.req.header("Authorization");
  if (!sb || !authHeader) {
    return c.json({ error: "Database is not configured." }, 503);
  }

  const parsed = paginationSchema.safeParse({
    page: c.req.query("page"),
    limit: c.req.query("limit"),
    status: c.req.query("status"),
  });
  if (!parsed.success) {
    return c.json({ error: "Invalid query parameters." }, 400);
  }

  const { page, limit, status } = parsed.data;
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  const params = new URLSearchParams({
    select: "id,recipient,subject,status,provider_message_id,created_at",
    order: "created_at.desc",
  });
  if (status && status !== "all") {
    params.set("status", `eq.${status}`);
  }

  const res = await fetch(`${sb.baseUrl}/rest/v1/email_logs?${params.toString()}`, {
    headers: {
      apikey: sb.anonKey,
      Authorization: authHeader,
      Range: `${from}-${to}`,
      Prefer: "count=exact",
    },
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    console.error(JSON.stringify({ level: "error", route: "/api/emails/history", status: res.status, detail: errText.slice(0, 300) }));
    return c.json({ error: "Failed to load email history." }, 502);
  }

  const contentRange = res.headers.get("Content-Range") ?? "";
  const total = Number(contentRange.split("/")[1] ?? 0);
  const items = await res.json();

  c.header("Cache-Control", "private, max-age=15");
  return c.json({ items, page, limit, total });
});

// ---------------------------------------------------------------------------
// GET /api/usage — User's AI usage summary for free-tier visibility
// ---------------------------------------------------------------------------
app.get("/api/usage", async (c) => {
  const sb = getSupabaseRestConfig(c.env);
  const authHeader = c.req.header("Authorization");
  if (!sb || !authHeader) {
    return c.json({ error: "Database is not configured." }, 503);
  }

  const res = await fetch(
    `${sb.baseUrl}/rest/v1/ai_usage_logs?select=prompt_tokens,output_tokens,cached,created_at&order=created_at.desc&limit=500`,
    {
      headers: {
        apikey: sb.anonKey,
        Authorization: authHeader,
      },
    }
  );

  if (!res.ok) {
    return c.json({ error: "Failed to load usage stats." }, 502);
  }

  const rows = (await res.json()) as Array<{
    prompt_tokens: number;
    output_tokens: number;
    cached: boolean;
    created_at: string;
  }>;

  const startOfUtcDay = new Date();
  startOfUtcDay.setUTCHours(0, 0, 0, 0);
  const dayStartMs = startOfUtcDay.getTime();

  const totalRequests = rows.length;
  const todayRequests = rows.filter((r) => Date.parse(r.created_at) >= dayStartMs).length;
  const cachedHits = rows.filter((r) => r.cached).length;
  const cacheHitRate = totalRequests > 0 ? Math.round((cachedHits / totalRequests) * 100) : 0;
  const promptTokens = rows.reduce((sum, r) => sum + (r.prompt_tokens || 0), 0);
  const outputTokens = rows.reduce((sum, r) => sum + (r.output_tokens || 0), 0);

  c.header("Cache-Control", "private, max-age=30");
  return c.json({
    totalRequests,
    todayRequests,
    dailySoftLimit: 250,
    cachedHits,
    cacheHitRate,
    promptTokens,
    outputTokens,
    model: (c.env.GEMINI_MODEL || "gemini-3.5-flash-lite").trim(),
  });
});

app.notFound((c) => c.json({ error: "Route not found." }, 404));

export default app;

