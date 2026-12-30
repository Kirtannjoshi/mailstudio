import { useEffect, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  Copy,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import { ApiError, mailApi } from "../lib/api";
import {
  extractPlaceholders,
  getArchivedTemplateIds,
  setArchivedTemplateIds,
  STARTER_TEMPLATES,
  type StarterTemplate,
} from "../lib/templateUtils";
import type { EmailTemplate } from "../lib/types";

const PAGE_SIZE = 12;

interface TemplateListProps {
  onNewTemplate: () => void;
  onEditTemplate: (tpl: EmailTemplate) => void;
}

type TemplateTab = "active" | "archived" | "starters";

export function TemplateList({ onNewTemplate, onEditTemplate }: TemplateListProps) {
  const { session } = useAuth();
  const { showToast } = useToast();
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 300);
  const [category, setCategory] = useState("all");
  const [tab, setTab] = useState<TemplateTab>("active");
  const [archivedIds, setArchivedIds] = useState<string[]>(() => getArchivedTemplateIds());

  const [page, setPage] = useState(1);
  const [items, setItems] = useState<EmailTemplate[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [addingStarterKey, setAddingStarterKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, category]);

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
        const res = await mailApi.getTemplates(accessToken, {
          page,
          limit: PAGE_SIZE,
          search: debouncedSearch.trim() || undefined,
          category,
        });
        if (!active) return;
        setItems(res.items);
        setTotal(res.total);
      } catch (err) {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : "Could not load templates");
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [session?.access_token, page, debouncedSearch, category]);

  function toggleArchive(id: string) {
    setArchivedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      setArchivedTemplateIds(next);
      return next;
    });
  }

  async function handleDuplicate(tpl: EmailTemplate) {
    if (!session?.access_token) return;
    setError(null);
    try {
      const copy = await mailApi.createTemplate(session.access_token, {
        name: `${tpl.name} (Copy)`.slice(0, 120),
        category: tpl.category,
        subject: tpl.subject,
        bodyText: tpl.body_text,
      });
      setItems((prev) => [copy, ...prev]);
      setTotal((prev) => prev + 1);
      showToast(`Duplicated "${tpl.name}"`);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "Could not duplicate template", "error");
    }
  }

  async function handleDelete(id: string) {
    if (!session?.access_token) return;
    setError(null);
    try {
      await mailApi.deleteTemplate(session.access_token, id);
      setItems((prev) => prev.filter((t) => t.id !== id));
      setTotal((prev) => Math.max(0, prev - 1));
      showToast("Template deleted");
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "Could not delete template", "error");
    }
  }

  async function handleAddStarter(starter: StarterTemplate) {
    if (!session?.access_token) return;
    setAddingStarterKey(starter.key);
    setError(null);
    try {
      const created = await mailApi.createTemplate(session.access_token, {
        name: starter.name,
        category: starter.category,
        subject: starter.subject,
        bodyText: starter.bodyText,
      });
      setItems((prev) => [created, ...prev]);
      setTotal((prev) => prev + 1);
      setTab("active");
      showToast(`Added "${created.name}"`);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "Could not add starter template", "error");
    } finally {
      setAddingStarterKey(null);
    }
  }

  const filteredStarters = STARTER_TEMPLATES.filter((s) => {
    const matchCategory = category === "all" || s.category === category;
    const q = debouncedSearch.trim().toLowerCase();
    const matchQuery =
      !q || s.name.toLowerCase().includes(q) || s.subject.toLowerCase().includes(q);
    return matchCategory && matchQuery;
  });

  const visibleItems = items.filter((t) =>
    tab === "archived" ? archivedIds.includes(t.id) : !archivedIds.includes(t.id)
  );
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div>
      {/* Clean header */}
      <div className="mb-5 flex items-center justify-between gap-3 border-b border-[#171717]/8 pb-4">
        <h1 className="text-[26px] font-medium leading-none tracking-[-0.01em] text-[#171717]">
          Templates
        </h1>
        <button
          type="button"
          onClick={onNewTemplate}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#171717] px-3.5 text-[13px] font-medium text-white transition-[background-color,transform] duration-150 hover:bg-[#262626] active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" strokeWidth={1.5} />
          <span>New</span>
        </button>
      </div>

      {/* Unified toolbar — stays pinned in one place (Active | Archived | Starters) */}
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="inline-flex shrink-0 self-start rounded-lg border border-[#171717]/10 bg-[#f4f4f5] p-1">
          {(
            [
              { id: "active", label: "Active" },
              { id: "archived", label: "Archived" },
              { id: "starters", label: "Starters" },
            ] as Array<{ id: TemplateTab; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`h-7 rounded-md px-3 text-[12px] font-medium transition-colors ${
                tab === item.id
                  ? "bg-white text-[#171717]"
                  : "text-[#525252] hover:text-[#171717]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-1 flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#737373]"
              strokeWidth={1.5}
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search"
              className="h-9 w-full rounded-lg border border-[#171717]/12 bg-white pl-9 pr-3 text-[14px] text-[#171717] placeholder:text-[#737373]/70 focus:border-[#1d4ed8] focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="h-9 rounded-lg border border-[#171717]/12 bg-white px-3 text-[13px] text-[#171717] focus:border-[#1d4ed8] focus:outline-none sm:w-44"
          >
            <option value="all">All categories</option>
            <option value="general">General</option>
            <option value="outreach">Outreach</option>
            <option value="newsletter">Newsletter</option>
            <option value="follow-up">Follow-up</option>
            <option value="support">Support</option>
            <option value="announcement">Announcement</option>
          </select>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-lg border border-[#dc2626]/20 bg-[#dc2626]/5 px-4 py-2.5 text-[13px] text-[#dc2626]"
        >
          {error}
        </div>
      )}

      {/* Starters view (renders cleanly below toolbar — never pushes controls down) */}
      {tab === "starters" ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredStarters.length === 0 ? (
            <div className="col-span-full rounded-xl border border-[#171717]/8 bg-white p-10 text-center text-[14px] text-[#737373]">
              No matching starters
            </div>
          ) : (
            filteredStarters.map((starter) => {
              const varCount = extractPlaceholders(starter.subject, starter.bodyText).length;
              return (
                <div
                  key={starter.key}
                  className="flex flex-col justify-between rounded-xl border border-[#171717]/8 bg-white p-4 transition-colors hover:bg-[#fafafa]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[14px] font-medium text-[#171717]">
                        {starter.name}
                      </span>
                      <span className="shrink-0 text-[12px] capitalize text-[#737373]">
                        {starter.category}
                      </span>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-[13px] leading-5 text-[#525252]">
                      {starter.subject}
                    </p>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-[#171717]/8 pt-3">
                    <span className="font-mono text-[11px] tabular-nums text-[#737373]">
                      {varCount} vars
                    </span>
                    <button
                      type="button"
                      disabled={addingStarterKey === starter.key}
                      onClick={() => void handleAddStarter(starter)}
                      className="inline-flex h-7 items-center gap-1 rounded-md bg-[#171717] px-2.5 text-[12px] font-medium text-white transition-colors hover:bg-[#262626] disabled:opacity-60"
                    >
                      <Plus className="h-3 w-3" strokeWidth={1.75} />
                      {addingStarterKey === starter.key ? "Adding" : "Add"}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        /* Active / Archived library */
        <div className="overflow-hidden rounded-xl border border-[#171717]/8 bg-white">
          {loading ? (
            <div className="p-10 text-center text-[14px] text-[#737373]">Loading</div>
          ) : visibleItems.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-[14px] font-medium text-[#171717]">
                {tab === "archived" ? "No archived templates" : "No templates yet"}
              </p>
              {tab === "active" && (
                <div className="mt-4 flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTab("starters")}
                    className="h-8 rounded-lg border border-[#171717]/10 bg-white px-3 text-[13px] font-medium text-[#171717] transition-colors hover:bg-[#f4f4f5]"
                  >
                    Browse starters
                  </button>
                  <button
                    type="button"
                    onClick={onNewTemplate}
                    className="h-8 rounded-lg bg-[#171717] px-3 text-[13px] font-medium text-white transition-colors hover:bg-[#262626]"
                  >
                    New template
                  </button>
                </div>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-[#171717]/8">
              {visibleItems.map((tpl) => {
                const varCount = extractPlaceholders(tpl.subject, tpl.body_text).length;
                const isArchived = archivedIds.includes(tpl.id);
                return (
                  <li
                    key={tpl.id}
                    className="flex flex-col justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-[#fafafa] sm:flex-row sm:items-center sm:px-5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                        <span className="truncate text-[14px] font-medium text-[#171717]">
                          {tpl.name}
                        </span>
                        <span className="text-[12px] capitalize text-[#737373]">
                          {tpl.category}
                        </span>
                        {varCount > 0 && (
                          <span className="font-mono text-[11px] tabular-nums text-[#737373]">
                            {varCount} {varCount === 1 ? "var" : "vars"}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[13px] text-[#525252]">{tpl.subject}</p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onEditTemplate(tpl)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#171717] px-3 text-[12px] font-medium text-white transition-colors hover:bg-[#262626]"
                      >
                        <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDuplicate(tpl)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#171717]/10 text-[#525252] transition-colors hover:bg-[#f4f4f5] hover:text-[#171717]"
                        aria-label={`Duplicate ${tpl.name}`}
                        title="Duplicate"
                      >
                        <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleArchive(tpl.id)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#171717]/10 text-[#525252] transition-colors hover:bg-[#f4f4f5] hover:text-[#171717]"
                        aria-label={isArchived ? `Restore ${tpl.name}` : `Archive ${tpl.name}`}
                        title={isArchived ? "Restore" : "Archive"}
                      >
                        {isArchived ? (
                          <ArchiveRestore className="h-3.5 w-3.5" strokeWidth={1.5} />
                        ) : (
                          <Archive className="h-3.5 w-3.5" strokeWidth={1.5} />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(tpl.id)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#171717]/10 text-[#737373] transition-colors hover:border-[#dc2626]/30 hover:bg-[#dc2626]/5 hover:text-[#dc2626]"
                        aria-label={`Delete ${tpl.name}`}
                        title="Delete"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {tab !== "starters" && total > PAGE_SIZE && (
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
