import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { Check, AlertCircle, X } from "lucide-react";

type ToastType = "success" | "error";

interface ToastItem {
  id: string;
  type: ToastType;
  message: string;
}

interface ToastContextValue {
  showToast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastType = "success") => {
      const id = crypto.randomUUID();
      setToasts((prev) => [...prev.slice(-2), { id, type, message }]);
      window.setTimeout(() => {
        dismiss(id);
      }, 3600);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}

      {/* Teams-style quick toast stack (bottom-right desktop, above bottom nav mobile) */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed bottom-20 right-4 z-50 flex flex-col gap-2 md:bottom-6 md:right-6"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              role={toast.type === "error" ? "alert" : "status"}
              className="pointer-events-auto flex max-w-[340px] items-center gap-2.5 rounded-xl border border-[#171717]/10 bg-white px-3.5 py-2.5 text-[13px] text-[#171717] shadow-[0_8px_24px_rgba(0,0,0,0.08)] animate-page-enter"
            >
              {toast.type === "success" ? (
                <Check className="h-4 w-4 shrink-0 text-[#16a34a]" strokeWidth={1.75} />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 text-[#dc2626]" strokeWidth={1.75} />
              )}
              <span className="flex-1 leading-snug">{toast.message}</span>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                className="rounded-md p-1 text-[#737373] transition-colors hover:bg-[#f4f4f5] hover:text-[#171717]"
                aria-label="Dismiss"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            </div>
          ))}
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used inside <ToastProvider />.");
  }
  return ctx;
}

