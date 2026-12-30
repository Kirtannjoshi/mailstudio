import { getCachedJson, putCachedJson, sha256Hex } from "./cache";
import type { WorkerEnv } from "./types";
import type { AiRequestInput } from "./validation";

const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const AI_CACHE_TTL_SECONDS = 3600; // 1 hour cache for identical prompts

export interface GeminiResult {
  text: string;
  model: string;
  cached: boolean;
  promptTokens: number;
  outputTokens: number;
}

export class GeminiServiceError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: "NOT_CONFIGURED" | "QUOTA_EXCEEDED" | "UPSTREAM_ERROR"
  ) {
    super(message);
    this.name = "GeminiServiceError";
  }
}

function buildSystemInstruction(action: AiRequestInput["action"], tone: string): string {
  switch (action) {
    case "generate":
      return `You are MailStudio, a crisp email copywriter. Write a clear, effective email in a ${tone} tone. Include a concise "Subject:" line followed by the email body. Avoid filler cliches.`;
    case "rewrite":
      return `You are MailStudio, an email editor. Rewrite the provided email text in a ${tone} tone while preserving core intent and facts. Output only the revised email.`;
    case "subject_lines":
      return `You are MailStudio, an email strategist. Generate 5 short, high-clarity email subject lines in a ${tone} tone. Return them as a simple numbered list (1-5) with no extra commentary.`;
    case "summarize":
      return `You are MailStudio, an executive email assistant. Summarize the email thread/text into concise bullet points highlighting decisions, deadlines, and action items.`;
  }
}

interface GeminiApiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
  };
  error?: {
    message?: string;
    status?: string;
  };
}

/**
 * Centralized Google Gemini API service.
 * - Server-side only (never expose GEMINI_API_KEY to the browser).
 * - Model is configurable via `GEMINI_MODEL` env var without code changes.
 * - Identical requests are cached for 1 hour via Cloudflare Edge Cache.
 * - Gracefully handles HTTP 429 quota-exceeded responses.
 */
export async function callGemini(
  input: AiRequestInput,
  env: WorkerEnv
): Promise<GeminiResult> {
  if (!env.GEMINI_API_KEY) {
    throw new GeminiServiceError(
      "Gemini API key is not configured on the server.",
      503,
      "NOT_CONFIGURED"
    );
  }

  const model = (env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim();
  const normalizedPayload = JSON.stringify({
    model,
    action: input.action,
    tone: input.tone,
    prompt: input.prompt,
    context: input.context ?? "",
  });

  const cacheHash = await sha256Hex(normalizedPayload);
  const cacheKeyUrl = `https://cache.mailstudio.internal/ai/${cacheHash}`;

  if (!input.bypassCache) {
    const cached = await getCachedJson<GeminiResult>(cacheKeyUrl);
    if (cached) {
      return { ...cached, cached: true };
    }
  }

  const systemInstruction = buildSystemInstruction(input.action, input.tone);
  const userContent = input.context
    ? `Context:\n${input.context}\n\nRequest:\n${input.prompt}`
    : input.prompt;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemInstruction }],
      },
      contents: [
        {
          role: "user",
          parts: [{ text: userContent }],
        },
      ],
      generationConfig: {
        temperature: input.action === "summarize" ? 0.2 : 0.6,
        maxOutputTokens: 1024,
      },
    }),
  });

  if (response.status === 429) {
    throw new GeminiServiceError(
      "Gemini free-tier quota exceeded. Please wait a minute and try again.",
      429,
      "QUOTA_EXCEEDED"
    );
  }

  if (!response.ok) {
    const errBody = (await response.json().catch(() => ({}))) as GeminiApiResponse;
    const upstreamMsg = errBody.error?.message?.trim() ?? "";
    console.error(
      JSON.stringify({
        level: "error",
        service: "gemini",
        model,
        status: response.status,
        message: upstreamMsg,
      })
    );
    throw new GeminiServiceError(
      upstreamMsg || `Gemini API request failed with status ${response.status}.`,
      502,
      "UPSTREAM_ERROR"
    );
  }

  const data = (await response.json()) as GeminiApiResponse;
  const text =
    data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? "")
      .join("")
      .trim() ?? "";

  if (!text) {
    throw new GeminiServiceError(
      "Gemini returned an empty response. Please refine your prompt and try again.",
      502,
      "UPSTREAM_ERROR"
    );
  }

  const result: GeminiResult = {
    text,
    model,
    cached: false,
    promptTokens: data.usageMetadata?.promptTokenCount ?? 0,
    outputTokens: data.usageMetadata?.candidatesTokenCount ?? 0,
  };

  await putCachedJson(cacheKeyUrl, result, AI_CACHE_TTL_SECONDS);
  return result;
}

