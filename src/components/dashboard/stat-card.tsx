import { motion, useReducedMotion } from "framer-motion";
import { type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { dashCard } from "./dashboard-ui";

type StatCardProps = {
  title: string;
  value: string | number;
  subtitle?: string;
  icon?: LucideIcon;
  variant?: "default" | "primary" | "secondary" | "accent" | "green";
  className?: string;
};

const iconColors: Record<string, string> = {
  default: "bg-[#0f1730]/6 text-[#4b5567] dark:bg-gray-700 dark:text-gray-300",
  primary: "bg-primary-500/12 text-primary-700 dark:bg-primary-500/20 dark:text-primary-300",
  secondary: "bg-secondary-500/12 text-secondary-700 dark:bg-secondary-500/20 dark:text-secondary-300",
  accent: "bg-accent-500/12 text-accent-700 dark:bg-accent-500/20 dark:text-accent-300",
  green: "bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
};

export function StatCard({ title, value, subtitle, icon: Icon, variant = "default", className }: StatCardProps) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        dashCard,
        "p-5 transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-primary-500/20 hover:shadow-[0_12px_36px_rgba(15,23,48,0.08)]",
        className
      )}
    >
      <div className="flex items-start justify-between">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-[#4b5567] dark:text-gray-400">{title}</p>
          <p className="mt-1.5 font-display text-2xl font-normal tabular-nums tracking-[-0.02em] text-[#07101f] dark:text-white">
            {value}
          </p>
          {subtitle && <p className="mt-1 text-xs text-[#0f1730]/45 dark:text-gray-500">{subtitle}</p>}
        </div>
        {Icon && (
          <div className={cn("flex-shrink-0 rounded-xl p-2.5", iconColors[variant])}>
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
    </motion.div>
  );
}
