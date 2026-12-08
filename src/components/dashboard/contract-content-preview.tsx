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

/**
 * The contract as the client will read and sign it. It draws its own sheet of
 * paper (white, dark ink, a thin rule) in both themes, so it needs no white box
 * around it; styles are in dashboard-contracts.css (.bp-ctr-paper).
 */
export function ContractContentPreview({ content, className }: ContractContentPreviewProps) {
  if (isContractHtml(content)) {
    const safeHtml = DOMPurify.sanitize(content, SANITIZE_CONFIG);
    return <div className={cn("contract-preview bp-ctr-paper", className)} dangerouslySetInnerHTML={{ __html: safeHtml }} />;
  }

  return <pre className={cn("contract-preview bp-ctr-paper", className)}>{content}</pre>;
}
