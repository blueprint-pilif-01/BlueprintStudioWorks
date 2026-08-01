import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { useParams, useNavigate, Link } from "react-router-dom";
import { ArrowLeft, CheckCircle, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SignaturePad } from "@/components/dashboard/signature-pad";
import { ContractContentPreview } from "@/components/dashboard/contract-content-preview";
import { api, getAuthHeaders } from "@/lib/api";
import { mergeContractContent } from "@/lib/contract-content";

type ContractData = {
  contract: {
    id: number;
    contract_number: string;
    title: string;
    raw_text: string;
    rendered_preview?: string;
    fields: { key: string; name?: string; label?: string; type?: string }[];
    client_name?: string;
    client_email?: string;
    already_signed: boolean;
    signed_at?: string;
  };
};

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:3001";

async function downloadPdf(contractId: number, contractNumber: string) {
  const res = await fetch(`${API_BASE}/api/portal/contracts/${contractId}/pdf`, { headers: getAuthHeaders() });
  if (!res.ok) throw new Error("Download failed");
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `contract-${contractNumber}.pdf`;
  a.click();
  URL.revokeObjectURL(url);
}

export function DashboardContractSignPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [data, setData] = useState<ContractData | null>(null);
  const [loading, setLoading] = useState(true);
  const [filledFields, setFilledFields] = useState<Record<string, string>>({});
  const [signature, setSignature] = useState("");
  const [electronicConsent, setElectronicConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    api<ContractData>(`/api/portal/contracts/${id}`).then((r) => {
      setData(r);
      const init: Record<string, string> = {};
      r.contract.fields?.forEach((f) => {
        const key = f.key || f.name;
        if (key === "client_name") init[key] = r.contract.client_name || "";
        if (key === "client_email") init[key] = r.contract.client_email || "";
      });
      setFilledFields(init);
    }).catch(console.error).finally(() => setLoading(false));
  }, [id]);

  const previewContent = useMemo(() => {
    if (!data) return "";
    return mergeContractContent(data.contract.raw_text, filledFields, {
      name: data.contract.client_name,
      email: data.contract.client_email,
    });
  }, [data, filledFields]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!id || !signature) { setError("Te rugăm să desenezi semnătura"); return; }
    if (!electronicConsent) { setError("Trebuie să accepți semnarea electronică pentru a continua"); return; }
    setSubmitting(true);
    setError("");
    try {
      await api(`/api/portal/contracts/${id}/sign`, {
        method: "POST",
        body: { filled_fields: filledFields, signature_data: signature, electronic_consent: true },
      });
      navigate("/dashboard/contracts");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Signing failed");
    } finally { setSubmitting(false); }
  }

  if (loading) return <div className="animate-pulse text-gray-400 dark:text-gray-500 text-sm">Loading...</div>;
  if (!data) return <div className="text-gray-500 dark:text-gray-400">Contract not found.</div>;

  if (data.contract.already_signed) {
    return (
      <div className="max-w-xl mx-auto rounded-2xl bg-white dark:bg-gray-800 border border-gray-200/80 dark:border-gray-700/80 p-8 text-center shadow-sm">
        <CheckCircle className="h-12 w-12 text-emerald-500 dark:text-emerald-400 mx-auto mb-3" />
        <p className="text-gray-700 dark:text-gray-300 font-medium">Contract {data.contract.contract_number} already signed.</p>
        {data.contract.signed_at && (
          <p className="text-xs text-gray-400 mt-1">{new Date(data.contract.signed_at).toLocaleString()}</p>
        )}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mt-5">
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => downloadPdf(data.contract.id, data.contract.contract_number).catch(console.error)}
          >
            <Download className="h-3.5 w-3.5 mr-1" /> Download PDF
          </Button>
          <Link to="/dashboard/contracts" className="text-sm text-primary-600 dark:text-primary-400 hover:underline">Back to contracts</Link>
        </div>
      </div>
    );
  }

  const { contract } = data;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="max-w-2xl mx-auto space-y-5">
      <Link to="/dashboard/contracts" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800 dark:hover:text-gray-300">
        <ArrowLeft className="h-4 w-4" /> Back
      </Link>

      <div className="rounded-2xl border border-white/55 bg-white/72 p-6 shadow-[0_8px_32px_rgba(15,23,48,0.06)] backdrop-blur-xl backdrop-saturate-150 dark:border-white/10 dark:bg-gray-900/72">
        <h1 className="text-lg font-bold text-gray-900 dark:text-gray-100">{contract.title}</h1>
        <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">Contract {contract.contract_number}</p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          {contract.fields?.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase">Fill in details</h2>
              {contract.fields.map((f) => {
                const key = f.key || f.name;
                if (!key) return null;
                return (
                  <div key={key}>
                    <Label htmlFor={key} className="text-xs">{f.label || f.name || key}</Label>
                    <Input
                      id={key}
                      value={filledFields[key] ?? ""}
                      onChange={(e) => setFilledFields((prev) => ({ ...prev, [key]: e.target.value }))}
                      className="mt-1 !bg-gray-50 dark:!bg-gray-700 !border-gray-200 dark:!border-gray-600"
                    />
                  </div>
                );
              })}
            </div>
          )}

          <div>
            <h2 className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase mb-2">Contract preview</h2>
            <div className="rounded-xl bg-gray-50 dark:bg-gray-700/50 border border-gray-200 dark:border-gray-600 p-4 max-h-72 overflow-y-auto">
              <ContractContentPreview content={previewContent} />
            </div>
          </div>

          <div>
            <h2 className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase mb-2">Your signature</h2>
            <SignaturePad onCapture={setSignature} />
          </div>

          <label className="flex items-start gap-3 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50/80 dark:bg-gray-800/50 p-4 cursor-pointer">
            <input
              type="checkbox"
              checked={electronicConsent}
              onChange={(e) => setElectronicConsent(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-gray-300 text-primary-500 focus:ring-primary-500"
            />
            <span className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed">
              Declar că am citit contractul și accept semnarea electronică, conform{" "}
              <Link to="/terms#semnatura-electronica" target="_blank" className="text-primary-600 dark:text-primary-400 underline underline-offset-2">
                Termenilor și Condițiilor
              </Link>
              .
            </span>
          </label>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <Button type="submit" variant="primary" className="w-full" disabled={submitting || !signature || !electronicConsent}>
            {submitting ? "Signing..." : "Sign contract"}
          </Button>
        </form>
      </div>
    </motion.div>
  );
}
