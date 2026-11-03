import { useState, useEffect } from "react"
import { Link, useLocation } from "react-router-dom"
import { motion, AnimatePresence } from "framer-motion"
import { Cookie } from "lucide-react"
import { cn } from "@/lib/utils"
import { useLanguage } from "@/contexts/language-context"

const OWN_SITE_SLUG = "blueprintstudioworks"
const COOKIE_CONSENT_KEY = "cookie-consent"
const TRACKER_IGNORE_PATHS = "/admin,/dashboard,/login,/forgot-password,/reset-password,/accept-invite,/site-viewer,/portfolio/preview"

function needsCookieConsent() {
  if (typeof window === "undefined") return false
  try {
    return !window.localStorage.getItem(COOKIE_CONSENT_KEY)
  } catch {
    return false
  }
}

function isPublicMarketingPath(pathname: string) {
  if (pathname.startsWith("/portfolio/preview/")) return false
  if (pathname.startsWith("/admin") || pathname.startsWith("/dashboard")) return false
  return !["/login", "/forgot-password", "/reset-password", "/accept-invite", "/site-viewer"].includes(pathname)
}

function loadBlueprintTracker() {
  if (typeof document === "undefined") return
  if (document.querySelector("script[data-blueprint-tracker]")) return

  const apiBase = (import.meta.env.VITE_API_URL || "http://localhost:3001").replace(/\/$/, "")
  const script = document.createElement("script")
  script.defer = true
  // Same-origin copy from /public/tracker.js. The API route 404s in production
  // because Passenger's backend folder does not include that file.
  script.src = "/tracker.js"
  script.setAttribute("data-blueprint-tracker", "")
  script.setAttribute("data-site", OWN_SITE_SLUG)
  script.setAttribute("data-endpoint", `${apiBase}/api/analytics/event`)
  script.setAttribute("data-consent", "storage")
  script.setAttribute("data-consent-key", COOKIE_CONSENT_KEY)
  script.setAttribute("data-consent-accepted", "accepted")
  script.setAttribute("data-consent-declined", "declined")
  script.setAttribute("data-privacy-url", "/privacy")
  script.setAttribute("data-ignore-paths", TRACKER_IGNORE_PATHS)
  document.head.appendChild(script)
}

declare global {
  interface Window {
    gtag: (...args: unknown[]) => void
    dataLayer: unknown[]
  }
}

function initializeGoogleAnalytics() {
  if (typeof document === "undefined") return
  if (document.querySelector("script[src*='googletagmanager.com/gtag/js']")) return

  const script1 = document.createElement("script")
  script1.async = true
  script1.src = "https://www.googletagmanager.com/gtag/js?id=G-6D0CRGHMND"
  document.head.appendChild(script1)

  window.dataLayer = window.dataLayer || []
  window.gtag = function (...args: unknown[]) {
    window.dataLayer.push(args)
  }
  window.gtag("js", new Date())
  window.gtag("config", "G-6D0CRGHMND", {
    anonymize_ip: true,
    cookie_flags: "SameSite=None;Secure",
  })
}

export function CookieConsent() {
  // Include the banner in the first React paint. Mounting it from an effect made
  // the consent copy replace the real hero as Lighthouse's late LCP candidate.
  const [showConsent, setShowConsent] = useState(needsCookieConsent)
  const { pathname } = useLocation()
  const { translate } = useLanguage()
  const publicPath = isPublicMarketingPath(pathname)

  useEffect(() => {
    const consentGiven = localStorage.getItem(COOKIE_CONSENT_KEY)
    if (!publicPath) {
      setShowConsent(false)
      return
    }
    if (!consentGiven) {
      setShowConsent(true)
      return
    }
    setShowConsent(false)
    if (consentGiven === "accepted") {
      initializeGoogleAnalytics()
      loadBlueprintTracker()
    }
  }, [publicPath])

  const handleAccept = () => {
    localStorage.setItem(COOKIE_CONSENT_KEY, "accepted")
    initializeGoogleAnalytics()
    if (publicPath) loadBlueprintTracker()
    setShowConsent(false)
  }

  const handleDecline = () => {
    localStorage.setItem(COOKIE_CONSENT_KEY, "declined")
    setShowConsent(false)
  }

  return (
    <AnimatePresence initial={false}>
      {showConsent && publicPath ? (
        <motion.div
          role="dialog"
          aria-live="polite"
          aria-label={translate({
            ro: "Consimțământ cookie-uri",
            en: "Cookie consent",
          })}
          // Keep the first consent paint static. Animating this large mobile
          // block into view can make it replace the hero as a late LCP entry.
          initial={false}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 24, opacity: 0 }}
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-x-0 bottom-0 z-[9999]"
        >
          <div className="relative w-full overflow-hidden border-t border-[#0f1730]/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.98)_0%,rgba(238,244,252,0.96)_100%)] shadow-[0_-28px_90px_rgba(15,23,48,0.14)]">
            <div
              className="pointer-events-none absolute inset-0 opacity-[0.45] ambient-dots-field"
              aria-hidden
            />
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,transparent,rgba(44,90,180,0.35),rgba(0,208,255,0.45),rgba(122,92,255,0.35),transparent)]"
              aria-hidden
            />

            <div className="relative mx-auto flex w-full max-w-[96rem] flex-col gap-5 px-5 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-between sm:gap-8 sm:px-8 sm:py-7 md:px-12 lg:gap-10">
              <div className="flex min-w-0 items-start gap-4 sm:items-center sm:max-w-[17rem]">
                <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#07101f] text-white shadow-[0_14px_36px_-12px_rgba(7,16,31,0.55)]">
                  <div
                    className="pointer-events-none absolute inset-0 rounded-2xl bg-[linear-gradient(135deg,rgba(0,208,255,0.28),rgba(122,92,255,0.22))]"
                    aria-hidden
                  />
                  <Cookie className="relative z-10 h-5 w-5" strokeWidth={1.65} />
                </div>
                <div className="min-w-0 pt-0.5 sm:pt-0">
                  <p className="font-mono text-[0.62rem] uppercase tracking-[0.24em] text-[#2c5ab4] sm:text-[0.68rem]">
                    {translate({ ro: "Confidențialitate", en: "Privacy" })}
                  </p>
                  <p className="mt-1 font-display text-[clamp(1.05rem,2vw,1.35rem)] font-normal leading-none tracking-[-0.03em] text-[#07101f]">
                    {translate({ ro: "Cookie-uri", en: "Cookies" })}
                  </p>
                </div>
              </div>

              <div className="min-w-0 flex-1 sm:px-2">
                <p className="max-w-[52ch] font-body text-[0.78rem] leading-[1.5] text-[#4b5567] sm:hidden">
                  {translate({
                    ro: "Folosim analytics anonimizat ca să îmbunătățim site-ul.",
                    en: "We use anonymized analytics to improve this site.",
                  })}{" "}
                  <Link
                    to="/privacy"
                    className="font-medium text-[#2c5ab4] underline decoration-[#2c5ab4]/30 underline-offset-[0.2em] transition-colors hover:text-[#07101f] hover:decoration-[#07101f]/30"
                  >
                    {translate({ ro: "Politica de confidențialitate", en: "Privacy policy" })}
                  </Link>
                </p>
                <p className="hidden max-w-[52ch] font-accent text-[clamp(0.84rem,1.1vw,0.96rem)] leading-[1.65] text-[#4b5567] sm:block">
                  {translate({
                    ro: "Folosim analytics propriu și Google Analytics pentru a înțelege cum vizitatorii folosesc site-ul. Datele sunt anonimizate și ne ajută să îmbunătățim experiența.",
                    en: "We use first-party analytics and Google Analytics to understand how visitors use the site. Data is anonymized and helps us improve the experience.",
                  })}{" "}
                  <Link
                    to="/privacy"
                    className="font-medium text-[#2c5ab4] underline decoration-[#2c5ab4]/30 underline-offset-[0.2em] transition-colors hover:text-[#07101f] hover:decoration-[#07101f]/30"
                  >
                    {translate({ ro: "Politica de confidențialitate", en: "Privacy policy" })}
                  </Link>
                </p>
              </div>

              <div className="flex w-full shrink-0 flex-row gap-2.5 sm:w-auto sm:items-center">
                <button
                  type="button"
                  onClick={handleAccept}
                  className={cn(
                    "glass-button group/accept relative isolate inline-flex min-h-11 w-full items-center justify-center overflow-hidden px-6 text-[0.88rem] font-semibold text-[#0f1730] sm:w-auto",
                    "transition-transform duration-200 active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-500"
                  )}
                >
                  <span
                    className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#00d0ff]/16 to-[#7a5cff]/16 transition-opacity duration-200 group-hover/accept:opacity-70"
                    aria-hidden
                  />
                  <span className="relative z-10">
                    {translate({ ro: "Accept", en: "Accept" })}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleDecline}
                  className={cn(
                    "inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[#0f1730]/10 bg-white/70 px-6 text-[0.88rem] font-semibold text-[#07101f] sm:w-auto",
                    "transition-colors duration-200 hover:border-primary-500/30 hover:bg-white active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#07101f]/20"
                  )}
                >
                  {translate({ ro: "Refuz", en: "Decline" })}
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}
