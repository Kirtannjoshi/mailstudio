import { type FormEvent } from "react";
import {
  FileText,
  LogOut,
  Mail,
  PenSquare,
  Send,
  Settings,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

export type NavTab = "compose" | "templates" | "history" | "settings";

interface LayoutProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: "templates", label: "Templates", icon: FileText },
  { id: "compose", label: "Compose", icon: PenSquare },
  { id: "history", label: "Sent", icon: Send },
  { id: "settings", label: "Settings", icon: Settings },
];

export function Layout({ activeTab, onTabChange, children }: LayoutProps) {
  const { user, signOut } = useAuth();
  const userInitial = (user?.email ?? "U").charAt(0).toUpperCase();

  return (
    <div className="min-h-screen w-full bg-[#fafafa] text-[#171717]">
      {/* Full-viewport shell so desktop sidebar sits flush on the left edge */}
      <div className="flex min-h-screen w-full flex-col md:flex-row">
        {/* Mobile top header */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#171717]/8 bg-white/95 px-4 backdrop-blur-sm md:hidden">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#171717] text-white">
              <Mail className="h-4 w-4" strokeWidth={1.5} />
            </div>
            <span className="text-[15px] font-semibold tracking-tight text-[#171717]">
              MailStudio
            </span>
          </div>

          {user && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onTabChange("settings")}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#f4f4f5] text-[12px] font-medium text-[#171717] transition-colors hover:bg-[#e4e4e7]"
                aria-label="Account settings"
              >
                {userInitial}
              </button>
              <button
                type="button"
                onClick={() => void signOut()}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#737373] transition-colors hover:bg-[#f4f4f5] hover:text-[#171717]"
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>
          )}
        </header>

        {/* Desktop sidebar — flush left, brand + profile/sign-out above Workspace */}
        <aside className="hidden w-[240px] shrink-0 flex-col border-r border-[#171717]/8 bg-white md:sticky md:top-0 md:flex md:h-screen">
          <div className="flex h-16 items-center gap-2.5 px-4">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#171717] text-white">
              <Mail className="h-4 w-4" strokeWidth={1.5} />
            </div>
            <span className="text-[16px] font-semibold leading-none tracking-tight text-[#171717]">
              MailStudio
            </span>
          </div>

          {user && (
            <div className="mx-3 mb-3 flex items-center gap-2 rounded-lg border border-[#171717]/8 bg-[#fafafa] px-2.5 py-2">
              <button
                type="button"
                onClick={() => onTabChange("settings")}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
                title={user.email ?? "Account settings"}
              >
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#f4f4f5] text-[12px] font-medium text-[#171717]">
                  {userInitial}
                </div>
                <span className="truncate text-[12px] font-medium text-[#171717]">
                  {user.email}
                </span>
              </button>
              <button
                type="button"
                onClick={() => void signOut()}
                title="Sign out"
                aria-label="Sign out"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#737373] transition-colors hover:bg-[#f4f4f5] hover:text-[#171717]"
              >
                <LogOut className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            </div>
          )}

          <div className="flex-1 px-3 pt-1">
            <div className="mb-2 px-3 text-[12px] text-[#737373]">Workspace</div>
            <nav className="space-y-1">
              {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onTabChange(id)}
                    className={`flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-[14px] transition-colors ${
                      active
                        ? "bg-[#f4f4f5] font-medium text-[#171717]"
                        : "font-normal text-[#525252] hover:bg-[#f4f4f5]/60 hover:text-[#171717]"
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${active ? "text-[#171717]" : "text-[#737373]"}`}
                      strokeWidth={1.5}
                    />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* Main content area — generous bottom clearance for mobile bottom nav */}
        <main className="min-w-0 flex-1 px-4 pb-28 pt-5 sm:px-6 md:px-8 md:py-8">
          <div className="mx-auto w-full max-w-[1200px] animate-page-enter">{children}</div>
        </main>

        {/* Mobile bottom navigation bar (Discord x Gmail style) */}
        <nav
          aria-label="Primary"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-[#171717]/8 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm md:hidden"
        >
          <div className="grid h-16 grid-cols-4 items-center px-2">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onTabChange(id)}
                  className="flex flex-col items-center justify-center gap-1 py-1 text-[11px] transition-colors"
                  aria-current={active ? "page" : undefined}
                >
                  <span
                    className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                      active ? "bg-[#f4f4f5] text-[#171717]" : "text-[#737373]"
                    }`}
                  >
                    <Icon
                      className="h-[18px] w-[18px]"
                      strokeWidth={active ? 1.8 : 1.5}
                    />
                  </span>
                  <span
                    className={
                      active
                        ? "font-medium text-[#171717]"
                        : "font-normal text-[#737373]"
                    }
                  >
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 border-b border-[#171717]/8 pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-[28px] font-medium leading-[1.15] tracking-[-0.01em] text-[#171717]">
          {title}
        </h1>
        <p className="mt-1.5 text-[14px] leading-5 text-[#525252]">{description}</p>
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export type { FormEvent };
