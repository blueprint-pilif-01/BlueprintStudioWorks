import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { PenLine, Star, Trash2, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SignaturePad } from "@/components/dashboard/signature-pad";
import { api, getAuthHeaders } from "@/lib/api";

type SignatureRow = {
  id: number;
  label: string;
  is_default: boolean;
  has_image: boolean;
  created_at: string;
  updated_at: string;
};

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:3001";

async function loadSignaturePreview(id: number): Promise<string | null> {
  const res = await fetch(`${API_BASE}/api/contracts/signatures/${id}/image`, { headers: getAuthHeaders() });
  if (!res.ok) return null;
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export function AdminContractSignaturePage() {
  const [signatures, setSignatures] = useState<SignatureRow[]>([]);
  const [previews, setPreviews] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [label, setLabel] = useState("Default");
  const [signatureData, setSignatureData] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const previewsRef = useRef<Record<number, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api<{ signatures: SignatureRow[] }>("/api/contracts/signatures");
      const rows = res.signatures || [];
      setSignatures(rows);
      const next: Record<number, string> = {};
      await Promise.all(
        rows.filter((s) => s.has_image).map(async (s) => {
          const url = await loadSignaturePreview(s.id);
          if (url) next[s.id] = url;
        })
      );
      setPreviews((prev) => {
        Object.values(prev).forEach((u) => URL.revokeObjectURL(u));
        previewsRef.current = next;
        return next;
      });
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    return () => {
      Object.values(previewsRef.current).forEach((u) => URL.revokeObjectURL(u));
      previewsRef.current = {};
    };
  }, [load]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!signatureData) {
      setError("Draw your signature first");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await api("/api/contracts/signatures", {
        method: "POST",
        body: { label, signature_data: signatureData, is_default: signatures.length === 0 },
      });
      setSignatureData("");
      setLabel("Default");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function setDefault(id: number) {
    await api(`/api/contracts/signatures/${id}`, { method: "PUT", body: { is_default: true } });
    load();
  }

  async function remove(id: number) {
    if (!confirm("Delete this signature?")) return;
    await api(`/api/contracts/signatures/${id}`, { method: "DELETE" });
    load();
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <Link to="/admin/contracts" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800 dark:hover:text-gray-300 mb-2">
            <ArrowLeft className="h-4 w-4" /> Back to contracts
          </Link>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Provider signature</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Saved signatures appear on generated PDFs alongside the client signature.
          </p>
        </div>
        <PenLine className="h-8 w-8 text-primary-500/70 shrink-0" />
      </div>

      <div className="rounded-2xl border border-white/55 bg-white/72 p-5 shadow-[0_8px_32px_rgba(15,23,48,0.06)] backdrop-blur-xl backdrop-saturate-150 dark:border-white/10 dark:bg-gray-900/72">
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase">Label</label>
            <Input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Default, CEO"
              className="mt-1 !bg-gray-50 dark:!bg-gray-700 !border-gray-200 dark:!border-gray-600"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase mb-2 block">Draw signature</label>
            <SignaturePad onCapture={setSignatureData} />
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Button type="submit" variant="primary" size="sm" disabled={saving || !signatureData}>
            {saving ? "Saving..." : "Save signature"}
          </Button>
        </form>
      </div>

      {loading ? (
        <div className="animate-pulse text-gray-400 text-sm">Loading...</div>
      ) : signatures.length > 0 ? (
        <div className="space-y-3">
          <h2 className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Saved signatures</h2>
          {signatures.map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between gap-4 rounded-xl border border-white/55 bg-white/72 px-4 py-3 dark:border-white/10 dark:bg-gray-900/72"
            >
              <div className="flex items-center gap-4 min-w-0">
                {previews[s.id] ? (
                  <img src={previews[s.id]} alt="" className="h-12 w-32 object-contain bg-white rounded border border-gray-100 dark:border-gray-700" />
                ) : (
                  <div className="h-12 w-32 rounded border border-dashed border-gray-200 dark:border-gray-600" />
                )}
                <div>
                  <p className="text-sm font-medium text-gray-900 dark:text-gray-100 flex items-center gap-1.5">
                    {s.label}
                    {s.is_default && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold uppercase text-amber-600 dark:text-amber-400">
                        <Star className="h-3 w-3 fill-current" /> Default
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-gray-400">Updated {new Date(s.updated_at).toLocaleDateString()}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {!s.is_default && (
                  <Button type="button" variant="ghost" size="sm" onClick={() => setDefault(s.id)}>
                    Set default
                  </Button>
                )}
                <Button type="button" variant="ghost" size="sm" onClick={() => remove(s.id)} className="text-red-600 hover:text-red-700">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-gray-500 dark:text-gray-400">No saved signatures yet. Draw one above to use on contract PDFs.</p>
      )}
    </motion.div>
  );
}
