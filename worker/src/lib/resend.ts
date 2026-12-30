import type { WorkerEnv } from "./types";
import type { SendEmailInput } from "./validation";

export interface ResendSendResult {
  id: string;
}

export class ResendServiceError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: "NOT_CONFIGURED" | "RATE_LIMITED" | "UPSTREAM_ERROR"
  ) {
    super(message);
    this.name = "ResendServiceError";
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function textToSafeHtml(text: string): string {
  const escaped = escapeHtml(text);
  const paragraphs = escaped
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 12px;line-height:1.6;color:#1f2937;">${p.replace(/\n/g, "<br/>")}</p>`)
    .join("");
  return `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:15px;">${paragraphs}</div>`;
}

/**
 * Centralized Resend API email delivery service.
 * Keeps RESEND_API_KEY strictly server-side inside Cloudflare Workers.
 */
export async function sendEmailWithResend(
  input: SendEmailInput,
  env: WorkerEnv
): Promise<ResendSendResult> {
  if (!env.RESEND_API_KEY) {
    throw new ResendServiceError(
      "Resend API key is not configured on the server.",
      503,
      "NOT_CONFIGURED"
    );
  }

  const from = (env.RESEND_FROM_EMAIL || "MailStudio <onboarding@resend.dev>").trim();

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [input.to],
      subject: input.subject,
      text: input.bodyText,
      html: input.bodyHtml || textToSafeHtml(input.bodyText),
      ...(input.replyTo ? { reply_to: input.replyTo } : {}),
    }),
  });

  if (response.status === 429) {
    throw new ResendServiceError(
      "Resend free-tier rate limit reached. Please retry shortly.",
      429,
      "RATE_LIMITED"
    );
  }

  if (!response.ok) {
    const errPayload = (await response.json().catch(() => ({}))) as { message?: string };
    const upstreamMsg = errPayload.message?.trim() ?? "";
    console.error(
      JSON.stringify({
        level: "error",
        service: "resend",
        status: response.status,
        message: upstreamMsg,
      })
    );

    if (response.status === 403 && /testing emails|verify a domain/i.test(upstreamMsg)) {
      throw new ResendServiceError(
        "Sandbox sender can only email your own verified account address. Verify a domain to send to other recipients.",
        403,
        "UPSTREAM_ERROR"
      );
    }

    if (response.status === 400 || response.status === 422) {
      throw new ResendServiceError(
        upstreamMsg || "Email details were rejected by the delivery provider.",
        400,
        "UPSTREAM_ERROR"
      );
    }

    throw new ResendServiceError(
      upstreamMsg || `Email delivery failed with upstream status ${response.status}.`,
      502,
      "UPSTREAM_ERROR"
    );
  }

  const payload = (await response.json()) as { id?: string };
  if (!payload.id) {
    throw new ResendServiceError("Email provider did not return a message ID.", 502, "UPSTREAM_ERROR");
  }

  return { id: payload.id };
}

