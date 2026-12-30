export type TemplateCategory =
  | "general"
  | "outreach"
  | "newsletter"
  | "follow-up"
  | "support"
  | "announcement";

export interface EmailTemplate {
  id: string;
  name: string;
  category: TemplateCategory;
  subject: string;
  body_text: string;
  created_at: string;
  updated_at: string;
}

export interface EmailLog {
  id: string;
  recipient: string;
  subject: string;
  status: "draft" | "queued" | "sent" | "failed";
  provider_message_id?: string | null;
  created_at: string;
}

export type AiAction = "generate" | "rewrite" | "subject_lines" | "summarize";
export type AiTone = "professional" | "friendly" | "concise" | "persuasive" | "formal";

export interface AiGenerateResponse {
  text: string;
  model: string;
  cached: boolean;
  usage: {
    promptTokens: number;
    outputTokens: number;
  };
}

export interface PaginatedResponse<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
}

export interface UsageSummary {
  totalRequests: number;
  todayRequests: number;
  dailySoftLimit: number;
  cachedHits: number;
  cacheHitRate: number;
  promptTokens: number;
  outputTokens: number;
  model: string;
}

export interface HealthResponse {
  status: string;
  service: string;
  timestamp: string;
  features: {
    supabaseConfigured: boolean;
    geminiConfigured: boolean;
    geminiModel: string;
    resendConfigured: boolean;
  };
}

