import { useLayoutEffect, useRef, useState, useEffect } from "react"
import { motion, useReducedMotion } from "framer-motion"
import { ArrowUpRight, Check, Instagram, Mail, MapPin, Phone } from "lucide-react"
import { FormSubmit } from "@/components/ui/form-submit"
import { buttonVariants } from "@/components/ui/button"
import { PageAmbient } from "@/components/layout/page-ambient"
import { cn } from "@/lib/utils"
import {
  ENTRANCE_EASE,
  useFixedPageReveal,
} from "@/hooks/use-fixed-page-reveal"
import {
  packageOptions,
  submitContactForm,
} from "@/lib/contact-form"

const LANG = "en" as const

const ACCENT_CLASS =
  "hero-tagline-accent font-accent font-normal italic leading-[0.92] pb-[0.08em]"

const contactLinks = [
  {
    icon: Mail,
    label: "Email",
    value: "blueprintstudioworks@gmail.com",
    href: "mailto:blueprintstudioworks@gmail.com",
  },
  {
    icon: Phone,
    label: "Phone",
    value: "+40 749 084 150",
    href: "tel:+40749084150",
  },
  {
    icon: MapPin,
    label: "Location",
    value: "Timișoara, Romania",
    href: "https://maps.google.com/?q=Timi%C8%99oara%2C%20Rom%C3%A2nia",
  },
  {
    icon: Instagram,
    label: "Instagram",
    value: "@blueprint_studio_works",
    href: "https://www.instagram.com/blueprint_studio_works/",
  },
] as const

function ContactIcon({ icon: Icon }: { icon: typeof Mail }) {
  return (
    <Icon
      className="mt-0.5 h-4 w-4 shrink-0 text-white drop-shadow-[0_0_0.5px_rgba(15,23,48,0.85),0_1px_4px_rgba(15,23,48,0.28)]"
      strokeWidth={1.75}
    />
  )
}

function TermsCheckbox({
  id,
  children,
}: {
  id: string
  children: React.ReactNode
}) {
  return (
    <label
      htmlFor={id}
      className="flex max-w-lg cursor-pointer items-start gap-3 text-xs leading-relaxed text-[#0f1730]/55 sm:text-[0.8125rem]"
    >
      <input type="checkbox" id={id} name="terms" value="true" required className="peer sr-only" />
      <span
        aria-hidden
        className={cn(
          "mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-[5px] border transition-all duration-200",
          "border-[#0f1730]/18 bg-white/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.95)]",
          "peer-checked:border-primary-500 peer-checked:bg-primary-500 peer-checked:shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_4px_12px_-4px_rgba(0,208,255,0.55)]",
          "peer-focus-visible:ring-2 peer-focus-visible:ring-primary-500/45 peer-focus-visible:ring-offset-2",
          "[&_svg]:opacity-0 peer-checked:[&_svg]:opacity-100"
        )}
      >
        <Check className="h-2.5 w-2.5 text-white transition-opacity duration-150" strokeWidth={3} />
      </span>
      <span>{children}</span>
    </label>
  )
}

function SelectPill({
  label,
  selected,
  onClick,
}: {
  label: string
  selected: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        buttonVariants({
          variant: selected ? "primary" : "glass",
          size: "sm",
        }),
        "font-medium"
      )}
    >
      {label}
    </button>
  )
}

function FieldLabel({
  children,
  htmlFor,
}: {
  children: React.ReactNode
  htmlFor?: string
}) {
  const className =
    "mb-1.5 block font-sans text-[0.68rem] font-medium uppercase tracking-[0.16em] text-[#0f1730]/42"

  if (htmlFor) {
    return (
      <label htmlFor={htmlFor} className={className}>
        {children}
      </label>
    )
  }

  return (
    <span className={className}>
      {children}
    </span>
  )
}

const fieldClass =
  "w-full border-0 border-b border-[#0f1730]/14 bg-transparent py-2 font-sans text-base text-[#0f1730] placeholder:text-[#0f1730]/28 focus:border-primary-500/55 focus:outline-none focus:ring-0 transition-colors sm:py-1.5 sm:text-[clamp(0.8125rem,1.1vw,0.875rem)]"

const CONTACT_FIT_MIN_SCALE = 0.58

const MOBILE_LAYOUT_QUERY = "(max-width: 767px)"

function useMobileLayout() {
  const [mobile, setMobile] = useState(
    () => typeof window !== "undefined" && window.matchMedia(MOBILE_LAYOUT_QUERY).matches
  )

  useEffect(() => {
    const mq = window.matchMedia(MOBILE_LAYOUT_QUERY)
    const update = () => setMobile(mq.matches)
    mq.addEventListener("change", update)
    return () => mq.removeEventListener("change", update)
  }, [])

  return mobile
}

function useContactFitScale(
  viewportRef: React.RefObject<HTMLElement | null>,
  contentRef: React.RefObject<HTMLElement | null>,
  ready: boolean,
  disabled: boolean
) {
  const [scale, setScale] = useState(1)
  const [overflows, setOverflows] = useState(false)

  useLayoutEffect(() => {
    if (disabled) {
      setScale(1)
      setOverflows(false)
      return
    }

    const viewport = viewportRef.current
    const content = contentRef.current
    if (!viewport || !content) return

    const measure = () => {
      const availableH = viewport.clientHeight
      const availableW = viewport.clientWidth
      const contentH = content.scrollHeight
      const contentW = content.scrollWidth
      const next = Math.min(1, availableH / contentH, availableW / contentW)
      const clamped = Math.max(CONTACT_FIT_MIN_SCALE, next)
      setScale(clamped)
      setOverflows(clamped === CONTACT_FIT_MIN_SCALE && contentH * clamped > availableH - 1)
    }

    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(viewport)
    ro.observe(content)
    window.addEventListener("resize", measure)
    window.visualViewport?.addEventListener("resize", measure)

    return () => {
      ro.disconnect()
      window.removeEventListener("resize", measure)
      window.visualViewport?.removeEventListener("resize", measure)
    }
  }, [viewportRef, contentRef, ready, disabled])

  return { scale, overflows }
}

function ContactLinksMobile() {
  return (
    <section className="w-full rounded-2xl border border-[#0f1730]/8 bg-white/60 p-4 shadow-[0_8px_32px_-20px_rgba(15,23,48,0.18)] backdrop-blur-sm">
      <p className="font-mono text-[0.62rem] uppercase tracking-[0.22em] text-[#0f1730]/38">
        Direct contact
      </p>
      <p className="mt-2 text-sm leading-relaxed text-[#0f1730]/58">
        Prefer a quick call or email instead of the form?
      </p>
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        {contactLinks.map((link) => {
          const Icon = link.icon
          return (
            <a
              key={link.href}
              href={link.href}
              target={link.href.startsWith("http") ? "_blank" : undefined}
              rel={link.href.startsWith("http") ? "noopener noreferrer" : undefined}
              className="group flex min-h-[5.5rem] flex-col justify-between rounded-xl border border-[#0f1730]/8 bg-white/85 p-3 transition-colors hover:border-primary-500/25 hover:bg-white"
            >
              <Icon className="h-4 w-4 text-[#0f1730]/72" strokeWidth={1.75} />
              <span className="min-w-0">
                <span className="block text-[0.62rem] font-medium uppercase tracking-[0.14em] text-[#0f1730]/38">
                  {link.label}
                </span>
                <span className="mt-1 block truncate text-xs leading-snug text-[#0f1730]/78">
                  {link.value}
                </span>
              </span>
            </a>
          )
        })}
      </div>
    </section>
  )
}

function ContactLinksDesktop() {
  return (
    <aside className="mx-auto w-full max-w-md shrink-0 text-center lg:mx-0 lg:max-w-none lg:pt-2 lg:text-left">
      <p className="font-sans text-[0.68rem] font-medium uppercase tracking-[0.22em] text-[#0f1730]/38">
        Contact
      </p>
      <p className="mx-auto mt-2 max-w-[16ch] font-display text-[clamp(1rem,2vw,1.5rem)] font-normal leading-[1.08] tracking-[-0.03em] text-[#0f1730]/88 lg:mx-0">
        Got a project? Skip the cold email and write me directly.
      </p>

      <ul className="mt-4 space-y-3 lg:mt-6 lg:space-y-4 lg:text-left">
        {contactLinks.map((link) => {
          const Icon = link.icon
          return (
            <li key={link.href}>
              <a
                href={link.href}
                target={link.href.startsWith("http") ? "_blank" : undefined}
                rel={link.href.startsWith("http") ? "noopener noreferrer" : undefined}
                className="group mx-auto flex max-w-sm items-start gap-2.5 text-left text-[#0f1730]/72 transition-colors hover:text-[#0f1730] lg:mx-0 lg:max-w-none"
              >
                <ContactIcon icon={Icon} />
                <span className="min-w-0">
                  <span className="block text-[0.65rem] font-medium uppercase tracking-[0.14em] text-[#0f1730]/38">
                    {link.label}
                  </span>
                  <span className="mt-0.5 block text-sm leading-snug">{link.value}</span>
                </span>
                <ArrowUpRight className="ml-auto h-3.5 w-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-50" />
              </a>
            </li>
          )
        })}
      </ul>
    </aside>
  )
}

export function ContactPage() {
  const [selectedPackage, setSelectedPackage] = useState("")
  const viewportRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const reduce = useReducedMotion()
  const isMobile = useMobileLayout()
  const { rootRef, revealed, reduce: revealReduce } = useFixedPageReveal({ lateMorphReveal: true })
  const { scale, overflows } = useContactFitScale(viewportRef, contentRef, revealed, isMobile)

  const resetSelections = () => {
    setSelectedPackage("")
  }

  const handleFormSubmit = async (formData: FormData) => {
    try {
      await submitContactForm({
        formData,
        language: LANG,
        selectedPackage,
        selectedBudget: "",
        selectedServices: [],
        translate: (copy) => copy.en,
      })
    } catch (error) {
      console.error("Contact form error:", error)
      throw error
    }
  }

  return (
    <div
      ref={rootRef}
      className={cn(
        "fixed inset-0 z-[20] min-h-[100dvh] overflow-x-hidden bg-[#eef4fc] text-[#0f1730]",
        isMobile || overflows ? "overflow-y-auto overscroll-y-contain" : "overflow-y-hidden"
      )}
      data-page-transition-root
      data-lenis-prevent={isMobile || overflows ? "" : undefined}
    >
      <PageAmbient />

      <div
        ref={viewportRef}
        className={cn(
          "relative mx-auto w-full max-w-[min(1240px,100%)] px-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(5rem,calc(env(safe-area-inset-top)+3.25rem))] sm:px-[max(1.25rem,env(safe-area-inset-left))] sm:pr-[max(1.25rem,env(safe-area-inset-right))] sm:pt-[max(5.25rem,calc(env(safe-area-inset-top)+3.75rem))]",
          !isMobile && "flex h-full items-center justify-center pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        )}
      >
        <motion.div
          initial={revealReduce ? false : { opacity: 0, y: isMobile ? 24 : 44 }}
          animate={
            revealed
              ? { opacity: 1, y: 0 }
              : revealReduce
                ? { opacity: 0 }
                : { opacity: 0, y: isMobile ? 24 : 44 }
          }
          transition={{ duration: revealReduce ? 0 : 0.8, ease: ENTRANCE_EASE }}
          className="w-full"
        >
          <div
            ref={contentRef}
            className={cn(
              "origin-top",
              !isMobile && !reduce && scale < 1 && "origin-center transition-transform duration-300 ease-out"
            )}
            style={
              !isMobile && scale < 1 ? { transform: `scale(${scale})` } : undefined
            }
          >
        <div className="grid w-full grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(200px,260px)_minmax(0,1fr)] lg:gap-x-10 xl:gap-x-14">
        <div className="order-1 mx-auto flex w-full min-w-0 max-w-3xl flex-col lg:order-2 lg:mx-0 lg:max-w-none">
          <header className="shrink-0 text-left">
            <h1 className="font-display text-[clamp(2rem,8.5vw,3.75rem)] font-normal leading-[0.92] tracking-[-0.04em] text-[#0f1730] sm:text-[clamp(1.75rem,4.8vw,3.75rem)]">
              Let&apos;s
              {!isMobile ? <br /> : " "}
              start{" "}
              <span className={ACCENT_CLASS}>the blueprint.</span>
            </h1>
            <p className="mt-3 max-w-xl text-[clamp(0.875rem,3.8vw,0.9375rem)] leading-relaxed text-[#0f1730]/55 sm:text-[clamp(0.8125rem,1.35vw,0.9375rem)]">
              I&apos;m always looking for new projects. Tell me what you have in mind and you&apos;ll
              get a reply within 2-5 days.
            </p>
          </header>

          <FormSubmit
            onSubmit={handleFormSubmit}
            onSuccess={resetSelections}
            submitVariant="primary"
            submitText="Send"
            successText="Message sent! I'll reply as soon as possible."
            className="mt-5 flex flex-col gap-4 sm:mt-5 sm:gap-[clamp(0.75rem,1.8vh,1.1rem)] [&>div:last-child]:mt-1"
            submitButtonClassName="min-h-12 w-full min-w-0 self-stretch sm:min-w-[140px] sm:w-auto sm:self-center lg:self-start"
          >
            <div className="grid shrink-0 gap-4 sm:grid-cols-2 sm:gap-x-5 sm:gap-y-3">
              <div>
                <FieldLabel htmlFor="prenume">First name</FieldLabel>
                <input id="prenume" name="prenume" required className={fieldClass} />
              </div>
              <div>
                <FieldLabel htmlFor="nume">Last name</FieldLabel>
                <input id="nume" name="nume" required className={fieldClass} />
              </div>
              <div>
                <FieldLabel htmlFor="email">Email</FieldLabel>
                <input id="email" name="email" type="email" required className={fieldClass} />
              </div>
              <div>
                <FieldLabel htmlFor="telefon">Phone</FieldLabel>
                <input
                  id="telefon"
                  name="telefon"
                  type="tel"
                  required
                  placeholder="+40 …"
                  className={fieldClass}
                />
              </div>
              <div>
                <FieldLabel htmlFor="siteName">Project</FieldLabel>
                <input id="siteName" name="siteName" className={fieldClass} />
              </div>
              <div>
                <FieldLabel htmlFor="domain">Domain</FieldLabel>
                <input
                  id="domain"
                  name="domain"
                  placeholder="e.g. brand.com"
                  className={fieldClass}
                />
              </div>
            </div>

            <div className="min-h-0 shrink">
              <FieldLabel htmlFor="descriere">About the project</FieldLabel>
              <textarea
                id="descriere"
                name="descriere"
                rows={2}
                placeholder="Goal, audience, features, timeline…"
                className={cn(fieldClass, "min-h-[3.25rem] resize-none leading-relaxed sm:min-h-[3.75rem]")}
              />
            </div>

            <div className="shrink-0 space-y-2.5">
              <FieldLabel>I&apos;m interested in…</FieldLabel>
              <div className="flex flex-wrap justify-start gap-2">
                {packageOptions.map((option) => (
                  <SelectPill
                    key={option.value || "unsure"}
                    label={option.label[LANG]}
                    selected={selectedPackage === option.value}
                    onClick={() => setSelectedPackage(option.value)}
                  />
                ))}
              </div>
            </div>

            <TermsCheckbox id="terms">
              I agree to the{" "}
              <a
                href="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[#0f1730] underline underline-offset-2 hover:text-primary-600"
              >
                privacy policy
              </a>
              .
            </TermsCheckbox>
          </FormSubmit>
        </div>

        <div className="order-2 w-full lg:order-1">
          {isMobile ? <ContactLinksMobile /> : <ContactLinksDesktop />}
        </div>
        </div>
          </div>
        </motion.div>
      </div>
    </div>
  )
}
