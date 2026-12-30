import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../index";
import { callGemini } from "../lib/gemini";
import { checkRateLimit, resetRateLimitBuckets } from "../lib/rateLimit";
import { sendEmailWithResend } from "../lib/resend";
import type { WorkerEnv } from "../lib/types";

const baseEnv: WorkerEnv = {
  GEMINI_API_KEY: "test-gemini-key",
  GEMINI_MODEL: "gemini-3.5-flash-lite",
  RESEND_API_KEY: "re_test_key",
  RESEND_FROM_EMAIL: "MailStudio <onboarding@resend.dev>",
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_ANON_KEY: "test-anon-key",
  ALLOWED_ORIGINS: "http://localhost:5173,https://mailstudio.pages.dev",
};

describe("MailStudio Worker API", () => {
  beforeEach(() => {
    resetRateLimitBuckets();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns ok from /api/health without exposing secret values", async () => {
    const res = await app.request("/api/health", {}, baseEnv);
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.status).toBe("ok");
    expect(JSON.stringify(body)).not.toContain("test-gemini-key");
    expect(JSON.stringify(body)).not.toContain("re_test_key");
    expect(res.headers.get("Cache-Control")).toContain("max-age=30");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it("allows configured CORS origin and blocks unknown origins", async () => {
    const allowed = await app.request(
      "/api/health",
      { headers: { Origin: "https://mailstudio.pages.dev" } },
      baseEnv
    );
    expect(allowed.headers.get("Access-Control-Allow-Origin")).toBe("https://mailstudio.pages.dev");

    const blocked = await app.request(
      "/api/health",
      { headers: { Origin: "https://evil.example.com" } },
      baseEnv
    );
    expect(blocked.headers.get("Access-Control-Allow-Origin")).toBeFalsy();
  });

  it("rejects unauthenticated requests to protected routes with 401", async () => {
    const res = await app.request(
      "/api/ai/generate",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "generate", prompt: "Write a hello email" }),
      },
      baseEnv
    );
    expect(res.status).toBe(401);
  });

  it("validates AI payload and returns 400 for short prompt", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ id: "user-123", email: "dev@example.com" }), { status: 200 })
    );

    const res = await app.request(
      "/api/ai/generate",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({ action: "generate", prompt: "hi" }),
      },
      baseEnv
    );
    expect(res.status).toBe(400);
  });

  it("enforces fixed-window rate limit accurately", () => {
    const r1 = checkRateLimit("k1", 2, 60_000, 1000);
    const r2 = checkRateLimit("k1", 2, 60_000, 2000);
    const r3 = checkRateLimit("k1", 2, 60_000, 3000);
    expect(r1.allowed).toBe(true);
    expect(r2.allowed).toBe(true);
    expect(r3.allowed).toBe(false);
    expect(r3.retryAfterSeconds).toBeGreaterThan(0);

    // Resets after window expires
    const r4 = checkRateLimit("k1", 2, 60_000, 62_000);
    expect(r4.allowed).toBe(true);
  });

  it("returns generated text & usage from Gemini service", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: "Subject: Quick Hello\n\nHi there!" }] } }],
          usageMetadata: { promptTokenCount: 18, candidatesTokenCount: 14 },
        }),
        { status: 200 }
      )
    );

    const result = await callGemini(
      { action: "generate", prompt: "Write a short hello email", tone: "friendly", bypassCache: true },
      baseEnv
    );
    expect(result.text).toContain("Subject: Quick Hello");
    expect(result.model).toBe("gemini-3.5-flash-lite");
    expect(result.promptTokens).toBe(18);
    expect(result.outputTokens).toBe(14);
  });

  it("maps Gemini HTTP 429 to QUOTA_EXCEEDED error", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response("rate limited", { status: 429 }));

    await expect(
      callGemini(
        { action: "generate", prompt: "Write a follow up email", tone: "professional", bypassCache: true },
        baseEnv
      )
    ).rejects.toMatchObject({
      statusCode: 429,
      code: "QUOTA_EXCEEDED",
    });
  });

  it("sends email via Resend and escapes plain text safely", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ id: "msg_abc123" }), { status: 200 })
    );

    const result = await sendEmailWithResend(
      {
        to: "recipient@example.com",
        subject: "Welcome",
        bodyText: "Hello <script>alert(1)</script>\n\nThanks!",
      },
      baseEnv
    );

    expect(result.id).toBe("msg_abc123");
    const sentBody = JSON.parse(String(fetchSpy.mock.calls[0][1]?.body)) as { html: string };
    expect(sentBody.html).not.toContain("<script>");
    expect(sentBody.html).toContain("&lt;script&gt;");
  });
});

