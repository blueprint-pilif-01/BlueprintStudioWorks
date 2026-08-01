export function isContractHtml(content: string): boolean {
  const trimmed = content.trim();
  return /^<[a-z][\s\S]*>/i.test(trimmed);
}

export function plainTextToHtml(text: string): string {
  const blocks = text.split(/\n{2,}/);
  return blocks
    .map((block) => {
      const lines = block.split("\n").map((line) => line.trim()).filter(Boolean);
      if (!lines.length) return "";
      return `<p>${lines.join("<br>")}</p>`;
    })
    .filter(Boolean)
    .join("");
}

export function normalizeEditorContent(content: string): string {
  if (!content.trim()) return "<p></p>";
  return isContractHtml(content) ? content : plainTextToHtml(content);
}

export function mergeContractContent(
  rawText: string,
  filled: Record<string, string> = {},
  client?: { name?: string; email?: string }
): string {
  let text = String(rawText || "");
  const replacements: Record<string, string> = {
    client_name: client?.name || filled.client_name || "",
    client_email: client?.email || filled.client_email || "",
    contract_date: new Date().toLocaleDateString("ro-RO"),
    provider_name: "Blueprint Studio Works",
    ...filled,
  };
  for (const [key, val] of Object.entries(replacements)) {
    text = text.replace(new RegExp(`\\{\\{${key}\\}\\}`, "gi"), String(val ?? ""));
  }
  text = text.replace(/\{\{provider_signature\}\}/gi, "[Semnat digital — Blueprint Studio Works]");
  return text;
}

export function contractContentToPlainText(content: string): string {
  if (!isContractHtml(content)) return content;
  return content
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<\/h[1-6]>/gi, "\n\n")
    .replace(/<\/li>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
