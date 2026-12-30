import { useEffect, useState, type FormEvent } from "react";
import { BookmarkPlus, Loader2, PenLine, RotateCcw, Send, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { ApiError, mailApi } from "../lib/api";
import type { AiAction, AiTone, EmailTemplate, TemplateCategory } from "../lib/types";

interface ComposerProps {
  initialTemplate?: EmailTemplate | null;
  onTemplateApplied?: () => void;
}

const ASSISTANT_ACTIONS: Array<{ id: AiAction; label: string }> = [
  { id: "generate", label: "Draft" },
  { id: "rewrite", label: "Rewrite" },
  { id: "subject_lines", label: "Subjects" },
  { id: "summarize", label: "Shorten" },
];

const TONES: AiTone[] = ["professional", "friendly", "concise", "persuasive", "formal"];

export function Composer({ initialTemplate, onTemplateApplied }: ComposerProps) {
  const { session } = useAuth();
  const { showToast } = useToast();
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [templateId, setTemplateId] = useState<string | undefined>(undefined);

  // Polished inline "Help me write" assistant
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [aiAction, setAiAction] = useState<AiAction>("generate");
  const [aiTone, setAiTone] = useState<AiTone>(() => {
    const saved = localStorage.getItem("mailstudio_default_tone") as AiTone | null;
    return saved && TONES.includes(saved) ? saved : "professional";
  });
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiOutput, setAiOutput] = useState("");
  const [aiLoading, setAiLoading] = useState(false);

  // Save template state
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [templateCategory, setTemplateCategory] = useState<TemplateCategory>("general");

  // Sending status
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (initialTemplate) {
      setSubject(initialTemplate.subject);
      setBody(initialTemplate.body_text);
      setTemplateId(initialTemplate.id);
      onTemplateApplied?.();
    }
  }, [initialTemplate, onTemplateApplied]);

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    if (!session?.access_token) {
      showToast("Sign in to send emails", "error");
      return;
    }
    if (!to.trim() || !subject.trim() || !body.trim()) {
      showToast("Recipient, subject, and message are required", "error");
      return;
    }

    setSending(true);
    try {
      await mailApi.sendEmail(session.access_token, {
        to: to.trim(),
        subject: subject.trim(),
        bodyText: body.trim(),
        templateId,
      });

      showToast(`Sent to ${to.trim()}`);
      setTo("");
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "Could not send message", "error");
    } finally {
      setSending(false);
    }
  }

  async function handleGenerate() {
    if (!session?.access_token) return;
    const effectivePrompt =
      aiAction === "rewrite" && !aiPrompt.trim() ? body.trim() : aiPrompt.trim();

    if (effectivePrompt.length < 5) {
      showToast("Add at least 5 characters to describe what to write", "error");
      return;
    }

    setAiLoading(true);
    try {
      const res = await mailApi.generateWithAi(session.access_token, {
        action: aiAction,
        prompt: effectivePrompt,
        tone: aiTone,
        context: body.trim() ? body.trim().slice(0, 3500) : undefined,
      });

      setAiOutput(res.text);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "Unable to generate right now", "error");
    } finally {
      setAiLoading(false);
    }
  }

  function applyOutput() {
    if (!aiOutput.trim()) return;
    const subjectMatch = aiOutput.match(/^Subject:\s*(.+)$/im);
    if (subjectMatch && aiAction === "generate") {
      setSubject(subjectMatch[1].trim());
      setBody(aiOutput.replace(/^Subject:\s*.+\n?/im, "").trim());
    } else if (aiAction === "subject_lines") {
      const firstLine = aiOutput
        .split("\n")[0]
        ?.replace(/^\d+\.\s*/, "")
        .trim();
      if (firstLine) setSubject(firstLine);
    } else {
      setBody(aiOutput.trim());
    }
    setAiOutput("");
    setAiPrompt("");
    setAssistantOpen(false);
    showToast("Inserted into draft");
  }

  async function handleSaveTemplate() {
    if (!session?.access_token) return;
    if (!templateName.trim() || !subject.trim() || !body.trim()) {
      showToast("Name, subject, and message are required", "error");
      return;
    }

    try {
      const created = await mailApi.createTemplate(session.access_token, {
        name: templateName.trim(),
        category: templateCategory,
        subject: subject.trim(),
        bodyText: body.trim(),
      });
      setSavingTemplate(false);
      setTemplateName("");
      showToast(`Saved "${created.name}"`);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "Could not save template", "error");
    }
  }

  return (
    <div className="max-w-4xl">
      {/* Clean header */}
      <div className="mb-5 flex items-center justify-between gap-3 border-b border-[#171717]/8 pb-4">
        <h1 className="text-[26px] font-medium leading-none tracking-[-0.01em] text-[#171717]">
          Compose
        </h1>
        <button
          type="button"
          onClick={() => setSavingTemplate((prev) => !prev)}
          className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#171717]/10 bg-white px-3.5 text-[13px] font-medium text-[#171717] transition-colors hover:bg-[#f4f4f5]"
        >
          <BookmarkPlus className="h-4 w-4 text-[#525252]" strokeWidth={1.5} />
          <span className="hidden sm:inline">Save template</span>
          <span className="sm:hidden">Save</span>
        </button>
      </div>

      {savingTemplate && (
        <div className="mb-4 flex flex-col gap-3 rounded-xl border border-[#171717]/8 bg-white p-4 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label className="mb-1 block text-[12px] text-[#525252]">Template name</label>
            <input
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
              placeholder="Monthly update"
              className="h-9 w-full rounded-lg border border-[#171717]/12 bg-white px-3 text-[14px] text-[#171717] focus:border-[#1d4ed8] focus:outline-none"
            />
          </div>
          <select
            value={templateCategory}
            onChange={(e) => setTemplateCategory(e.target.value as TemplateCategory)}
            className="h-9 rounded-lg border border-[#171717]/12 bg-white px-3 text-[13px] text-[#171717] focus:border-[#1d4ed8] focus:outline-none sm:w-40"
          >
            <option value="general">General</option>
            <option value="outreach">Outreach</option>
            <option value="newsletter">Newsletter</option>
            <option value="follow-up">Follow-up</option>
            <option value="support">Support</option>
            <option value="announcement">Announcement</option>
          </select>
          <button
            type="button"
            onClick={() => void handleSaveTemplate()}
            className="h-9 rounded-lg bg-[#171717] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#262626]"
          >
            Save
          </button>
        </div>
      )}

      {/* Focused writing sheet */}
      <form
        onSubmit={handleSend}
        className="rounded-xl border border-[#171717]/8 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
      >
        <div className="divide-y divide-[#171717]/8">
          <div className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
            <label className="w-14 shrink-0 text-[13px] text-[#737373]" htmlFor="compose-to">
              To
            </label>
            <input
              id="compose-to"
              type="email"
              required
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="recipient@company.com"
              className="h-9 flex-1 bg-transparent text-[14px] text-[#171717] placeholder:text-[#737373]/60 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
            <label className="w-14 shrink-0 text-[13px] text-[#737373]" htmlFor="compose-subject">
              Subject
            </label>
            <input
              id="compose-subject"
              type="text"
              required
              maxLength={200}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject"
              className="h-9 flex-1 bg-transparent text-[14px] font-medium text-[#171717] placeholder:font-normal placeholder:text-[#737373]/60 focus:outline-none"
            />
          </div>

          <div className="px-4 py-4 sm:px-5">
            <label className="sr-only" htmlFor="compose-body">
              Message
            </label>
            <textarea
              id="compose-body"
              rows={11}
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write your email"
              className="w-full resize-y bg-transparent text-[14px] leading-6 text-[#171717] placeholder:text-[#737373]/60 focus:outline-none"
            />

            {/* Polished inline "Help me write" card */}
            {assistantOpen && (
              <div className="mt-3 rounded-xl border border-[#171717]/10 bg-[#fafafa] p-4 animate-page-enter">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <PenLine className="h-4 w-4 text-[#1d4ed8]" strokeWidth={1.5} />
                    <span className="text-[13px] font-medium text-[#171717]">Help me write</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAssistantOpen(false)}
                    className="flex h-7 w-7 items-center justify-center rounded-md text-[#737373] transition-colors hover:bg-[#f4f4f5] hover:text-[#171717]"
                    aria-label="Close assistant"
                  >
                    <X className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                </div>

                {/* Actions & tone bar */}
                <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="inline-flex flex-wrap gap-1 rounded-lg border border-[#171717]/10 bg-[#f4f4f5] p-1">
                    {ASSISTANT_ACTIONS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setAiAction(item.id)}
                        className={`h-7 rounded-md px-2.5 text-[12px] font-medium transition-colors ${
                          aiAction === item.id
                            ? "bg-white text-[#171717]"
                            : "text-[#525252] hover:text-[#171717]"
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>

                  <select
                    aria-label="Tone"
                    value={aiTone}
                    onChange={(e) => setAiTone(e.target.value as AiTone)}
                    className="h-9 rounded-lg border border-[#171717]/12 bg-white px-3 text-[13px] text-[#171717] focus:border-[#1d4ed8] focus:outline-none sm:h-8 sm:w-36 sm:text-[12px]"
                  >
                    {TONES.map((t) => (
                      <option key={t} value={t}>
                        {t.charAt(0).toUpperCase() + t.slice(1)}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Prompt textarea */}
                <textarea
                  rows={2}
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                      e.preventDefault();
                      void handleGenerate();
                    }
                  }}
                  placeholder={
                    aiAction === "rewrite"
                      ? "Optional direction, e.g. make this shorter and warmer"
                      : "Example: Follow up on last Tuesday's product demo and suggest a Friday call"
                  }
                  className="w-full resize-none rounded-lg border border-[#171717]/12 bg-white px-3 py-2 text-[13px] leading-5 text-[#171717] placeholder:text-[#737373]/70 focus:border-[#1d4ed8] focus:outline-none"
                />

                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <span className="hidden text-[11px] text-[#737373] sm:inline">
                    Ctrl + Enter to generate
                  </span>
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={() => void handleGenerate()}
                    className="ml-auto inline-flex h-8 items-center justify-center gap-2 rounded-lg bg-[#1d4ed8] px-3.5 text-[12px] font-medium text-white transition-colors hover:bg-[#1e40af] disabled:opacity-60"
                  >
                    {aiLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />}
                    {aiLoading ? "Writing" : "Generate"}
                  </button>
                </div>

                {aiOutput && (
                  <div className="mt-3 rounded-lg border border-[#171717]/10 bg-white p-3.5">
                    <pre className="max-h-52 overflow-y-auto whitespace-pre-wrap font-sans text-[13px] leading-6 text-[#171717]">
                      {aiOutput}
                    </pre>
                    <div className="mt-3 flex items-center justify-between border-t border-[#171717]/8 pt-2.5">
                      <button
                        type="button"
                        disabled={aiLoading}
                        onClick={() => void handleGenerate()}
                        className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[12px] text-[#525252] transition-colors hover:bg-[#f4f4f5] hover:text-[#171717]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
                        Retry
                      </button>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setAiOutput("")}
                          className="h-7 rounded-md px-2.5 text-[12px] text-[#525252] transition-colors hover:bg-[#f4f4f5]"
                        >
                          Discard
                        </button>
                        <button
                          type="button"
                          onClick={applyOutput}
                          className="h-7 rounded-md bg-[#171717] px-3 text-[12px] font-medium text-white transition-colors hover:bg-[#262626]"
                        >
                          Insert
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Bottom editor toolbar */}
        <div className="flex items-center justify-between gap-2 border-t border-[#171717]/8 px-4 py-3 sm:px-5">
          <button
            type="button"
            onClick={() => setAssistantOpen((v) => !v)}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-medium transition-colors ${
              assistantOpen
                ? "border-[#1d4ed8]/30 bg-[#1d4ed8]/8 text-[#1d4ed8]"
                : "border-[#171717]/10 bg-white text-[#171717] hover:bg-[#f4f4f5]"
            }`}
          >
            <PenLine className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Help me write</span>
          </button>

          <button
            type="submit"
            disabled={sending}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#171717] px-4 text-[13px] font-medium text-white transition-[background-color,transform] duration-150 hover:bg-[#262626] active:scale-[0.98] disabled:opacity-60"
          >
            {sending ? (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
            ) : (
              <Send className="h-4 w-4" strokeWidth={1.5} />
            )}
            {sending ? "Sending" : "Send"}
          </button>
        </div>
      </form>
    </div>
  );
}
