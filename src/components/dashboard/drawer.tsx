import { useEffect, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

type DrawerProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  footer?: ReactNode;
  children: ReactNode;
  width?: "md" | "lg";
};

/** Slide-in side panel in the dashboard light-glass theme (dark-mode aware). */
export function Drawer({
  open,
  onClose,
  title,
  description,
  footer,
  children,
  width = "md",
}: DrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[120] flex justify-end">
          <motion.div
            className="absolute inset-0 bg-[#0b1020]/45"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            aria-hidden
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={cn(
              "relative flex h-full w-full flex-col bg-[#f6f8fc] shadow-[-12px_0_48px_-16px_rgba(15,23,48,0.4)] dark:bg-gray-950",
              width === "lg" ? "sm:w-[34rem]" : "sm:w-[27rem]"
            )}
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 320 }}
          >
            <header className="flex items-start justify-between gap-4 border-b border-[#0f1730]/10 px-5 py-4 dark:border-white/10">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-[#0f1730] dark:text-gray-100">
                  {title}
                </h2>
                {description && (
                  <p className="mt-0.5 text-sm text-[#4b5567] dark:text-gray-400">
                    {description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Închide"
                className="-mr-1.5 shrink-0 rounded-lg p-1.5 text-[#4b5567] transition-colors hover:bg-[#0f1730]/5 hover:text-[#0f1730] dark:text-gray-400 dark:hover:bg-white/5 dark:hover:text-gray-200"
              >
                <X className="h-5 w-5" />
              </button>
            </header>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5">
              {children}
            </div>

            {footer && (
              <footer className="border-t border-[#0f1730]/10 px-5 py-4 dark:border-white/10">
                {footer}
              </footer>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}

type DrawerSelectProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
};

/** Labeled native select styled to match the dashboard surfaces. */
export function DrawerSelect({
  label,
  value,
  onChange,
  options,
  placeholder,
}: DrawerSelectProps) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#4b5567] dark:text-gray-400">
        {label}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full rounded-xl border border-[#0f1730]/12 bg-white px-3 text-sm text-[#0f1730] transition-colors focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-500/30 disabled:opacity-60 dark:border-white/10 dark:bg-gray-900 dark:text-gray-100"
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
