import { type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { dashCard } from "./dashboard-ui";

type Column<T> = {
  key: string;
  label: string;
  render?: (row: T) => ReactNode;
};

type DataTableProps<T> = {
  columns: Column<T>[];
  data: T[];
  keyExtractor: (row: T) => string | number;
  emptyMessage?: string;
  className?: string;
};

export function DataTable<T extends Record<string, unknown>>({
  columns,
  data,
  keyExtractor,
  emptyMessage = "No data",
  className,
}: DataTableProps<T>) {
  return (
    <div className={cn(dashCard, "overflow-x-auto", className)}>
      <table className="w-full">
        <thead>
          <tr className="border-b border-[#0f1730]/6 dark:border-white/10">
            {columns.map((col) => (
              <th
                key={col.key}
                className="px-5 py-3.5 text-left font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#0f1730]/40 dark:text-gray-500"
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#0f1730]/5 dark:divide-white/8">
          {data.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-5 py-12 text-center text-sm text-[#0f1730]/45 dark:text-gray-500">
                {emptyMessage}
              </td>
            </tr>
          ) : (
            data.map((row) => (
              <tr key={keyExtractor(row)} className="transition-colors hover:bg-white/45 dark:hover:bg-gray-800/45">
                {columns.map((col) => (
                  <td key={col.key} className="px-5 py-3.5 text-sm text-[#243044] dark:text-gray-300">
                    {col.render ? col.render(row) : String(row[col.key] ?? "")}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
