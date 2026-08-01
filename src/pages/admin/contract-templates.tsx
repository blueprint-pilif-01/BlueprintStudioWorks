import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import {
  ArrowUpRight,
  FilePlus2,
  FileText,
  Plus,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { DashboardPageHeader } from "@/components/dashboard/dashboard-page-header";

type Template = {
  id: number;
  title: string;
  nickname: string | null;
  created_at: string;
  updated_at: string;
};

const CARD_GRADIENTS = [
  "from-primary-500/20 via-primary-400/5 to-transparent",
  "from-[#0f1730]/10 via-[#0f1730]/5 to-transparent",
  "from-emerald-500/15 via-emerald-400/5 to-transparent",
];

function fmtRelative(dateStr: string) {
  const date = new Date(dateStr);
  const diff = Date.now() - date.getTime();
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return date.toLocaleDateString();
}

export function AdminContractTemplatesPage() {
  const navigate = useNavigate();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickTitle, setQuickTitle] = useState("");
  const [quickSaving, setQuickSaving] = useState(false);

  function load() {
    setLoading(true);
    api<{ templates: Template[] }>("/api/contracts/templates")
      .then((r) => setTemplates(r.templates || []))
      .catch(console.error)
      .finally(() => setLoading(false));
  }

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter((t) =>
      `${t.title} ${t.nickname || ""}`.toLowerCase().includes(q)
    );
  }, [templates, query]);

  async function handleQuickCreate() {
    const title = quickTitle.trim();
    if (!title) return;
    setQuickSaving(true);
    try {
      const res = await api<{ template: { id: number } }>("/api/contracts/templates", {
        method: "POST",
        body: {
          title,
          raw_text: `<p><strong>CONTRACT — ${title}</strong></p><p>Între Blueprint Studio Works și {{client_name}} ({{client_email}}), la data de {{contract_date}}.</p><p>[Completează clauzele contractului aici.]</p><p>Semnătură client: ___________________</p><p>Semnătură furnizor:<br>{{provider_signature}}</p>`,
          fields: [],
        },
      });
      setQuickOpen(false);
      setQuickTitle("");
      navigate(`/admin/contracts/templates/${res.template.id}/edit`);
    } catch (e) {
      console.error(e);
    } finally {
      setQuickSaving(false);
    }
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mx-auto max-w-6xl space-y-6">
      <DashboardPageHeader
        kicker="Contracts"
        title="Contract templates"
        subtitle="Dynamic fields, provider signature, and PDF export for each signed contract."
        actions={
          <>
            <Button variant="ghost" size="sm" onClick={() => setQuickOpen(true)}>
              <Plus className="h-3.5 w-3.5 mr-1.5" /> Quick template
            </Button>
            <Button variant="primary" size="sm" onClick={() => navigate("/admin/contracts/templates/new")}>
              <FilePlus2 className="h-3.5 w-3.5 mr-1.5" /> New template
            </Button>
          </>
        }
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative max-w-md flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search templates..."
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-gray-200 dark:border-gray-600 bg-white/80 dark:bg-gray-800/80 text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-primary-500/30"
          />
        </div>
        <p className="text-xs text-gray-400 dark:text-gray-500">{filtered.length} templates</p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-44 rounded-2xl bg-gray-100 dark:bg-gray-800 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-white/55 bg-white/72 p-12 text-center shadow-[0_8px_32px_rgba(15,23,48,0.06)] backdrop-blur-xl dark:border-white/10 dark:bg-gray-900/72">
          <FileText className="h-10 w-10 text-gray-300 dark:text-gray-600 mx-auto mb-3" />
          <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
            {query ? "No results" : "No templates yet"}
          </p>
          <p className="text-xs text-gray-400 dark:text-gray-500 mt-1 mb-4">
            {query ? "Try a different search term." : "Start with a new template and add dynamic fields."}
          </p>
          {query ? (
            <Button variant="ghost" size="sm" onClick={() => setQuery("")}>Clear search</Button>
          ) : (
            <Button variant="primary" size="sm" onClick={() => navigate("/admin/contracts/templates/new")}>
              <FilePlus2 className="h-3.5 w-3.5 mr-1.5" /> Create template
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((tpl, index) => {
            const grad = CARD_GRADIENTS[index % CARD_GRADIENTS.length];
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => navigate(`/admin/contracts/templates/${tpl.id}/edit`)}
                className="group text-left relative overflow-hidden rounded-2xl border border-white/55 bg-white/72 hover:border-primary-500/30 hover:shadow-[0_12px_40px_rgba(15,23,48,0.08)] transition-all dark:border-white/10 dark:bg-gray-900/72"
              >
                <div className={`h-24 bg-gradient-to-br ${grad} relative overflow-hidden`}>
                  <div className="absolute inset-0 flex items-center justify-end p-4 text-[#0f1730]/15 dark:text-white/10">
                    <FileText className="h-12 w-12" strokeWidth={1.2} />
                  </div>
                </div>
                <div className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100 leading-snug">
                      {tpl.title}
                    </h3>
                    <ArrowUpRight className="h-4 w-4 text-gray-400 group-hover:text-primary-500 transition-colors shrink-0" />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    {tpl.nickname ? (
                      <span className="inline-flex px-2 py-0.5 rounded-md bg-primary-50 dark:bg-primary-900/30 text-[10px] font-semibold uppercase tracking-wide text-primary-700 dark:text-primary-300">
                        {tpl.nickname}
                      </span>
                    ) : (
                      <span className="text-[10px] text-gray-400 uppercase tracking-wide">Template</span>
                    )}
                    <span className="text-[11px] text-gray-400 dark:text-gray-500">{fmtRelative(tpl.updated_at)}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {quickOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-[#0f1730]/40 backdrop-blur-sm"
            onClick={() => !quickSaving && setQuickOpen(false)}
            aria-label="Close"
          />
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="relative w-full max-w-md rounded-2xl border border-white/55 bg-white/95 p-5 shadow-2xl dark:border-white/10 dark:bg-gray-900/95"
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base font-bold text-gray-900 dark:text-gray-100">Quick template</h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Creates a draft you can edit in the full editor.</p>
              </div>
              <button
                type="button"
                onClick={() => setQuickOpen(false)}
                disabled={quickSaving}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase">Template name</label>
                <Input
                  value={quickTitle}
                  onChange={(e) => setQuickTitle(e.target.value)}
                  placeholder="e.g. Web design agreement"
                  className="mt-1 !bg-gray-50 dark:!bg-gray-700 !border-gray-200 dark:!border-gray-600"
                  autoFocus
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="ghost" size="sm" disabled={quickSaving} onClick={() => setQuickOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" size="sm" disabled={!quickTitle.trim() || quickSaving} onClick={handleQuickCreate}>
                  {quickSaving ? "Creating..." : "Create"}
                </Button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </motion.div>
  );
}
