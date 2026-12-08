import { TabLinks } from "@/components/dashboard/kit"
import { siteHasProblem, usePulse } from "@/components/dashboard/pulse"

/** The three pages about sites, as tabs under one menu entry. */
export function SitesTabs() {
  const { monitorSites } = usePulse()
  const problems = (monitorSites || []).filter(siteHasProblem).length
  return (
    <TabLinks
      label="Site-uri"
      tabs={[
        { to: "/admin/sites", label: "Toate site-urile", end: true },
        { to: "/admin/analytics", label: "Vizite" },
        { to: "/admin/monitoring", label: "Monitorizare", count: problems, hot: true },
      ]}
    />
  )
}
