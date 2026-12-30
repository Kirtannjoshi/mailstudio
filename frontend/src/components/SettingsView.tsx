import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTheme, type ThemeMode } from "../context/ThemeContext";
import { invalidateApiCache, mailApi } from "../lib/api";
import type { AiTone, HealthResponse, UsageSummary } from "../lib/types";
import { PageHeader } from "./Layout";

const TONES: AiTone[] = ["professional", "friendly", "concise", "persuasive", "formal"];
const THEME_OPTIONS: Array<{ id: ThemeMode; label: string; swatch: string }> = [
  { id: "light", label: "Light", swatch: "bg-[#fafafa] border-[#171717]/15" },
  { id: "dusty", label: "Dusty", swatch: "bg-gradient-to-b from-[#2d2d32] to-[#1f1f23] border-white/15" },
  { id: "dark", label: "Dark", swatch: "bg-[#141415] border-white/15" },
];

export function SettingsView() {
  const { user, session, signOut } = useAuth();
  const { theme, setTheme } = useTheme();
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [usage, setUsage] = useState<UsageSummary | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [defaultTone, setDefaultTone] = useState<AiTone>(() => {
    const saved = localStorage.getItem("mailstudio_default_tone") as AiTone | null;
    return saved && TONES.includes(saved) ? saved : "professional";
  });
  const [savedNotice, setSavedNotice] = useState(false);

  async function loadData() {
    setRefreshing(true);
    try {
      const h = await mailApi.getHealth();
      setHealth(h);
    } catch {
      setHealth(null);
    }

    if (session?.access_token) {
      try {
        const u = await mailApi.getUsage(session.access_token);
        setUsage(u);
      } catch {
        setUsage(null);
      }
    }
    setRefreshing(false);
  }

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.access_token]);

  function handleToneChange(next: AiTone) {
    setDefaultTone(next);
    localStorage.setItem("mailstudio_default_tone", next);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  }

  const dailyPct = usage
    ? Math.min(100, Math.round((usage.todayRequests / Math.max(1, usage.dailySoftLimit)) * 100))
    : 0;

  return (
    <div className="max-w-3xl space-y-8">
      <PageHeader
        title="Settings"
        description="Manage your account, writing preferences, and usage"
        actions={
          <button
            type="button"
            disabled={refreshing}
            onClick={() => {
              invalidateApiCache("/api/health");
              invalidateApiCache("/api/usage");
              void loadData();
            }}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#171717]/10 bg-white px-3.5 text-[13px] font-medium text-[#171717] transition-colors hover:bg-[#f4f4f5] disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#525252] ${refreshing ? "animate-spin" : ""}`}
              strokeWidth={1.5}
            />
            Refresh
          </button>
        }
      />

      {/* Account */}
      <section className="rounded-xl border border-[#171717]/8 bg-white">
        <div className="border-b border-[#171717]/8 px-6 py-4">
          <h2 className="text-[15px] font-medium text-[#171717]">Account</h2>
          <p className="mt-0.5 text-[13px] text-[#737373]">Your signed-in MailStudio profile</p>
        </div>
        <div className="divide-y divide-[#171717]/8 px-6">
          <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-[13px] text-[#525252]">Email</span>
            <span className="text-[14px] font-medium text-[#171717]">{user?.email ?? "—"}</span>
          </div>
          <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-[13px] text-[#525252]">Session</span>
            <span className="inline-flex items-center gap-2 text-[13px] text-[#171717]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#16a34a]" />
              Active
            </span>
          </div>
          <div className="flex items-center justify-between py-4">
            <span className="text-[13px] text-[#525252]">Sign out of this device</span>
            <button
              type="button"
              onClick={() => void signOut()}
              className="h-8 rounded-lg border border-[#171717]/10 bg-white px-3 text-[13px] font-medium text-[#171717] transition-colors hover:bg-[#f4f4f5]"
            >
              Sign out
            </button>
          </div>
        </div>
      </section>

      {/* Preferences */}
      <section className="rounded-xl border border-[#171717]/8 bg-white">
        <div className="flex items-center justify-between border-b border-[#171717]/8 px-6 py-4">
          <div>
            <h2 className="text-[15px] font-medium text-[#171717]">Preferences</h2>
            <p className="mt-0.5 text-[13px] text-[#737373]">Defaults used when composing new messages</p>
          </div>
          {savedNotice && <span className="text-[12px] text-[#16a34a]">Saved</span>}
        </div>
        <div className="divide-y divide-[#171717]/8 px-6">
          <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-[14px] font-medium text-[#171717]">Appearance</div>
              <div className="text-[13px] text-[#737373]">
                Choose a theme for your workspace
              </div>
            </div>
            <div className="inline-flex rounded-lg border border-[#171717]/10 bg-[#f4f4f5] p-1">
              {THEME_OPTIONS.map((opt) => {
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTheme(opt.id)}
                    className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium transition-colors ${
                      active
                        ? "bg-white text-[#171717] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                        : "text-[#525252] hover:text-[#171717]"
                    }`}
                  >
                    <span className={`h-3 w-3 rounded-full border ${opt.swatch}`} />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-[14px] font-medium text-[#171717]">Default writing tone</div>
              <div className="text-[13px] text-[#737373]">
                Pre-selected tone in the writing assistant
              </div>
            </div>
            <select
              value={defaultTone}
              onChange={(e) => handleToneChange(e.target.value as AiTone)}
              className="h-9 rounded-lg border border-[#171717]/12 bg-white px-3 text-[13px] text-[#171717] focus:border-[#1d4ed8] focus:outline-none sm:w-44"
            >
              {TONES.map((t) => (
                <option key={t} value={t}>
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Usage */}
      <section className="rounded-xl border border-[#171717]/8 bg-white">
        <div className="border-b border-[#171717]/8 px-6 py-4">
          <h2 className="text-[15px] font-medium text-[#171717]">Usage</h2>
          <p className="mt-0.5 text-[13px] text-[#737373]">
            Assistant activity for your account
          </p>
        </div>

        <div className="p-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <StatBlock
              label="Requests today"
              value={usage ? String(usage.todayRequests) : "0"}
            />
            <StatBlock
              label="Total requests"
              value={usage ? String(usage.totalRequests) : "0"}
            />
            <StatBlock
              label="Tokens used"
              value={
                usage
                  ? (usage.promptTokens + usage.outputTokens).toLocaleString()
                  : "0"
              }
            />
          </div>

          <div className="mt-6">
            <div className="mb-2 flex items-center justify-between text-[13px]">
              <span className="text-[#525252]">Daily allowance</span>
              <span className="font-mono tabular-nums text-[#737373]">
                {usage ? `${usage.todayRequests} / ${usage.dailySoftLimit}` : "0 / 250"}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#f4f4f5]">
              <div
                className={`h-full rounded-full ${
                  dailyPct >= 90
                    ? "bg-[#dc2626]"
                    : dailyPct >= 75
                    ? "bg-[#d97706]"
                    : "bg-[#1d4ed8]"
                }`}
                style={{ width: `${dailyPct}%` }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Service availability (quiet, no internal API/env details exposed) */}
      <section className="rounded-xl border border-[#171717]/8 bg-white">
        <div className="border-b border-[#171717]/8 px-6 py-4">
          <h2 className="text-[15px] font-medium text-[#171717]">Service status</h2>
          <p className="mt-0.5 text-[13px] text-[#737373]">Current availability across workspace features</p>
        </div>
        <ul className="divide-y divide-[#171717]/8 px-6">
          <ServiceRow
            name="Account & storage"
            available={Boolean(health?.features.supabaseConfigured)}
          />
          <ServiceRow
            name="Writing assistant"
            available={Boolean(health?.features.geminiConfigured)}
          />
          <ServiceRow
            name="Email delivery"
            available={Boolean(health?.features.resendConfigured)}
          />
        </ul>
      </section>
    </div>
  );
}

function StatBlock({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-[#171717]/8 bg-[#fafafa] px-4 py-3.5">
      <div className="text-[12px] text-[#737373]">{label}</div>
      <div className="mt-1.5 text-[28px] font-medium leading-none tabular-nums text-[#171717]">
        {value}
      </div>
    </div>
  );
}

function ServiceRow({ name, available }: { name: string; available: boolean }) {
  return (
    <li className="flex items-center justify-between py-3.5 text-[14px]">
      <span className="text-[#171717]">{name}</span>
      <span className="inline-flex items-center gap-2 text-[13px] text-[#525252]">
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            available ? "bg-[#16a34a]" : "bg-[#d97706]"
          }`}
        />
        {available ? "Operational" : "Unavailable"}
      </span>
    </li>
  );
}
