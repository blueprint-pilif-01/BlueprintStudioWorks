import { useEffect, useState } from "react"
import { motion } from "framer-motion"
import { Link, useLocation, useNavigate } from "react-router-dom"
import {
  FileSignature,
  LayoutDashboard,
  LifeBuoy,
  Package,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { PageAmbient } from "@/components/layout/page-ambient"
import { useAuth } from "@/contexts/auth-context"
import { api } from "@/lib/api"
import { cn } from "@/lib/utils"
import {
  ENTRANCE_EASE,
  useFixedPageReveal,
} from "@/hooks/use-fixed-page-reveal"

const ACCENT_CLASS =
  "hero-tagline-accent font-accent font-normal italic leading-[0.92] pb-[0.08em]"

const features = [
  {
    icon: LayoutDashboard,
    title: "Project progress",
    description: "See where your site stands, without chasing me for updates.",
  },
  {
    icon: FileSignature,
    title: "Online contracts",
    description: "Read and sign directly in the portal.",
  },
  {
    icon: Package,
    title: "Packages & services",
    description: "Hosting, support and add-ons, listed in one place.",
  },
  {
    icon: LifeBuoy,
    title: "Messages & feedback",
    description: "Send requests here and get replies in the same place.",
  },
] as const

const fieldClass = cn(
  "mt-1.5 w-full min-h-[46px] appearance-none rounded-xl border border-[#0f1730]/10",
  "bg-white/72 px-3.5 py-2.5 font-sans text-base text-[#0f1730]",
  "shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(15,23,48,0.04)]",
  "placeholder:text-[#0f1730]/28",
  "transition-[border-color,background-color,box-shadow] duration-200",
  "focus:border-primary-500/50 focus:bg-white/92 focus:outline-none focus:ring-[3px] focus:ring-primary-500/14",
  "sm:text-sm",
  "[&:-webkit-autofill]:[-webkit-text-fill-color:#0f1730]",
  "[&:-webkit-autofill]:shadow-[inset_0_0_0_1000px_rgba(255,255,255,0.94)]",
  "[&:-webkit-autofill]:[-webkit-box-shadow:inset_0_0_0_1000px_rgba(255,255,255,0.94)]"
)

const labelClass =
  "block font-sans text-[0.68rem] font-medium uppercase tracking-[0.14em] text-[#0f1730]/45"

function FeatureIcon({ icon: Icon }: { icon: typeof LayoutDashboard }) {
  return (
    <Icon
      className="mt-0.5 h-4 w-4 shrink-0 text-white drop-shadow-[0_0_0.5px_rgba(15,23,48,0.85),0_1px_4px_rgba(15,23,48,0.28)]"
      strokeWidth={1.75}
    />
  )
}

export function LoginPage() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [mode, setMode] = useState<"login" | "forgot">("login")
  const [resetSent, setResetSent] = useState(false)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const [resetLoading, setResetLoading] = useState(false)
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const { rootRef, revealed, reduce } = useFixedPageReveal({ lateMorphReveal: true })
  const from =
    (location.state as { from?: { pathname: string } })?.from?.pathname || "/dashboard"

  useEffect(() => {
    setMode(location.pathname === "/forgot-password" ? "forgot" : "login")
    setError("")
    setResetSent(false)
  }, [location.pathname])

  function showLogin() {
    setMode("login")
    setError("")
    setResetSent(false)
  }

  function showForgotPassword() {
    setMode("forgot")
    setError("")
    setResetSent(false)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError("")
    setLoading(true)
    try {
      const res = await api<{
        token: string
        user: { id: number; email: string; name?: string; role: string }
      }>("/api/auth/client/login", {
        method: "POST",
        body: { email, password },
      })
      login(res.token, {
        ...res.user,
        role: "client",
      } as { id: number; email: string; name?: string; role: "admin" | "client" })
      navigate(from, { replace: true })
    } catch (e) {
      setError(e instanceof Error ? e.message : "Login failed")
    } finally {
      setLoading(false)
    }
  }

  async function handleForgotSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!email) return
    setError("")
    setResetLoading(true)
    try {
      await api("/api/auth/forgot-password", {
        method: "POST",
        body: { email },
      })
    } catch {
      // Keep the response identical so the UI never leaks whether an email exists.
    } finally {
      setResetLoading(false)
      setResetSent(true)
    }
  }

  return (
    <div
      ref={rootRef}
      className="relative min-h-[100dvh] overflow-x-hidden bg-[#eef4fc] text-[#0f1730]"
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
        className="relative mx-auto flex min-h-[100dvh] w-full max-w-[1200px] items-center justify-center px-[max(1.25rem,env(safe-area-inset-left))] py-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(5.25rem,calc(env(safe-area-inset-top)+3.75rem))] lg:px-12 lg:py-[max(5rem,calc(env(safe-area-inset-top)+3.5rem))]"
      >
        <div className="grid w-full grid-cols-1 gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:gap-20">
          <motion.div
            initial={{ opacity: 0, y: 32 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: ENTRANCE_EASE }}
            className="order-2 hidden lg:block lg:order-1"
          >
            <p className="font-sans text-[0.68rem] font-medium uppercase tracking-[0.22em] text-[#0f1730]/38">
              The Blueprint
            </p>
            <h1 className="mt-3 font-display text-[clamp(2.25rem,5.5vw,3.75rem)] font-normal leading-[0.94] tracking-[-0.04em] text-[#0f1730]">
              Your client{" "}
              <span className={ACCENT_CLASS}>portal.</span>
            </h1>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-[#0f1730]/55 sm:text-[0.9375rem]">
              Progress, contracts, packages, and support. Everything in one place.
            </p>

            <ul className="mt-8 grid grid-cols-2 gap-x-8 gap-y-5">
              {features.map((feature, index) => (
                <motion.li
                  key={feature.title}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.12 + index * 0.08, duration: 0.55, ease: ENTRANCE_EASE }}
                  className="flex items-start gap-2.5"
                >
                  <FeatureIcon icon={feature.icon} />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-[#0f1730]">
                      {feature.title}
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-[#0f1730]/52">
                      {feature.description}
                    </span>
                  </span>
                </motion.li>
              ))}
            </ul>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 32 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08, duration: 0.8, ease: ENTRANCE_EASE }}
            className="order-1 mx-auto w-full max-w-md lg:order-2 lg:mx-0 lg:max-w-none"
          >
            <div className="mb-5 text-center lg:mb-0 lg:hidden lg:text-left">
              <p className="font-sans text-[0.68rem] font-medium uppercase tracking-[0.22em] text-[#0f1730]/38">
                The Blueprint
              </p>
              <h1 className="mt-2 font-display text-[clamp(1.85rem,7.5vw,2.35rem)] font-normal leading-[0.96] tracking-[-0.04em] text-[#0f1730]">
                Your client{" "}
                <span className={ACCENT_CLASS}>portal.</span>
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-[#0f1730]/55">
                Progress, contracts, packages, and support. Everything in one place.
              </p>
            </div>

            <div className="rounded-xl border border-white/60 bg-white/50 p-5 shadow-[0_18px_48px_-24px_rgba(15,23,48,0.22)] backdrop-blur-md sm:rounded-2xl sm:p-6 lg:p-8">
              <h2 className="font-display text-[clamp(1.35rem,4.5vw,1.5rem)] font-normal tracking-[-0.03em] text-[#0f1730] lg:text-2xl">
                {mode === "forgot" ? "Reset your password" : "Welcome back"}
              </h2>
              <p className="mt-1 text-sm text-[#0f1730]/52">
                {mode === "forgot"
                  ? resetSent
                    ? "Check your email for the reset link."
                    : "Enter your client email and we'll send you a reset link."
                  : "Sign in to your client dashboard"}
              </p>

              {mode === "forgot" ? (
                resetSent ? (
                  <div className="mt-6 space-y-5 sm:mt-7">
                    <p className="rounded-xl border border-primary-500/15 bg-primary-500/[0.08] px-4 py-3 text-sm leading-relaxed text-[#0f1730]/62">
                      If an account exists for <span className="font-medium text-[#0f1730]">{email}</span>,
                      a reset link has been sent. The link expires in 60 minutes.
                    </p>
                    <Button
                      type="button"
                      variant="primary"
                      className="w-full"
                      onClick={showLogin}
                    >
                      Back to sign in
                    </Button>
                  </div>
                ) : (
                  <form onSubmit={handleForgotSubmit} className="mt-6 space-y-4 sm:mt-7 sm:space-y-5">
                    <div>
                      <label htmlFor="email" className={labelClass}>
                        Email
                      </label>
                      <input
                        id="email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="client@example.com"
                        required
                        autoComplete="email"
                        className={fieldClass}
                      />
                    </div>
                    {error ? (
                      <p className="text-sm text-red-600">{error}</p>
                    ) : null}
                    <Button
                      type="submit"
                      variant="primary"
                      className="w-full"
                      disabled={resetLoading}
                    >
                      {resetLoading ? "Sending…" : "Send reset link"}
                    </Button>
                    <button
                      type="button"
                      onClick={showLogin}
                      className="block w-full text-center text-sm font-medium text-primary-600 underline-offset-2 hover:underline"
                    >
                      Back to sign in
                    </button>
                  </form>
                )
              ) : (
                <>
                  <form onSubmit={handleSubmit} className="mt-6 space-y-4 sm:mt-7 sm:space-y-5">
                    <div>
                      <label htmlFor="email" className={labelClass}>
                        Email
                      </label>
                      <input
                        id="email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="client@example.com"
                        required
                        autoComplete="email"
                        className={fieldClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="password" className={labelClass}>
                        Password
                      </label>
                      <input
                        id="password"
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        required
                        autoComplete="current-password"
                        className={fieldClass}
                      />
                    </div>
                    {error ? (
                      <p className="text-sm text-red-600">{error}</p>
                    ) : null}
                    <Button
                      type="submit"
                      variant="primary"
                      className="w-full"
                      disabled={loading}
                    >
                      {loading ? "Signing in…" : "Sign in"}
                    </Button>
                  </form>

                  <p className="mt-4 text-center text-sm">
                    <button
                      type="button"
                      onClick={showForgotPassword}
                      className="font-medium text-primary-600 underline-offset-2 hover:underline"
                    >
                      Forgot your password?
                    </button>
                  </p>
                </>
              )}

              <p className="mt-3 text-center text-sm text-[#0f1730]/52">
                Need access?{" "}
                <Link
                  to="/contact"
                  className="font-medium text-primary-600 underline-offset-2 hover:underline"
                >
                  Contact us
                </Link>
              </p>
            </div>
          </motion.div>
        </div>
      </motion.div>
    </div>
  )
}
