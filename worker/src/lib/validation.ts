import { z } from "zod";

export const aiActionSchema = z.enum(["generate", "rewrite", "subject_lines", "summarize"]);

export const aiRequestSchema = z.object({
  action: aiActionSchema,
  prompt: z.string().trim().min(5, "Prompt must be at least 5 characters.").max(4000, "Prompt is too long (max 4000 chars)."),
  tone: z.enum(["professional", "friendly", "concise", "persuasive", "formal"]).optional().default("professional"),
  context: z.string().trim().max(4000).optional(),
  bypassCache: z.boolean().optional().default(false),
});

export type AiRequestInput = z.infer<typeof aiRequestSchema>;

export const sendEmailSchema = z.object({
  to: z.string().trim().email("Please provide a valid recipient email address.").max(320),
  subject: z.string().trim().min(1, "Subject is required.").max(200, "Subject must be 200 characters or fewer."),
  bodyText: z.string().trim().min(1, "Email body is required.").max(50000, "Email body is too large."),
  bodyHtml: z.string().max(100000).optional(),
  replyTo: z.string().trim().email().optional(),
  templateId: z.string().uuid().optional(),
});

export type SendEmailInput = z.infer<typeof sendEmailSchema>;

export const createTemplateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  category: z.enum(["general", "outreach", "newsletter", "follow-up", "support", "announcement"]).default("general"),
  subject: z.string().trim().min(1).max(200),
  bodyText: z.string().trim().min(1).max(50000),
  bodyHtml: z.string().max(100000).optional(),
});

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  search: z.string().trim().max(100).optional(),
  category: z.string().trim().max(40).optional(),
  status: z.string().trim().max(20).optional(),
});

