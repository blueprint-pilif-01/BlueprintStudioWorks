import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { FileSignature, CheckCircle, Clock, XCircle, Download, PenLine, Plus, Copy, Send } from "lucide-react";
import { api, getAuthHeaders } from "@/lib/api";
import { DataTable } from "@/components/dashboard/data-table";
import { StatCard } from "@/components/dashboard/stat-card";
import { Drawer, DrawerSelect } from "@/components/dashboard/drawer";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Contract = {
  id: number;
  contract_number: string;
  template_title: string;
  client_name?: string;
  client_email?: string;
  package_name_ro?: string;
  status: "pending" | "signed" | "disabled";
  created_at: string;
};

type Client = { id: number; email: string; name: string | null };
type Template = { id: number; title: string };
type Pkg = { id: number; name_ro: string; price?: number };

type StatusFilter = "all" | "pending" | "signed" | "disabled";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:3001";

async function downloadAdminPdf(contractId: number, contractNumber: string) {
  const res = await fetch(`${API_BASE}/api/contracts/${contractId}/pdf`, { headers: getAuthHeaders() });
  if (!res.ok) throw new Error("Download failed");
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `contract-${contractNumber}.pdf`;
  a.click();
  URL.revokeObjectURL(url);
}

function StatusChip({
  active,
  onClick,
  label,
  count,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
        active
          ? "bg-[#0f1730] text-white dark:bg-white dark:text-gray-900"
          : "bg-[#0f1730]/5 text-[#4b5567] hover:bg-[#0f1730]/10 hover:text-[#0f1730] dark:bg-white/5 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-gray-200"
      )}
    >
      {label}
      <span
        className={cn(
          "min-w-[1.25rem] rounded-md px-1.5 py-0.5 text-center text-[10px] font-semibold tabular-nums",
          active ? "bg-white/20 dark:bg-black/10" : "bg-[#0f1730]/8 text-[#0f1730]/80 dark:bg-white/10 dark:text-gray-300"
        )}
      >
        {count}
      </span>
    </button>
  );
}

export function AdminContractsManagePage() {
  const [clients, setClients] = useState<Client[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [packages, setPackages] = useState<Pkg[]>([]);
  const [selectedClient, setSelectedClient] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingContracts, setLoadingContracts] = useState(false);

  // New-contract drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [formClient, setFormClient] = useState("");
  const [formPackage, setFormPackage] = useState("");
  const [formTemplate, setFormTemplate] = useState("");
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState("");
  const [genResult, setGenResult] = useState<string>("");

  useEffect(() => {
    Promise.all([
      api<{ clients: Client[] }>("/api/clients").then((r) => setClients(r.clients || [])),
      api<{ templates: Template[] }>("/api/contracts/templates").then((r) => setTemplates(r.templates || [])),
      api<{ packages: Pkg[] }>("/api/packages").then((r) => setPackages(r.packages || [])),
    ])
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  async function refreshContracts() {
    setLoadingContracts(true);
    const path = selectedClient === "all" ? "/api/contracts" : `/api/contracts?clientId=${selectedClient}`;
    try {
      const r = await api<{ contracts: Contract[] }>(path);
      setContracts(r.contracts || []);
    } catch {
      setContracts([]);
    } finally {
      setLoadingContracts(false);
    }
  }

  useEffect(() => {
    refreshContracts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedClient]);

  const signed = contracts.filter((c) => c.status === "signed");
  const pending = contracts.filter((c) => c.status === "pending");
  const disabled = contracts.filter((c) => c.status === "disabled");

  const counts: Record<StatusFilter, number> = {
    all: contracts.length,
    pending: pending.length,
    signed: signed.length,
    disabled: disabled.length,
  };

  const visibleContracts = useMemo(
    () => (statusFilter === "all" ? contracts : contracts.filter((c) => c.status === statusFilter)),
    [contracts, statusFilter]
  );

  function openDrawer() {
    setGenError("");
    setGenResult("");
    setFormClient(selectedClient !== "all" ? selectedClient : clients[0] ? String(clients[0].id) : "");
    setFormPackage(packages[0] ? String(packages[0].id) : "");
    setFormTemplate(templates[0] ? String(templates[0].id) : "");
    setDrawerOpen(true);
  }

  const canGenerate = !!formClient && !!formPackage && !!formTemplate;

  async function handleGenerate() {
    if (!canGenerate) return;
    setGenerating(true);
    setGenError("");
    try {
      const res = await api<{ signUrl: string }>("/api/contracts/generate", {
        method: "POST",
        body: {
          clientId: parseInt(formClient),
          packageId: parseInt(formPackage),
          templateId: parseInt(formTemplate),
        },
      });
      setGenResult(res.signUrl);
      setDrawerOpen(false);
      await refreshContracts();
    } catch (e) {
      setGenError(e instanceof Error ? e.message : "Generarea a eșuat");
    } finally {
      setGenerating(false);
    }
  }

  const columns = useMemo(() => [
    { key: "contract_number", label: "Contract #", render: (r: Contract) => <span className="font-medium text-gray-900 dark:text-gray-100">{r.contract_number}</span> },
    { key: "client", label: "Client", render: (r: Contract) => <span className="text-sm">{r.client_name || r.client_email || "—"}</span> },
    { key: "template_title", label: "Template", render: (r: Contract) => r.template_title },
    { key: "package", label: "Package", render: (r: Contract) => r.package_name_ro || "—" },
    {
      key: "status",
      label: "Status",
      render: (r: Contract) => {
        const styles: Record<string, string> = {
          signed: "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400",
          pending: "bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400",
          disabled: "bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400",
        };
        const icons: Record<string, typeof CheckCircle> = { signed: CheckCircle, pending: Clock, disabled: XCircle };
        const Icon = icons[r.status] || Clock;
        return (
          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium ${styles[r.status] || ""}`}>
            <Icon className="h-3 w-3" /> {r.status}
          </span>
        );
      },
    },
    { key: "date", label: "Date", render: (r: Contract) => <span className="text-xs text-gray-400 dark:text-gray-500">{new Date(r.created_at).toLocaleDateString()}</span> },
    {
      key: "actions",
      label: "",
      render: (r: Contract) =>
        r.status === "signed" ? (
          <button
            type="button"
            onClick={() => downloadAdminPdf(r.id, r.contract_number).catch(console.error)}
            className="inline-flex items-center gap-1 text-xs font-medium text-primary-600 dark:text-primary-400 hover:underline"
          >
            <Download className="h-3.5 w-3.5" /> PDF
          </button>
        ) : null,
    },
  ], []);

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Contracts</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Generează, urmărește și descarcă contractele clienților.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/admin/contracts/signature">
            <Button variant="ghost" size="sm" className="gap-1.5">
              <PenLine className="h-3.5 w-3.5" /> Provider signature
            </Button>
          </Link>
          <Button variant="primary" size="sm" className="gap-1.5" onClick={openDrawer} disabled={loading}>
            <Plus className="h-4 w-4" /> Contract nou
          </Button>
        </div>
      </div>

      {genResult && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/40 dark:bg-emerald-900/20 dark:text-emerald-300">
          <span className="min-w-0 break-all">Contract generat. Link de semnare trimis clientului.</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigator.clipboard.writeText(genResult)}
              className="inline-flex items-center gap-1 rounded-lg bg-white/70 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-white dark:bg-white/10 dark:text-emerald-300"
            >
              <Copy className="h-3.5 w-3.5" /> Copiază link
            </button>
            <button type="button" onClick={() => setGenResult("")} className="text-emerald-700/70 hover:text-emerald-700 dark:text-emerald-300/70">
              <XCircle className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard title="Total Contracts" value={contracts.length} icon={FileSignature} variant="primary" />
        <StatCard title="Signed" value={signed.length} icon={CheckCircle} variant="green" />
        <StatCard title="Pending" value={pending.length} icon={Clock} variant="secondary" />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <StatusChip active={statusFilter === "all"} onClick={() => setStatusFilter("all")} label="Toate" count={counts.all} />
          <StatusChip active={statusFilter === "pending"} onClick={() => setStatusFilter("pending")} label="Pending" count={counts.pending} />
          <StatusChip active={statusFilter === "signed"} onClick={() => setStatusFilter("signed")} label="Signed" count={counts.signed} />
          <StatusChip active={statusFilter === "disabled"} onClick={() => setStatusFilter("disabled")} label="Disabled" count={counts.disabled} />
        </div>
        <select
          value={selectedClient}
          onChange={(e) => setSelectedClient(e.target.value)}
          className="h-9 shrink-0 rounded-lg border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 px-3 text-sm text-gray-900 dark:text-gray-100"
        >
          <option value="all">All clients</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>{c.name || c.email}</option>
          ))}
        </select>
      </div>

      {loading || loadingContracts ? (
        <div className="animate-pulse text-gray-400 dark:text-gray-500 text-sm">Loading...</div>
      ) : visibleContracts.length > 0 ? (
        <DataTable columns={columns} data={visibleContracts} keyExtractor={(r) => r.id} emptyMessage="No contracts found." />
      ) : (
        <div className="rounded-2xl bg-white dark:bg-gray-800 border border-gray-200/80 dark:border-gray-700/80 p-12 text-center shadow-sm">
          <FileSignature className="mx-auto h-8 w-8 text-gray-300 dark:text-gray-600" />
          <p className="mt-3 text-sm font-medium text-gray-600 dark:text-gray-300">
            {contracts.length === 0 ? "Niciun contract încă." : "Niciun contract pentru acest filtru."}
          </p>
          <p className="mt-1 text-sm text-gray-400 dark:text-gray-500">
            {contracts.length === 0 ? "Generează primul contract cu butonul de sus." : "Schimbă filtrul de status sau clientul."}
          </p>
        </div>
      )}

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Contract nou"
        description="Alege clientul, pachetul și șablonul. Linkul de semnare e trimis automat pe email."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setDrawerOpen(false)}>
              Anulează
            </Button>
            <Button variant="primary" size="sm" className="gap-1.5" disabled={!canGenerate || generating} onClick={handleGenerate}>
              <Send className="h-4 w-4" /> {generating ? "Se generează..." : "Generează & trimite"}
            </Button>
          </div>
        }
      >
        <DrawerSelect
          label="Client"
          value={formClient}
          onChange={setFormClient}
          placeholder={clients.length === 0 ? "Niciun client" : "Selectează client"}
          options={clients.map((c) => ({ value: String(c.id), label: c.name || c.email }))}
        />
        <DrawerSelect
          label="Pachet"
          value={formPackage}
          onChange={setFormPackage}
          placeholder={packages.length === 0 ? "Niciun pachet" : "Selectează pachet"}
          options={packages.map((p) => ({ value: String(p.id), label: p.name_ro }))}
        />
        <DrawerSelect
          label="Șablon contract"
          value={formTemplate}
          onChange={setFormTemplate}
          placeholder={templates.length === 0 ? "Niciun șablon" : "Selectează șablon"}
          options={templates.map((t) => ({ value: String(t.id), label: t.title }))}
        />
        {genError && <p className="text-sm text-red-600 dark:text-red-400">{genError}</p>}
        <p className="text-xs text-gray-400 dark:text-gray-500">
          Contractele sunt numerotate automat (ex. 2026-0001).
        </p>
      </Drawer>
    </motion.div>
  );
}
