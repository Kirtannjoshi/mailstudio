import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { ApiError, mailApi } from "../lib/api";
import type { EmailLog } from "../lib/types";

const PAGE_SIZE = 15;

export function CampaignHistory() {
  const { session } = useAuth();
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<EmailLog[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPage(1);
  }, [status]);

  useEffect(() => {
    if (!session?.access_token) {
      setItems([]);
      setTotal(0);
      return;
    }

    let active = true;
    const accessToken = session.access_token;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await mailApi.getHistory(accessToken, {
          page,
          limit: PAGE_SIZE,
          status,
        });
        if (!active) return;
        setItems(res.items);
        setTotal(res.total);
      } catch (err) {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : "Could not load sent messages");
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [session?.access_token, page, status]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div>
      {/* Minimal clean header */}
      <div className="mb-5 flex items-center justify-between gap-3 border-b border-[#171717]/8 pb-4">
        <h1 className="text-[26px] font-medium leading-none tracking-[-0.01em] text-[#171717]">
          Sent
        </h1>
        <select
          aria-label="Filter by status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="h-9 rounded-lg border border-[#171717]/12 bg-white px-3 text-[13px] text-[#171717] focus:border-[#1d4ed8] focus:outline-none"
        >
          <option value="all">All</option>
          <option value="sent">Sent</option>
          <option value="failed">Failed</option>
          <option value="draft">Draft</option>
        </select>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-lg border border-[#dc2626]/20 bg-[#dc2626]/5 px-4 py-3 text-[13px] text-[#dc2626]"
        >
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-[#171717]/8 bg-white">
        {loading ? (
          <div className="p-10 text-center text-[14px] text-[#737373]">Loading</div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center text-[14px] text-[#737373]">No sent messages</div>
        ) : (
          <>
            {/* Mobile card list (clean, no horizontal squeeze) */}
            <ul className="divide-y divide-[#171717]/8 sm:hidden">
              {items.map((log) => (
                <li key={log.id} className="px-4 py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[14px] font-medium text-[#171717]">
                      {log.recipient}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#737373]">
                      {new Date(log.created_at).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-3">
                    <p className="truncate text-[13px] text-[#525252]">{log.subject}</p>
                    <span className="inline-flex shrink-0 items-center gap-1.5 text-[12px] capitalize text-[#737373]">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          log.status === "sent"
                            ? "bg-[#16a34a]"
                            : log.status === "failed"
                            ? "bg-[#dc2626]"
                            : "bg-[#737373]"
                        }`}
                      />
                      {log.status}
                    </span>
                  </div>
                </li>
              ))}
            </ul>

            {/* Desktop table */}
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full text-left text-[14px]">
                <thead className="border-b border-[#171717]/8 bg-[#fafafa] text-[12px] font-medium text-[#737373]">
                  <tr>
                    <th className="px-5 py-3">Recipient</th>
                    <th className="px-5 py-3">Subject</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#171717]/8">
                  {items.map((log) => (
                    <tr key={log.id} className="transition-colors hover:bg-[#fafafa]">
                      <td className="px-5 py-3.5 font-medium text-[#171717]">
                        {log.recipient}
                      </td>
                      <td className="max-w-sm truncate px-5 py-3.5 text-[#525252]">
                        {log.subject}
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="inline-flex items-center gap-2 text-[13px] capitalize text-[#525252]">
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              log.status === "sent"
                                ? "bg-[#16a34a]"
                                : log.status === "failed"
                                ? "bg-[#dc2626]"
                                : "bg-[#737373]"
                            }`}
                          />
                          {log.status}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right font-mono text-[12px] tabular-nums text-[#737373]">
                        {new Date(log.created_at).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {total > PAGE_SIZE && (
        <div className="mt-5 flex items-center justify-between text-[13px] text-[#525252]">
          <span className="tabular-nums">
            Page {page} of {totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-8 rounded-lg border border-[#171717]/10 bg-white px-3 font-medium transition-colors hover:bg-[#f4f4f5] disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-8 rounded-lg border border-[#171717]/10 bg-white px-3 font-medium transition-colors hover:bg-[#f4f4f5] disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
