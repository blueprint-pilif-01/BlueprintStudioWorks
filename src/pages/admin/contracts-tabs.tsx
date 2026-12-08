import { TabLinks } from "@/components/dashboard/kit"
import { usePulse } from "@/components/dashboard/pulse"

/** Contracts, their templates and the provider's signature, as tabs under one menu entry. */
export function ContractsTabs() {
  const { counts } = usePulse()
  return (
    <TabLinks
      label="Contracte"
      tabs={[
        { to: "/admin/contracts", label: "Contracte", end: true, count: counts.contracts, hot: true },
        { to: "/admin/contracts/templates", label: "Șabloane" },
        { to: "/admin/contracts/signature", label: "Semnătura mea" },
      ]}
    />
  )
}
