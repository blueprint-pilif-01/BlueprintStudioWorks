import DOMPurify from "dompurify";
import { cn } from "@/lib/utils";
import { isContractHtml } from "@/lib/contract-content";

type ContractContentPreviewProps = {
  content: string;
  className?: string;
};

// Allow only the formatting tags a contract template actually needs. This
// strips <script>, event handlers (onerror=...), <img>, etc., so a malicious
// client name/field injected into the contract HTML cannot run JS (which would
// otherwise steal the admin's token from localStorage).
const SANITIZE_CONFIG = {
  ALLOWED_TAGS: [
    "p", "br", "strong", "b", "em", "i", "u", "s", "h1", "h2", "h3", "h4",
    "ul", "ol", "li", "blockquote", "span", "div", "hr", "table", "thead",
    "tbody", "tr", "td", "th",
  ],
  ALLOWED_ATTR: ["style", "class"],
};

export function ContractContentPreview({ content, className }: ContractContentPreviewProps) {
  if (isContractHtml(content)) {
    const safeHtml = DOMPurify.sanitize(content, SANITIZE_CONFIG);
    return (
      <div
        className={cn(
          "contract-preview text-sm",
          "[&_h2]:text-base [&_h2]:font-bold [&_h2]:mt-3 [&_h2]:mb-2",
          "[&_h3]:text-sm [&_h3]:font-semibold",
          "[&_p]:mb-3 [&_p]:leading-relaxed [&_p]:text-gray-700 dark:[&_p]:text-gray-300",
          "[&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5",
          "[&_strong]:font-semibold [&_b]:font-semibold",
          "[&_em]:italic [&_i]:italic",
          className
        )}
        dangerouslySetInnerHTML={{ __html: safeHtml }}
      />
    );
  }

  return (
    <pre className={cn("text-sm text-gray-700 dark:text-gray-300 whitespace-pre-wrap font-sans leading-relaxed", className)}>
      {content}
    </pre>
  );
}
