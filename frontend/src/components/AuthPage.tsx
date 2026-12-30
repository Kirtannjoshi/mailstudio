import { useState, type FormEvent } from "react";
import { Eye, EyeOff, Loader2, Mail } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export function AuthPage() {
  const { signIn, signUp, isConfigured } = useAuth();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function switchMode(next: "signin" | "signup") {
    setMode(next);
    setError(null);
    setMessage(null);
    setConfirmPassword("");
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Enter your email address");
      return;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters");
      return;
    }

    if (mode === "signup" && password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    setSubmitting(true);
    try {
      const result =
        mode === "signin"
          ? await signIn(trimmedEmail, password)
          : await signUp(trimmedEmail, password);

      if (result.error) {
        setError(result.error);
      } else if (mode === "signup") {
        setMessage("Check your inbox for a confirmation link to activate your account.");
        setPassword("");
        setConfirmPassword("");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#fafafa] text-[#171717]">
      <div className="grid min-h-screen lg:grid-cols-12">
        {/* Left editorial panel (desktop) */}
        <div className="hidden flex-col justify-between border-r border-[#171717]/8 bg-[#f4f4f5] p-12 lg:col-span-6 lg:flex xl:col-span-7">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#171717] text-white">
              <Mail className="h-4 w-4" strokeWidth={1.5} />
            </div>
            <span className="text-[16px] font-semibold tracking-tight text-[#171717]">
              MailStudio
            </span>
          </div>

          <div className="max-w-md space-y-6">
            <h1 className="text-[36px] font-medium leading-[1.15] tracking-[-0.02em] text-[#171717]">
              Write clearer emails in less time
            </h1>
            <p className="text-[15px] leading-6 text-[#525252]">
              Draft, revise, organize reusable templates, and track every sent message from one calm workspace.
            </p>

            {/* Quiet stationery preview moment */}
            <div className="rounded-xl border border-[#171717]/8 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
              <div className="flex items-center justify-between border-b border-[#171717]/8 pb-3 text-[12px] text-[#737373]">
                <span>Quarterly update</span>
                <span className="font-mono tabular-nums">10:42 AM</span>
              </div>
              <div className="mt-3 space-y-2 text-[13px] leading-5 text-[#525252]">
                <p className="font-medium text-[#171717]">Hi Maya,</p>
                <p>
                  Sharing a brief recap of what shipped this month and the two priorities we are focusing on next.
                </p>
              </div>
              <div className="mt-4 flex items-center gap-2 text-[12px] text-[#737373]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#16a34a]" />
                <span>Delivered</span>
              </div>
            </div>
          </div>

          <p className="text-[12px] text-[#737373]">MailStudio</p>
        </div>

        {/* Right authentication form */}
        <div className="flex flex-col justify-center px-6 py-12 sm:px-10 lg:col-span-6 xl:col-span-5">
          <div className="mx-auto w-full max-w-[380px] animate-page-enter">
            {/* Mobile brand mark */}
            <div className="mb-8 flex items-center gap-2.5 lg:hidden">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#171717] text-white">
                <Mail className="h-4 w-4" strokeWidth={1.5} />
              </div>
              <span className="text-[16px] font-semibold tracking-tight text-[#171717]">
                MailStudio
              </span>
            </div>

            <div className="mb-6">
              <h2 className="text-[28px] font-medium leading-[1.15] tracking-[-0.01em] text-[#171717]">
                {mode === "signin" ? "Sign in" : "Create account"}
              </h2>
              <p className="mt-2 text-[14px] leading-5 text-[#525252]">
                {mode === "signin"
                  ? "Enter your email and password to open your workspace"
                  : "Set up your account to start drafting and sending emails"}
              </p>
            </div>

            {!isConfigured ? (
              <div className="rounded-lg border border-[#dc2626]/20 bg-[#dc2626]/5 px-4 py-3 text-[13px] leading-5 text-[#dc2626]">
                Sign-in is currently unavailable. Please contact your workspace administrator.
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                <div>
                  <label
                    className="mb-1.5 block text-[13px] font-medium text-[#171717]"
                    htmlFor="auth-email"
                  >
                    Email
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="h-10 w-full rounded-lg border border-[#171717]/12 bg-white px-3 text-[14px] text-[#171717] placeholder:text-[#737373]/70 transition-colors focus:border-[#1d4ed8] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    className="mb-1.5 block text-[13px] font-medium text-[#171717]"
                    htmlFor="auth-password"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete={mode === "signin" ? "current-password" : "new-password"}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="h-10 w-full rounded-lg border border-[#171717]/12 bg-white pl-3 pr-10 text-[14px] text-[#171717] placeholder:text-[#737373]/70 transition-colors focus:border-[#1d4ed8] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#737373] transition-colors hover:text-[#171717]"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" strokeWidth={1.5} />
                      ) : (
                        <Eye className="h-4 w-4" strokeWidth={1.5} />
                      )}
                    </button>
                  </div>
                </div>

                {mode === "signup" && (
                  <div>
                    <label
                      className="mb-1.5 block text-[13px] font-medium text-[#171717]"
                      htmlFor="auth-confirm-password"
                    >
                      Confirm password
                    </label>
                    <input
                      id="auth-confirm-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat your password"
                      className="h-10 w-full rounded-lg border border-[#171717]/12 bg-white px-3 text-[14px] text-[#171717] placeholder:text-[#737373]/70 transition-colors focus:border-[#1d4ed8] focus:outline-none"
                    />
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="rounded-lg border border-[#dc2626]/20 bg-[#dc2626]/5 px-3 py-2.5 text-[13px] text-[#dc2626]"
                  >
                    {error}
                  </div>
                )}

                {message && (
                  <div
                    role="status"
                    className="rounded-lg border border-[#16a34a]/20 bg-[#16a34a]/5 px-3 py-2.5 text-[13px] text-[#15803d]"
                  >
                    {message}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="mt-2 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#171717] px-4 text-[14px] font-medium text-white transition-[background-color,transform] duration-150 hover:bg-[#262626] active:scale-[0.98] disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />}
                  {mode === "signin" ? "Sign in" : "Create account"}
                </button>

                <div className="pt-2 text-center text-[13px] text-[#525252]">
                  {mode === "signin" ? (
                    <>
                      Don't have an account?{" "}
                      <button
                        type="button"
                        onClick={() => switchMode("signup")}
                        className="font-medium text-[#1d4ed8] transition-colors hover:text-[#1e40af]"
                      >
                        Create one
                      </button>
                    </>
                  ) : (
                    <>
                      Already have an account?{" "}
                      <button
                        type="button"
                        onClick={() => switchMode("signin")}
                        className="font-medium text-[#1d4ed8] transition-colors hover:text-[#1e40af]"
                      >
                        Sign in
                      </button>
                    </>
                  )}
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

