import { formatCurrency } from "@/lib/utils"

export type ContactLanguage = "ro" | "en"

export type PackageOption = {
  value: string
  label: { ro: string; en: string }
  price: number
  description?: { ro: string; en: string }
  popular?: boolean
}

export type BudgetOption = {
  value: string
  label: { ro: string; en: string }
}

export type ExtraService = {
  value: string
  label: { ro: string; en: string }
  price: number
  period: { ro: string; en: string }
  originalPrice?: number
  note?: { ro: string; en: string }
}

/** Same options as the legacy contact page — used for email payload labels. */
export const packageOptions: PackageOption[] = [
  { value: "", label: { ro: "Nu sunt sigur încă", en: "Not sure yet" }, price: 0 },
  {
    value: "simple",
    label: { ro: "Site Simplu", en: "Simple Website" },
    price: 400,
    description: { ro: "Pentru freelanceri, artiști, firme mici", en: "For freelancers, artists, and small businesses" },
  },
  {
    value: "complex",
    label: { ro: "Site Complex", en: "Complex Website" },
    price: 750,
    description: { ro: "Pentru firme medii, organizații, proiecte serioase", en: "For mid-sized companies, organizations, and serious projects" },
  },
  {
    value: "complex-backend",
    label: { ro: "Site Complex + Backend", en: "Complex Website + Backend" },
    price: 1200,
    description: { ro: "Pentru proiecte care necesită funcționalități avansate", en: "For projects that need advanced functionality" },
    popular: true,
  },
  {
    value: "ecommerce",
    label: { ro: "E-commerce", en: "E-commerce" },
    price: 1600,
    description: { ro: "Pentru magazine online și vânzări directe", en: "For online stores and direct sales" },
  },
  {
    value: "custom",
    label: { ro: "Personalizat", en: "Custom" },
    price: 0,
    description: { ro: "Preț negociabil în funcție de complexitate", en: "Price negotiated based on complexity" },
  },
]

export const budgetOptions: BudgetOption[] = [
  { value: "under-500", label: { ro: "< €500", en: "< €500" } },
  { value: "500-1000", label: { ro: "€500 – €1k", en: "€500 – €1k" } },
  { value: "1000-2000", label: { ro: "€1k – €2k", en: "€1k – €2k" } },
  { value: "2000-plus", label: { ro: "> €2k", en: "> €2k" } },
]

export const additionalServices: ExtraService[] = [
  { value: "hosting", label: { ro: "Hosting", en: "Hosting" }, price: 30, period: { ro: "lună", en: "month" } },
  {
    value: "support",
    label: { ro: "Suport Premium", en: "Premium Support" },
    price: 100,
    period: { ro: "lună", en: "month" },
    note: { ro: "Prima lună GRATUITĂ", en: "First month FREE" },
  },
  {
    value: "combo",
    label: { ro: "Hosting + Suport Premium", en: "Hosting + Premium Support" },
    price: 120,
    period: { ro: "lună", en: "month" },
    originalPrice: 130,
    note: { ro: "Reducere €10/lună", en: "€10/month discount" },
  },
]

function contactEndpoint() {
  const base = (import.meta.env.VITE_API_URL || "http://localhost:3001").replace(/\/$/, "")
  return `${base}/api/public/contact`
}

export function calculateContactTotal(selectedPackage: string, selectedServices: string[]) {
  const packagePrice = packageOptions.find((p) => p.value === selectedPackage)?.price || 0
  const servicesPrice = selectedServices.reduce((total, service) => {
    const serviceData = additionalServices.find((s) => s.value === service)
    return total + (serviceData?.price || 0)
  }, 0)
  return packagePrice + servicesPrice
}

type SubmitContactFormInput = {
  formData: FormData
  language: ContactLanguage
  selectedPackage: string
  selectedBudget: string
  selectedServices: string[]
  translate: (copy: { ro: string; en: string }) => string
}

/** POST /api/public/contact — same payload shape as the legacy contact page. */
export async function submitContactForm({
  formData,
  language,
  selectedPackage,
  selectedBudget,
  selectedServices,
  translate,
}: SubmitContactFormInput) {
  const genericError = translate({
    ro: "Nu am putut trimite formularul. Te rugăm să încerci din nou.",
    en: "We couldn't send the form. Please try again.",
  })

  const formDataObj = Object.fromEntries(formData.entries())
  const selectedPackageData = packageOptions.find((p) => p.value === selectedPackage)
  const selectedBudgetData = budgetOptions.find((b) => b.value === selectedBudget)
  const selectedServicesData = selectedServices
    .map((service) => additionalServices.find((s) => s.value === service))
    .filter((service): service is ExtraService => Boolean(service))

  const fullName = `${formDataObj.nume ?? ""} ${formDataObj.prenume ?? ""}`.trim()
  const packageLabel = selectedPackageData
    ? selectedPackageData.label[language]
    : translate({ ro: "Nu a fost selectat", en: "Not selected" })
  const packagePrice = selectedPackageData?.price
    ? `Starting at ${formatCurrency(selectedPackageData.price)}`
    : "€0"

  const formatService = (service: ExtraService) =>
    `${service.label[language]} - ${formatCurrency(service.price)}/${service.period[language]}`

  const servicesSummary =
    selectedServicesData.length > 0
      ? selectedServicesData.map(formatService).join(", ")
      : translate({ ro: "Niciun serviciu suplimentar", en: "No add-on services" })

  const total = calculateContactTotal(selectedPackage, selectedServices)
  const totalEstimate = total ? `Starting at ${formatCurrency(total)}` : "Not estimated yet"

  let description = String(formDataObj.descriere ?? "")
  if (selectedBudgetData) {
    const budgetLine = `[${translate({ ro: "Buget estimativ", en: "Estimated budget" })}: ${selectedBudgetData.label[language]}]`
    description = description ? `${budgetLine}\n\n${description}` : budgetLine
  }

  const response = await fetch(contactEndpoint(), {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      fullName,
      email: formDataObj.email,
      phone: formDataObj.telefon,
      siteName: formDataObj.siteName,
      domain: formDataObj.domain,
      packageLabel,
      packagePrice,
      servicesSummary,
      totalEstimate,
      description,
    }),
  })

  if (!response.ok) {
    const errorData = await response.json().catch(() => null)
    throw new Error(
      (errorData && typeof errorData.error === "string" && errorData.error) || genericError
    )
  }
}
