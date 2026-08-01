import { useEffect, useState } from "react"
import { motion } from "framer-motion"
import { Check } from "lucide-react"
import { Link } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { PageAmbient } from "@/components/layout/page-ambient"
import { formatCurrency, cn } from "@/lib/utils"
import { api } from "@/lib/api"
import type { Package } from "@/hooks/use-api"
import {
  ENTRANCE_EASE,
  useFixedPageReveal,
} from "@/hooks/use-fixed-page-reveal"

const ACCENT_CLASS =
  "hero-tagline-accent font-accent font-normal italic leading-[0.92] pb-[0.08em]"

const FALLBACK_PLANS = [
  {
    id: "simple",
    name_en: "Simple Website",
    price: 400,
    description_en: "For freelancers, artists, and small businesses",
    features_en: [
      "1–5 pages (Home, About, Contact, Services)",
      "Modern responsive design",
      "Hero section with CTA",
      "Working contact form",
      "Google Maps & social icons",
      "Basic SEO setup",
      "1 month of hosting included",
    ],
    is_popular: false,
  },
  {
    id: "complex",
    name_en: "Complex Website",
    price: 750,
    description_en: "For mid-sized companies and serious projects",
    features_en: [
      "5–15 dynamic pages",
      "Blog with simple admin panel",
      "Galleries, carousels, testimonials",
      "Advanced forms",
      "Advanced SEO & schema.org",
      "Google Analytics + Search Console",
      "High performance optimizations",
      "Includes everything from Simple Website",
    ],
    is_popular: false,
  },
  {
    id: "complex-backend",
    name_en: "Complex Website + Backend",
    price: 1200,
    description_en: "For projects that need advanced functionality",
    features_en: [
      "Custom Node.js / Express backend",
      "PostgreSQL or MongoDB database",
      "REST APIs for integrations",
      "Authentication & user management",
      "Content management dashboard",
      "Automated email notifications",
      "External integrations (CRM, etc.)",
      "Includes everything from Complex Website",
    ],
    is_popular: true,
  },
  {
    id: "ecommerce",
    name_en: "E-commerce",
    price: 1600,
    description_en: "For online stores and direct sales",
    features_en: [
      "Full online store (unlimited products)",
      "Shopping cart + secure checkout",
      "Stripe, PayPal & card payments",
      "Inventory and invoicing",
      "Shipping integrations",
      "Customer accounts & notifications",
      "Includes Complex Website + Backend",
    ],
    is_popular: false,
  },
]

const FALLBACK_ADDONS = [
  {
    name_en: "Premium Support",
    price: 100,
    period: "month",
    description_en: "Unlimited updates, priority assistance",
    note_en: "First month FREE. Billed at least 3 months in advance",
    original_price: null,
    is_discount: false,
    discount_label_en: null,
  },
  {
    name_en: "Hosting",
    price: 30,
    period: "month",
    description_en: "Professional hosting for your website",
    note_en: null,
    original_price: null,
    is_discount: false,
    discount_label_en: null,
  },
  {
    name_en: "Hosting + Premium Support",
    price: 120,
    period: "month",
    description_en: "Full bundle: hosting + premium support",
    note_en: null,
    original_price: 130,
    is_discount: true,
    discount_label_en: "-€10 Discount",
  },
  {
    name_en: "One Day of Updates",
    price: 40,
    period: "day",
    description_en: "A pre-scheduled day for major updates",
    note_en: "Additional fees may apply for extremely complex changes",
    original_price: null,
    is_discount: false,
    discount_label_en: null,
  },
]

function PlanPanel({
  name,
  description,
  price,
  features,
  highlighted,
  index,
}: {
  name: string
  description: string
  price: number
  features: string[]
  highlighted?: boolean
  index: number
}) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.08, duration: 0.65, ease: ENTRANCE_EASE }}
      className={cn(
        "flex h-full flex-col rounded-2xl border-2 p-5 sm:p-6 lg:p-7",
        highlighted
          ? "border-primary-500/35 bg-white/58 shadow-[0_12px_36px_-18px_rgba(0,208,255,0.35)]"
          : "border-[#0f1730]/10 bg-white/45 hover:border-primary-500/20"
      )}
    >
      <h3 className="font-display text-xl font-normal tracking-[-0.03em] text-[#0f1730]">
        {name}
      </h3>
      <p className="mt-2 text-sm leading-relaxed text-[#0f1730]/52">{description}</p>
      <p className="mt-4 font-display text-2xl tracking-[-0.03em] text-[#0f1730]">
        Starting at {formatCurrency(price)}
        <span className="ml-1 font-sans text-xs font-normal text-[#0f1730]/45">/ project</span>
      </p>

      <ul className="mt-5 flex-1 space-y-2.5">
        {features.map((feature) => (
          <li key={feature} className="flex items-start gap-2.5 text-sm text-[#0f1730]/58">
            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary-500" strokeWidth={2.5} />
            <span>{feature}</span>
          </li>
        ))}
      </ul>

      <Link to="/contact" className="mt-6 block">
        <Button variant="glass" className="w-full">
          Choose
        </Button>
      </Link>
    </motion.article>
  )
}

function AddonPanel({
  name,
  description,
  price,
  period,
  note,
  discountLabel,
  originalPrice,
  index,
}: {
  name: string
  description: string
  price: number
  period: string
  note?: string | null
  discountLabel?: string | null
  originalPrice?: number | null
  index: number
}) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.35 + index * 0.07, duration: 0.6, ease: ENTRANCE_EASE }}
      className="relative flex h-full flex-col rounded-2xl border-2 border-[#0f1730]/10 bg-white/45 p-5 sm:p-6 lg:p-7"
    >
      {discountLabel ? (
        <span className="absolute -right-2 -top-2 rounded-full bg-gradient-to-r from-green-500 to-emerald-500 px-2.5 py-0.5 text-[0.65rem] font-bold text-white shadow-md">
          {discountLabel}
        </span>
      ) : null}
      <h3 className="font-display text-lg font-normal tracking-[-0.02em] text-[#0f1730]">
        {name}
      </h3>
      <p className="mt-2 text-sm text-[#0f1730]/52">{description}</p>
      <div className="mt-4">
        {originalPrice ? (
          <p className="text-sm text-[#0f1730]/38 line-through">{formatCurrency(originalPrice)}</p>
        ) : null}
        <p className="font-display text-xl text-[#0f1730]">
          {formatCurrency(price)}
          <span className="ml-1 font-sans text-xs font-normal text-[#0f1730]/45">/ {period}</span>
        </p>
      </div>
      {note ? <p className="mt-2 text-xs font-medium text-primary-600">{note}</p> : null}
      <Link to="/contact" className="mt-auto pt-6">
        <Button variant="glass" className="w-full">
          Choose
        </Button>
      </Link>
    </motion.article>
  )
}

export function PricingPage() {
  const [plans, setPlans] = useState<Package[]>([])
  const [addons, setAddons] = useState<Package[]>([])
  const { rootRef, revealed, reduce } = useFixedPageReveal({ lateMorphReveal: true })

  useEffect(() => {
    api<{ packages: Package[] }>("/api/packages")
      .then((r) => {
        const pkgs = r.packages || []
        setPlans(pkgs.filter((p) => p.type === "plan"))
        setAddons(pkgs.filter((p) => p.type === "addon"))
      })
      .catch(() => {
        setPlans(FALLBACK_PLANS as unknown as Package[])
        setAddons(FALLBACK_ADDONS as unknown as Package[])
      })
  }, [])

  const displayPlans = plans.length ? plans : (FALLBACK_PLANS as unknown as Package[])
  const displayAddons = addons.length ? addons : (FALLBACK_ADDONS as unknown as Package[])

  return (
    <div
      ref={rootRef}
      className="relative min-h-[100dvh] bg-[#eef4fc] text-[#0f1730]"
      data-page-transition-root
    >
      <PageAmbient />

      <motion.div
        initial={reduce ? false : { opacity: 0, y: 44 }}
        animate={
          revealed
            ? { opacity: 1, y: 0 }
            : reduce
              ? { opacity: 0 }
              : { opacity: 0, y: 44 }
        }
        transition={{ duration: reduce ? 0 : 0.8, ease: ENTRANCE_EASE }}
        className="relative mx-auto w-full px-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] pb-20 pt-[max(5.25rem,calc(env(safe-area-inset-top)+3.75rem))] md:px-8 lg:px-10 xl:px-14 2xl:px-16"
      >
        <motion.header
          initial={{ opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.75, ease: ENTRANCE_EASE }}
          className="mb-12 max-w-3xl"
        >
          <p className="font-sans text-[0.68rem] font-medium uppercase tracking-[0.22em] text-[#0f1730]/38">
            Pricing
          </p>
          <h1 className="mt-3 font-display text-[clamp(2.5rem,6.5vw,4.25rem)] font-normal leading-[0.92] tracking-[-0.04em] text-[#0f1730]">
            Packages built for{" "}
            <span className={ACCENT_CLASS}>real projects.</span>
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-[#0f1730]/55 sm:text-base">
            Every site is unique. The final scope can shift depending on the needed
            functionality, content, and visual direction; we&apos;ll define the best-fitting
            solution together. These packages are initial pricing guidance and starting
            points, not fixed final quotes.
          </p>
        </motion.header>

        <div className="mb-16 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4 xl:gap-6">
          {displayPlans.map((plan, index) => {
            const name = String(plan.name_en ?? plan.name_ro ?? "")
            const desc = String(plan.description_en ?? plan.description_ro ?? "")
            const features = (plan.features_en ?? plan.features_ro ?? []) as string[]
            return (
              <PlanPanel
                key={plan.id ?? plan.slug ?? index}
                name={name}
                description={desc}
                price={plan.price}
                features={features}
                highlighted={plan.is_popular ?? false}
                index={index}
              />
            )
          })}
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25, duration: 0.7, ease: ENTRANCE_EASE }}
          className="mb-8"
        >
          <h2 className="font-display text-[clamp(1.75rem,4vw,2.5rem)] font-normal tracking-[-0.03em] text-[#0f1730]">
            Additional options
          </h2>
          <p className="mt-2 max-w-xl text-sm text-[#0f1730]/52">
            Hosting, support, and maintenance. Add what you need after launch.
          </p>
        </motion.div>

        <div className="mb-14 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4 xl:gap-6">
          {displayAddons.map((service, index) => {
            const periodRaw = service.period || "month"
            const period =
              periodRaw === "month" ? "month" : periodRaw === "day" ? "day" : String(periodRaw)
            return (
              <AddonPanel
                key={service.id ?? service.slug ?? index}
                name={String(service.name_en ?? service.name_ro ?? "")}
                description={String(service.description_en ?? service.description_ro ?? "")}
                price={service.price}
                period={period}
                note={service.note_en ?? service.note_ro}
                discountLabel={service.discount_label_en ?? service.discount_label_ro}
                originalPrice={service.original_price}
                index={index}
              />
            )
          })}
        </div>

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5, duration: 0.6 }}
          className="max-w-2xl text-sm leading-relaxed text-[#0f1730]/48"
        >
          Every package includes responsive implementation, baseline SEO, speed optimization,
          tracking (GA4), and a clear handover. Prices are ballpark starting points and can
          change as the project scope becomes clear. Not sure which fits?{" "}
          <Link to="/contact" className="font-medium text-primary-600 underline-offset-2 hover:underline">
            Start a brief
          </Link>
          .
        </motion.p>
      </motion.div>
    </div>
  )
}
