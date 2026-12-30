import type { TemplateCategory } from "./types";

const PLACEHOLDER_REGEX = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

export const COMMON_PLACEHOLDERS = [
  "first_name",
  "company_name",
  "plan_name",
  "action_url",
  "amount",
  "date",
];

export const DEFAULT_SAMPLE_VALUES: Record<string, string> = {
  first_name: "Maya",
  last_name: "Patel",
  company_name: "Northstar",
  plan_name: "Pro",
  action_url: "https://example.com/get-started",
  reset_link: "https://example.com/reset-password",
  amount: "$29.00",
  date: "January 15, 2027",
  days_inactive: "14",
  milestone: "100 emails sent",
};

/**
 * Extracts unique {{placeholder}} variable names from subject + body.
 */
export function extractPlaceholders(...texts: string[]): string[] {
  const found = new Set<string>();
  for (const text of texts) {
    let match: RegExpExecArray | null;
    const regex = new RegExp(PLACEHOLDER_REGEX.source, "g");
    while ((match = regex.exec(text)) !== null) {
      found.add(match[1]);
    }
  }
  return Array.from(found);
}

/**
 * Replaces {{variable}} placeholders with sample values for live preview or test sending.
 */
export function renderWithValues(text: string, values: Record<string, string>): string {
  return text.replace(PLACEHOLDER_REGEX, (_full, key: string) => {
    const val = values[key];
    return val !== undefined && val !== "" ? val : `{{${key}}}`;
  });
}

const ARCHIVED_KEY = "mailstudio_archived_template_ids";

export function getArchivedTemplateIds(): string[] {
  try {
    const raw = localStorage.getItem(ARCHIVED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function setArchivedTemplateIds(ids: string[]): void {
  try {
    localStorage.setItem(ARCHIVED_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage errors
  }
}

export interface StarterTemplate {
  key: string;
  name: string;
  category: TemplateCategory;
  subject: string;
  bodyText: string;
}

export const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    key: "welcome",
    name: "Welcome email",
    category: "general",
    subject: "Welcome to {{company_name}}, {{first_name}}",
    bodyText:
      "Hi {{first_name}},\n\nWelcome to {{company_name}}. Your {{plan_name}} workspace is ready.\n\nTo get started, finish setting up your profile and send your first message:\n{{action_url}}\n\nReply anytime if you need a hand.\n\nBest,\nThe {{company_name}} Team",
  },
  {
    key: "password-reset",
    name: "Password reset",
    category: "support",
    subject: "Reset your {{company_name}} password",
    bodyText:
      "Hi {{first_name}},\n\nWe received a request to reset the password for your {{company_name}} account.\n\nUse the link below to choose a new password:\n{{reset_link}}\n\nIf you did not request this, you can safely ignore this email.\n\nThanks,\nSupport Team",
  },
  {
    key: "billing-receipt",
    name: "Billing notification",
    category: "announcement",
    subject: "Receipt for your {{plan_name}} plan ({{amount}})",
    bodyText:
      "Hi {{first_name}},\n\nThanks for staying with {{company_name}}. Your payment of {{amount}} for the {{plan_name}} plan was processed on {{date}}.\n\nView your billing details here:\n{{action_url}}\n\nBest,\nBilling Team",
  },
  {
    key: "milestone",
    name: "Milestone celebration",
    category: "newsletter",
    subject: "You reached {{milestone}}",
    bodyText:
      "Hi {{first_name}},\n\nQuick note to celebrate a milestone — your team just crossed {{milestone}} on {{company_name}}.\n\nSee what your workspace has accomplished so far:\n{{action_url}}\n\nKeep up the great work,\nThe {{company_name}} Team",
  },
  {
    key: "reengagement",
    name: "Re-engagement nudge",
    category: "outreach",
    subject: "Still want to wrap this up, {{first_name}}?",
    bodyText:
      "Hi {{first_name}},\n\nIt has been about {{days_inactive}} days since you last checked in on {{company_name}}. Your drafts and templates are right where you left them.\n\nPick up where you stopped:\n{{action_url}}\n\nLet us know if anything got in the way.\n\nBest,\nThe {{company_name}} Team",
  },
  {
    key: "follow-up",
    name: "Reminder & follow-up",
    category: "follow-up",
    subject: "Reminder: quick check-in for {{company_name}}",
    bodyText:
      "Hi {{first_name}},\n\nJust a quick reminder ahead of {{date}}. Let us know if you have any questions or want us to adjust anything on your {{plan_name}} setup.\n\nReview details:\n{{action_url}}\n\nBest,\nTeam",
  },
];

