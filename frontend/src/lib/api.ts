import { appConfig } from "./config";
import type {
  AiAction,
  AiGenerateResponse,
  AiTone,
  EmailLog,
  EmailTemplate,
  HealthResponse,
  PaginatedResponse,
  TemplateCategory,
  UsageSummary,
} from "./types";

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const getCache = new Map<string, CacheEntry<unknown>>();
const inFlightRequests = new Map<string, Promise<unknown>>();

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly retryAfter?: string | null
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function invalidateApiCache(prefix?: string): void {
  if (!prefix) {
    getCache.clear();
    return;
  }
  for (const key of getCache.keys()) {
    if (key.startsWith(prefix)) {
      getCache.delete(key);
    }
  }
}

async function cachedGet<T>(path: string, accessToken: string | null, ttlMs: number): Promise<T> {
  const cacheKey = `${path}::${accessToken ? "auth" : "anon"}`;
  const cached = getCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value as T;
  }

  const existing = inFlightRequests.get(cacheKey);
  if (existing) {
    return existing as Promise<T>;
  }

  const promise = (async () => {
    const res = await fetch(`${appConfig.apiBaseUrl}${path}`, {
      method: "GET",
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    });

    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      throw new ApiError(
        errBody.error || `Request failed (${res.status})`,
        res.status,
        res.headers.get("Retry-After")
      );
    }

    const data = (await res.json()) as T;
    getCache.set(cacheKey, { value: data, expiresAt: Date.now() + ttlMs });
    return data;
  })().finally(() => {
    inFlightRequests.delete(cacheKey);
  });

  inFlightRequests.set(cacheKey, promise);
  return promise;
}

async function postJson<T>(path: string, body: unknown, accessToken: string | null): Promise<T> {
  const res = await fetch(`${appConfig.apiBaseUrl}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(
      errBody.error || `Request failed (${res.status})`,
      res.status,
      res.headers.get("Retry-After")
    );
  }

  return (await res.json()) as T;
}

export const mailApi = {
  getHealth: () => cachedGet<HealthResponse>("/api/health", null, 30_000),

  getTemplates: (
    accessToken: string,
    params: { page: number; limit: number; search?: string; category?: string }
  ) => {
    const qs = new URLSearchParams({
      page: String(params.page),
      limit: String(params.limit),
    });
    if (params.search) qs.set("search", params.search);
    if (params.category && params.category !== "all") qs.set("category", params.category);
    return cachedGet<PaginatedResponse<EmailTemplate>>(
      `/api/templates?${qs.toString()}`,
      accessToken,
      15_000
    );
  },

  createTemplate: async (
    accessToken: string,
    payload: { name: string; category: TemplateCategory; subject: string; bodyText: string }
  ) => {
    const data = await postJson<{ item: EmailTemplate }>("/api/templates", payload, accessToken);
    invalidateApiCache("/api/templates");
    return data.item;
  },

  updateTemplate: async (
    accessToken: string,
    id: string,
    payload: { name: string; category: TemplateCategory; subject: string; bodyText: string }
  ) => {
    const res = await fetch(`${appConfig.apiBaseUrl}/api/templates/${id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      throw new ApiError(errBody.error || `Update failed (${res.status})`, res.status);
    }
    const data = (await res.json()) as { item: EmailTemplate };
    invalidateApiCache("/api/templates");
    return data.item;
  },

  deleteTemplate: async (accessToken: string, id: string) => {
    const res = await fetch(`${appConfig.apiBaseUrl}/api/templates/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      throw new ApiError(errBody.error || `Delete failed (${res.status})`, res.status);
    }
    invalidateApiCache("/api/templates");
  },

  getHistory: (
    accessToken: string,
    params: { page: number; limit: number; status?: string }
  ) => {
    const qs = new URLSearchParams({
      page: String(params.page),
      limit: String(params.limit),
    });
    if (params.status && params.status !== "all") qs.set("status", params.status);
    return cachedGet<PaginatedResponse<EmailLog>>(
      `/api/emails/history?${qs.toString()}`,
      accessToken,
      15_000
    );
  },

  sendEmail: async (
    accessToken: string,
    payload: { to: string; subject: string; bodyText: string; templateId?: string }
  ) => {
    const data = await postJson<{ success: boolean; messageId: string }>(
      "/api/emails/send",
      payload,
      accessToken
    );
    invalidateApiCache("/api/emails/history");
    return data;
  },

  generateWithAi: async (
    accessToken: string,
    payload: { action: AiAction; prompt: string; tone: AiTone; context?: string }
  ) => {
    const data = await postJson<AiGenerateResponse>("/api/ai/generate", payload, accessToken);
    invalidateApiCache("/api/usage");
    return data;
  },

  getUsage: (accessToken: string) => cachedGet<UsageSummary>("/api/usage", accessToken, 30_000),
};

