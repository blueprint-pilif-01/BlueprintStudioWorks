import type { ReactNode } from "react"
import { cn } from "@/lib/utils"
import { dashKicker, dashPanel, dashSubtitle, dashTitle } from "./dashboard-ui"

type DashboardPageHeaderProps = {
  kicker?: string
  title: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
  className?: string
}

export function DashboardPageHeader({
  kicker,
  title,
  subtitle,
  actions,
  className,
}: DashboardPageHeaderProps) {
  return (
    <div className={cn(dashPanel, "flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="min-w-0">
        {kicker ? <p className={dashKicker}>{kicker}</p> : null}
        <h1 className={cn(dashTitle, kicker && "mt-2")}>{title}</h1>
        {subtitle ? <p className={cn(dashSubtitle, "mt-3")}>{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  )
}
