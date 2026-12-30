import { useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
  Copy,
  Loader2,
  Monitor,
  PenLine,
  Save,
  Send,
  Smartphone,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { ApiError, mailApi } from "../lib/api";
import {
  COMMON_PLACEHOLDERS,
  DEFAULT_SAMPLE_VALUES,
  extractPlaceholders,
  renderWithValues,
} from "../lib/templateUtils";
import type { AiAction, AiTone, EmailTemplate, TemplateCategory } from "../lib/types";

interface TemplateEditorProps {
  template: EmailTemplate | null;
  onBack: () => void;
  onSaved: (saved: EmailTemplate) => void;
}

const CATEGORIES: Array<{ id: TemplateCategory; label: string }> = [
  { id: "general", label: "General" },
  { id: "outreach", label: "Outreach" },
  { id: "newsletter", label: "Newsletter" },
  { id: "follow-up", label: "Follow-up" },
  { id: "support", label: "Support" },
  { id: "announcement", label: "Announcement" },
];

const AI_ACTIONS: Array<{ id: AiAction; label: string }> = [
  { id: "generate", label: "Draft" },
  { id: "rewrite", label: "Improve" },
  { id: "subject_lines", label: "Subjects" },
  { id: "summarize", label: "Shorten" },
];

const TONES: AiTone[] = ["professional", "friendly", "concise", "persuasive", "formal"];

export function TemplateEditor({ template, onBack, onSaved }: TemplateEditorProps) {
  const { session, user } = useAuth();
  const { showToast } = useToast();
  const [name, setName] = useState(template?.name ?? "");
  const [category, setCategory] = useState<TemplateCategory>(template?.category ?? "general");
  const [subject, setSubject] = useState(template?.subject ?? "");
  const [body, setBody] = useState(template?.body_text ?? "");

  // Dynamic placeholders & sample preview values
  const [sampleValues, setSampleValues] = useState<Record<string, string>>(DEFAULT_SAMPLE_VALUES);
  const detectedVars = useMemo(() => extractPlaceholders(subject, body), [subject, body]);

  // Preview state
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "mobile">("desktop");
  const renderedSubject = useMemo(
    () => renderWithValues(subject, sampleValues),
    [subject, sampleValues]
  );
  const renderedBody = useMemo(
    () => renderWithValues(body, sampleValues),
    [body, sampleValues]
  );

  // Test email state
  const [testEmail, setTestEmail] = useState(user?.email ?? "");
  const [sendingTest, setSendingTest] = useState(false);

  // Assistant state
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [aiAction, setAiAction] = useState<AiAction>("rewrite");
  const [aiTone, setAiTone] = useState<AiTone>(() => {
    const saved = localStorage.getItem("mailstudio_default_tone") as AiTone | null;
    return saved && TONES.includes(saved) ? saved : "professional";
  });
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiOutput, setAiOutput] = useState("");
  const [aiLoading, setAiLoading] = useState(false);

  // Saving & feedback
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  function insertPlaceholder(token: string) {
    const snippet = `{{${token}}}`;
    setBody((prev) => (prev ? `${prev} ${snippet}` : snippet));
  }

  async function handleSave() {
    setNotice(null);
    if (!session?.access_token) {
      showToast("Sign in to save templates", "error");
      return;
    }
    if (!name.trim() || !subject.trim() || !body.trim()) {
      showToast("Name, subject, and message body are required", "error");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        category,
        subject: subject.trim(),
        bodyText: body.trim(),
      };
      const saved = template?.id
        ? await mailApi.updateTemplate(session.access_token, template.id, payload)
        : await mailApi.createTemplate(session.access_token, payload);

      showToast("Template saved");
      onSaved(saved);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "Could not save template", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDuplicate() {
    if (!session?.access_token || !name.trim() || !subject.trim() || !body.trim()) return;
    setSaving(true);
    setNotice(null);
    try {
      const copy = await mailApi.createTemplate(session.access_token, {
        name: `${name.trim()} (Copy)`.slice(0, 120),
        category,
        subject: subject.trim(),
        bodyText: body.trim(),
      });
      showToast(`Duplicated as "${copy.name}"`);
      onSaved(copy);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "Could not duplicate template", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleSendTest() {
    setNotice(null);
    if (!session?.access_token) {
      showToast("Sign in to send a test email", "error");
      return;
    }
    if (!testEmail.trim()) {
      showToast("Enter a recipient email address for the test", "error");
      return;
    }
    if (!renderedSubject.trim() || !renderedBody.trim()) {
      showToast("Add a subject and message before sending a test", "error");
      return;
    }

    setSendingTest(true);
    try {
      await mailApi.sendEmail(session.access_token, {
        to: testEmail.trim(),
        subject: `[Test] ${renderedSubject.trim()}`.slice(0, 200),
        bodyText: renderedBody.trim(),
        templateId: template?.id,
      });
      showToast(`Test email sent to ${testEmail.trim()}`);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "Could not send test email", "error");
    } finally {
      setSendingTest(false);
    }
  }

  async function handleGenerate() {
    setNotice(null);
    if (!session?.access_token) return;
    const effectivePrompt =
      aiAction === "rewrite" && !aiPrompt.trim()
        ? "Improve clarity while keeping every {{placeholder}} intact"
        : aiPrompt.trim() || body.trim();

    if (effectivePrompt.length < 5) {
      setNotice({ type: "error", text: "Add a short instruction of at least 5 characters" });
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
      setNotice({
        type: "error",
        text: err instanceof ApiError ? err.message : "Unable to generate suggestion right now",
      });
    } finally {
      setAiLoading(false);
    }
  }

  function applySuggestion() {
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
  }

  return (
    <div>
      {/* Top action bar */}
      <div className="mb-6 flex flex-col gap-3 border-b border-[#171717]/8 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#171717]/10 bg-white text-[#525252] transition-colors hover:bg-[#f4f4f5] hover:text-[#171717]"
            aria-label="Back to templates"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
          </button>
          <div>
            <h1 className="text-[22px] font-medium leading-tight tracking-[-0.01em] text-[#171717]">
              {template ? template.name : "New template"}
            </h1>
            <p className="mt-0.5 text-[13px] text-[#737373]">
              Edit content, test dynamic variables, and preview before sending
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAssistantOpen((v) => !v)}
            className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-[13px] font-medium transition-colors ${
              assistantOpen
                ? "border-[#1d4ed8]/30 bg-[#1d4ed8]/8 text-[#1d4ed8]"
                : "border-[#171717]/10 bg-white text-[#171717] hover:bg-[#f4f4f5]"
            }`}
          >
            <PenLine className="h-3.5 w-3.5" strokeWidth={1.5} />
            Assistant
          </button>
          {template && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleDuplicate()}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#171717]/10 bg-white px-3 text-[13px] font-medium text-[#171717] transition-colors hover:bg-[#f4f4f5] disabled:opacity-60"
            >
              <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
              Duplicate
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#171717] px-4 text-[13px] font-medium text-white transition-[background-color,transform] duration-150 hover:bg-[#262626] active:scale-[0.98] disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
            ) : (
              <Save className="h-4 w-4" strokeWidth={1.5} />
            )}
            {saving ? "Saving" : "Save"}
          </button>
        </div>
      </div>

      {notice && (
        <div
          role={notice.type === "error" ? "alert" : "status"}
          className={`mb-5 flex items-center gap-2 rounded-lg border px-4 py-3 text-[13px] ${
            notice.type === "success"
              ? "border-[#16a34a]/20 bg-[#16a34a]/5 text-[#15803d]"
              : "border-[#dc2626]/20 bg-[#dc2626]/5 text-[#dc2626]"
          }`}
        >
          {notice.type === "success" && <Check className="h-4 w-4 shrink-0" strokeWidth={1.5} />}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Split Editor + Live Preview */}
      <div className="grid gap-6 xl:grid-cols-12">
        {/* Left: Content editor + variables + optional assistant */}
        <div className="space-y-5 xl:col-span-6">
          <div className="rounded-xl border border-[#171717]/8 bg-white p-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-[12px] font-medium text-[#525252]">
                  Template name
                </label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Welcome email"
                  className="h-9 w-full rounded-lg border border-[#171717]/12 bg-white px-3 text-[14px] text-[#171717] placeholder:text-[#737373]/70 focus:border-[#1d4ed8] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-[#525252]">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as TemplateCategory)}
                  className="h-9 w-full rounded-lg border border-[#171717]/12 bg-white px-3 text-[14px] text-[#171717] focus:border-[#1d4ed8] focus:outline-none"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[12px] font-medium text-[#525252]">
                Subject line
              </label>
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Welcome to {{company_name}}, {{first_name}}"
                maxLength={200}
                className="h-9 w-full rounded-lg border border-[#171717]/12 bg-white px-3 text-[14px] font-medium text-[#171717] placeholder:font-normal placeholder:text-[#737373]/70 focus:border-[#1d4ed8] focus:outline-none"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-[12px] font-medium text-[#525252]">
                  Message body
                </label>
                <span className="font-mono text-[11px] tabular-nums text-[#737373]">
                  {body.length} chars
                </span>
              </div>
              <textarea
                rows={11}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={"Hi {{first_name}},\n\nWrite your email content here..."}
                className="w-full resize-y rounded-lg border border-[#171717]/12 bg-white px-3 py-2.5 text-[14px] leading-6 text-[#171717] placeholder:text-[#737373]/70 focus:border-[#1d4ed8] focus:outline-none"
              />

              {/* Quick insert placeholder chips */}
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[12px] text-[#737373]">Insert:</span>
                {COMMON_PLACEHOLDERS.map((token) => (
                  <button
                    key={token}
                    type="button"
                    onClick={() => insertPlaceholder(token)}
                    className="rounded-md border border-[#171717]/10 bg-[#f4f4f5] px-2 py-0.5 font-mono text-[11px] text-[#525252] transition-colors hover:text-[#171717]"
                  >
                    {`{{${token}}}`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Dynamic placeholders sample values */}
          <div className="rounded-xl border border-[#171717]/8 bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[14px] font-medium text-[#171717]">Dynamic placeholders</h2>
              <span className="font-mono text-[12px] tabular-nums text-[#737373]">
                {detectedVars.length} detected
              </span>
            </div>

            {detectedVars.length === 0 ? (
              <p className="text-[13px] text-[#737373]">
                Add variables like <code className="font-mono text-[12px]">{`{{first_name}}`}</code> in the subject or body to customize preview values here.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {detectedVars.map((key) => (
                  <div key={key}>
                    <label className="mb-1 block font-mono text-[12px] text-[#525252]">
                      {`{{${key}}}`}
                    </label>
                    <input
                      value={sampleValues[key] ?? ""}
                      onChange={(e) =>
                        setSampleValues((prev) => ({ ...prev, [key]: e.target.value }))
                      }
                      placeholder={`Sample ${key}`}
                      className="h-8 w-full rounded-lg border border-[#171717]/12 bg-white px-2.5 text-[13px] text-[#171717] focus:border-[#1d4ed8] focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Writing Assistant Drawer */}
          {assistantOpen && (
            <div className="rounded-xl border border-[#171717]/8 bg-white p-5">
              <div className="mb-3 flex items-center gap-2">
                <PenLine className="h-4 w-4 text-[#525252]" strokeWidth={1.5} />
                <h2 className="text-[14px] font-medium text-[#171717]">Writing assistant</h2>
              </div>

              <div className="mb-3 grid grid-cols-4 gap-1.5">
                {AI_ACTIONS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setAiAction(item.id)}
                    className={`h-8 rounded-lg border text-[12px] font-medium transition-colors ${
                      aiAction === item.id
                        ? "border-[#1d4ed8]/30 bg-[#1d4ed8]/8 text-[#1d4ed8]"
                        : "border-[#171717]/8 bg-white text-[#525252] hover:bg-[#f4f4f5]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="mb-3 grid gap-3 sm:grid-cols-3">
                <select
                  value={aiTone}
                  onChange={(e) => setAiTone(e.target.value as AiTone)}
                  className="h-9 rounded-lg border border-[#171717]/12 bg-white px-3 text-[13px] text-[#171717] focus:border-[#1d4ed8] focus:outline-none"
                >
                  {TONES.map((t) => (
                    <option key={t} value={t}>
                      {t.charAt(0).toUpperCase() + t.slice(1)}
                    </option>
                  ))}
                </select>
                <input
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="Optional instruction (e.g. warmer tone)"
                  className="h-9 rounded-lg border border-[#171717]/12 bg-white px-3 text-[13px] text-[#171717] placeholder:text-[#737373]/70 focus:border-[#1d4ed8] focus:outline-none sm:col-span-2"
                />
              </div>

              <button
                type="button"
                disabled={aiLoading}
                onClick={() => void handleGenerate()}
                className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-[#1d4ed8] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#1e40af] disabled:opacity-60"
              >
                {aiLoading && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />}
                {aiLoading ? "Generating" : "Generate suggestion"}
              </button>

              {aiOutput && (
                <div className="mt-4 rounded-lg border border-[#171717]/8 bg-[#fafafa] p-3">
                  <pre className="max-h-52 overflow-y-auto whitespace-pre-wrap font-sans text-[13px] leading-5 text-[#171717]">
                    {aiOutput}
                  </pre>
                  <button
                    type="button"
                    onClick={applySuggestion}
                    className="mt-3 h-8 w-full rounded-lg border border-[#171717]/10 bg-white px-3 text-[12px] font-medium text-[#171717] transition-colors hover:bg-[#f4f4f5]"
                  >
                    Apply to template
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Live Preview + Send Test Email */}
        <div className="space-y-5 xl:col-span-6">
          <div className="rounded-xl border border-[#171717]/8 bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-[14px] font-medium text-[#171717]">Live preview</h2>
              <div className="inline-flex rounded-lg border border-[#171717]/10 bg-[#f4f4f5] p-0.5">
                <button
                  type="button"
                  onClick={() => setPreviewDevice("desktop")}
                  className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium transition-colors ${
                    previewDevice === "desktop"
                      ? "bg-white text-[#171717]"
                      : "text-[#525252] hover:text-[#171717]"
                  }`}
                >
                  <Monitor className="h-3.5 w-3.5" strokeWidth={1.5} />
                  Desktop
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDevice("mobile")}
                  className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium transition-colors ${
                    previewDevice === "mobile"
                      ? "bg-white text-[#171717]"
                      : "text-[#525252] hover:text-[#171717]"
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" strokeWidth={1.5} />
                  Mobile
                </button>
              </div>
            </div>

            <div className="flex justify-center rounded-lg border border-[#171717]/8 bg-[#fafafa] p-4 sm:p-6">
              <div
                className={`w-full rounded-xl border border-[#171717]/8 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] ${
                  previewDevice === "mobile" ? "max-w-[340px]" : "max-w-full"
                }`}
              >
                <div className="border-b border-[#171717]/8 pb-3">
                  <div className="text-[12px] text-[#737373]">Subject</div>
                  <div className="mt-1 text-[15px] font-medium text-[#171717]">
                    {renderedSubject || "Your subject line"}
                  </div>
                </div>
                <div className="mt-4 whitespace-pre-wrap text-[14px] leading-6 text-[#525252]">
                  {renderedBody || "Your formatted email preview appears here as you type."}
                </div>
              </div>
            </div>
          </div>

          {/* Send Test Email */}
          <div className="scroll-mb-28 rounded-xl border border-[#171717]/8 bg-white p-5">
            <h2 className="text-[14px] font-medium text-[#171717]">Send test email</h2>
            <p className="mt-1 text-[13px] text-[#737373]">
              Delivers this rendered preview using the sample placeholder values above
            </p>
            <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
              <input
                type="email"
                value={testEmail}
                onChange={(e) => setTestEmail(e.target.value)}
                placeholder="you@company.com"
                className="h-10 flex-1 rounded-lg border border-[#171717]/12 bg-white px-3 text-[14px] text-[#171717] placeholder:text-[#737373]/70 focus:border-[#1d4ed8] focus:outline-none sm:h-9"
              />
              <button
                type="button"
                disabled={sendingTest}
                onClick={() => void handleSendTest()}
                className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-[#171717] px-4 text-[13px] font-medium text-white transition-[background-color,transform] duration-150 hover:bg-[#262626] active:scale-[0.98] disabled:opacity-60 sm:h-9 sm:w-auto"
              >
                {sendingTest ? (
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
                ) : (
                  <Send className="h-4 w-4" strokeWidth={1.5} />
                )}
                {sendingTest ? "Sending" : "Send test"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

