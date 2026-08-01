import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ContractRichEditor } from "@/components/dashboard/contract-rich-editor";
import { api } from "@/lib/api";
import { DashboardPageHeader } from "@/components/dashboard/dashboard-page-header";

type FieldDef = { key: string; label?: string; name?: string };

type Template = {
  id: number;
  title: string;
  nickname: string | null;
  raw_text: string;
  fields?: FieldDef[] | string;
};

const PLACEHOLDER_HINT = "{{client_name}}, {{client_email}}, {{contract_date}}, {{provider_name}}, {{provider_signature}}";

function parseFields(raw: FieldDef[] | string | undefined): FieldDef[] {
  if (!raw) return [];
  if (typeof raw === "string") {
    try { return JSON.parse(raw); } catch { return []; }
  }
  return raw;
}

function fieldsToLines(fields: FieldDef[]) {
  return fields.map((f) => `${f.key}|${f.label || f.name || f.key}`).join("\n");
}

function linesToFields(text: string): FieldDef[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [key, ...rest] = line.split("|");
      const label = rest.join("|").trim();
      return { key: key.trim(), label: label || key.trim() };
    });
}

const DEFAULT_RAW = `<p><strong>CONTRACT</strong></p><p>Între Blueprint Studio Works și {{client_name}} ({{client_email}}), la data de {{contract_date}}.</p><p>[Completează clauzele contractului aici.]</p><p>Semnătură client: ___________________</p><p>Semnătură furnizor:<br>{{provider_signature}}</p>`;

export function AdminContractTemplateEditorPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isNew = !id || id === "new";

  const [loading, setLoading] = useState(!isNew);
  const [title, setTitle] = useState("");
  const [nickname, setNickname] = useState("");
  const [rawText, setRawText] = useState(isNew ? DEFAULT_RAW : "");
  const [editorKey, setEditorKey] = useState(isNew ? "new" : id || "new");
  const [fieldLines, setFieldLines] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isNew) return;
    api<{ templates: Template[] }>("/api/contracts/templates")
      .then((res) => {
        const tpl = (res.templates || []).find((t) => t.id === parseInt(id!));
        if (!tpl) {
          setError("Template not found");
          return;
        }
        setTitle(tpl.title);
        setNickname(tpl.nickname || "");
        setRawText(tpl.raw_text || "");
        setEditorKey(String(tpl.id));
        setFieldLines(fieldsToLines(parseFields(tpl.fields)));
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Load failed"))
      .finally(() => setLoading(false));
  }, [id, isNew]);

  async function handleSave() {
    if (!title.trim() || !rawText.trim()) {
      setError("Title and contract text are required");
      return;
    }
    setSaving(true);
    setError("");
    const body = {
      title,
      nickname: nickname || null,
      raw_text: rawText,
      fields: linesToFields(fieldLines),
    };
    try {
      if (isNew) {
        const res = await api<{ template: { id: number } }>("/api/contracts/templates", { method: "POST", body });
        navigate(`/admin/contracts/templates/${res.template.id}/edit`, { replace: true });
      } else {
        await api(`/api/contracts/templates/${id}`, { method: "PUT", body });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="animate-pulse text-gray-400 text-sm">Loading editor...</div>;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mx-auto max-w-4xl space-y-6">
      <Link
        to="/admin/contracts/templates"
        className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800 dark:hover:text-gray-300"
      >
        <ArrowLeft className="h-4 w-4" /> Back to templates
      </Link>

      <DashboardPageHeader
        title={isNew ? "New template" : "Edit template"}
        subtitle="Use placeholders for dynamic fields. Clients fill custom fields when signing."
        actions={
          <Button variant="primary" size="sm" disabled={saving} onClick={handleSave}>
            <Save className="h-3.5 w-3.5 mr-1.5" /> {saving ? "Saving..." : "Save"}
          </Button>
        }
      />

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-900/20 dark:text-red-400">
          {error}
        </div>
      )}

      <div className="rounded-2xl border border-white/55 bg-white/72 p-5 shadow-[0_8px_32px_rgba(15,23,48,0.06)] backdrop-blur-xl backdrop-saturate-150 dark:border-white/10 dark:bg-gray-900/72 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase">Title</label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contract title"
              className="mt-1 !bg-gray-50 dark:!bg-gray-700 !border-gray-200 dark:!border-gray-600"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase">Nickname (optional)</label>
            <Input
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="Internal label"
              className="mt-1 !bg-gray-50 dark:!bg-gray-700 !border-gray-200 dark:!border-gray-600"
            />
          </div>
        </div>

        <div>
          <label className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase">Contract text</label>
          <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5 mb-2">
            Paste from Word to keep bold, italic, lists. Placeholders: {PLACEHOLDER_HINT}
          </p>
          <ContractRichEditor
            key={editorKey}
            initialContent={rawText}
            onChange={setRawText}
          />
        </div>

        <div>
          <label className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase">Custom fields (optional)</label>
          <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5 mb-1">One per line: key|Label shown to client</p>
          <Textarea
            value={fieldLines}
            onChange={(e) => setFieldLines(e.target.value)}
            placeholder={"project_name|Project name\nbudget|Budget"}
            rows={4}
            className="mt-1 !bg-gray-50 dark:!bg-gray-700 !border-gray-200 dark:!border-gray-600 font-mono text-sm"
          />
        </div>
      </div>

      {!isNew && (
        <div className="rounded-xl border border-red-200/60 dark:border-red-900/40 p-4 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-gray-800 dark:text-gray-200">Delete template</p>
            <p className="text-xs text-gray-500 dark:text-gray-400">Not available yet — templates with active contracts cannot be removed.</p>
          </div>
          <Button variant="ghost" size="sm" disabled className="text-red-500 opacity-50">
            <Trash2 className="h-3.5 w-3.5 mr-1" /> Delete
          </Button>
        </div>
      )}
    </motion.div>
  );
}
