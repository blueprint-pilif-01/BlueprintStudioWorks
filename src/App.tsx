import { lazy, Suspense } from "react"
import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom"
import { Layout } from "@/components/layout/layout"
import { ErrorBoundary } from "@/components/error-boundary"
import { ScrollToTop } from "@/components/scroll-to-top"
import { CookieConsent } from "@/components/cookie-consent"
import { SeoMeta } from "@/components/seo-meta"
import { SiteLogoShell } from "@/components/layout/bare-site-shell"
import { RequireAuth } from "@/components/auth/require-auth"
import { useSmoothScroll } from "@/hooks/use-smooth-scroll"
import { usePageTransitions } from "@/hooks/use-page-transitions"
import { usePerformanceOptimization } from "@/hooks/use-performance-optimization"
import { HomePage } from "@/pages/home"

const ContactPage = lazy(() => import("@/pages/contact").then((m) => ({ default: m.ContactPage })))
const PricingPage = lazy(() => import("@/pages/pricing").then((m) => ({ default: m.PricingPage })))
const TermsPage = lazy(() => import("@/pages/terms").then((m) => ({ default: m.TermsPage })))
const PrivacyPage = lazy(() => import("@/pages/privacy").then((m) => ({ default: m.PrivacyPage })))
const ProcessPage = lazy(() => import("@/pages/process").then((m) => ({ default: m.ProcessPage })))
const PortfolioPage = lazy(() => import("@/pages/portfolio").then((m) => ({ default: m.PortfolioPage })))
const PortfolioCategoryPage = lazy(() =>
  import("@/pages/portfolio-category").then((m) => ({ default: m.PortfolioCategoryPage }))
)
const PortfolioSitePreviewPage = lazy(() =>
  import("@/pages/portfolio-site-preview").then((m) => ({ default: m.PortfolioSitePreviewPage }))
)
const SiteViewerPage = lazy(() =>
  import("@/pages/site-viewer").then((m) => ({ default: m.SiteViewerPage }))
)

// Auth
const LoginPage = lazy(() => import("@/pages/login").then(m => ({ default: m.LoginPage })))
const AdminLoginPage = lazy(() => import("@/pages/admin/login").then(m => ({ default: m.AdminLoginPage })))
const AcceptInvitePage = lazy(() => import("@/pages/accept-invite").then(m => ({ default: m.AcceptInvitePage })))
const ResetPasswordPage = lazy(() => import("@/pages/reset-password").then(m => ({ default: m.ResetPasswordPage })))
const AccountSecurityPage = lazy(() => import("@/pages/dashboard/account").then(m => ({ default: m.AccountSecurityPage })))

// Dashboards — never part of the public bundle
const DashboardLayout = lazy(() => import("@/components/dashboard/dashboard-layout").then(m => ({ default: m.DashboardLayout })))
const DashboardOverviewPage = lazy(() => import("@/pages/dashboard/overview").then(m => ({ default: m.DashboardOverviewPage })))
const DashboardMySitePage = lazy(() => import("@/pages/dashboard/my-site").then(m => ({ default: m.DashboardMySitePage })))
const DashboardContractsPage = lazy(() => import("@/pages/dashboard/contracts").then(m => ({ default: m.DashboardContractsPage })))
const DashboardContractSignPage = lazy(() => import("@/pages/dashboard/contract-sign").then(m => ({ default: m.DashboardContractSignPage })))
const DashboardPackagesPage = lazy(() => import("@/pages/dashboard/packages").then(m => ({ default: m.DashboardPackagesPage })))
const DashboardSupportPage = lazy(() => import("@/pages/dashboard/support").then(m => ({ default: m.DashboardSupportPage })))
const DashboardProgressPage = lazy(() => import("@/pages/dashboard/progress").then(m => ({ default: m.DashboardProgressPage })))
const AdminOverviewPage = lazy(() => import("@/pages/admin/overview").then(m => ({ default: m.AdminOverviewPage })))
const AdminClientsPage = lazy(() => import("@/pages/admin/clients").then(m => ({ default: m.AdminClientsPage })))
const AdminClientDetailPage = lazy(() => import("@/pages/admin/client-detail").then(m => ({ default: m.AdminClientDetailPage })))
const AdminPackagesManagePage = lazy(() => import("@/pages/admin/packages-manage").then(m => ({ default: m.AdminPackagesManagePage })))
const AdminContractsManagePage = lazy(() => import("@/pages/admin/contracts-manage").then(m => ({ default: m.AdminContractsManagePage })))
const AdminContractTemplatesPage = lazy(() => import("@/pages/admin/contract-templates").then(m => ({ default: m.AdminContractTemplatesPage })))
const AdminContractTemplateEditorPage = lazy(() => import("@/pages/admin/contract-template-editor").then(m => ({ default: m.AdminContractTemplateEditorPage })))
const AdminContractSignaturePage = lazy(() => import("@/pages/admin/contract-signature").then(m => ({ default: m.AdminContractSignaturePage })))
const AdminSitesManagePage = lazy(() => import("@/pages/admin/sites-manage").then(m => ({ default: m.AdminSitesManagePage })))
const AdminAnalyticsPage = lazy(() => import("@/pages/admin/analytics").then(m => ({ default: m.AdminAnalyticsPage })))
const AdminMonitoringPage = lazy(() => import("@/pages/admin/monitoring").then(m => ({ default: m.AdminMonitoringPage })))
const AdminFeedbackPage = lazy(() => import("@/pages/admin/feedback").then(m => ({ default: m.AdminFeedbackPage })))
const AdminActivityPage = lazy(() => import("@/pages/admin/activity").then(m => ({ default: m.AdminActivityPage })))

function RouteFallback() {
  return (
    <div className="min-h-[50vh] flex items-center justify-center" aria-busy="true">
      <div className="h-8 w-8 rounded-full border-2 border-primary-500/30 border-t-primary-500 animate-spin" />
    </div>
  )
}

function AppContent() {
  useSmoothScroll()
  usePageTransitions()
  usePerformanceOptimization()

  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        {/* Public site — blank canvas for rebrand */}
        <Route element={<Layout backgroundVariant="hero" bare />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/pricing" element={<PricingPage />} />
          <Route path="/process" element={<ProcessPage />} />
          <Route path="/portfolio" element={<PortfolioPage />} />
          <Route path="/portfolio/preview/:slug" element={<PortfolioSitePreviewPage />} />
          <Route path="/portfolio/:categoryId" element={<PortfolioCategoryPage />} />
        </Route>

        <Route element={<Layout backgroundVariant="hero" />}>
        </Route>

        {/* Auth pages - no layout */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/admin/login" element={<AdminLoginPage />} />
        <Route path="/accept-invite" element={<AcceptInvitePage />} />
        <Route path="/forgot-password" element={<LoginPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/site-viewer" element={<SiteViewerPage />} />

        {/* Client dashboard */}
        <Route
          path="/dashboard"
          element={
            <RequireAuth role="client">
              <DashboardLayout role="client" />
            </RequireAuth>
          }
        >
          <Route index element={<DashboardOverviewPage />} />
          <Route path="my-site" element={<DashboardMySitePage />} />
          <Route path="progress" element={<DashboardProgressPage />} />
          <Route path="contracts" element={<DashboardContractsPage />} />
          <Route path="contracts/:id/sign" element={<DashboardContractSignPage />} />
          <Route path="packages" element={<DashboardPackagesPage />} />
          <Route path="support" element={<DashboardSupportPage />} />
          <Route path="account" element={<AccountSecurityPage />} />
        </Route>

        {/* Admin dashboard */}
        <Route
          path="/admin"
          element={
            <RequireAuth role="admin">
              <DashboardLayout role="admin" />
            </RequireAuth>
          }
        >
          <Route index element={<AdminOverviewPage />} />
          <Route path="clients" element={<AdminClientsPage />} />
          <Route path="clients/:id" element={<AdminClientDetailPage />} />
          <Route path="packages" element={<AdminPackagesManagePage />} />
          <Route path="contracts" element={<AdminContractsManagePage />} />
          <Route path="contracts/templates" element={<AdminContractTemplatesPage />} />
          <Route path="contracts/templates/new" element={<AdminContractTemplateEditorPage />} />
          <Route path="contracts/templates/:id/edit" element={<AdminContractTemplateEditorPage />} />
          <Route path="contracts/signature" element={<AdminContractSignaturePage />} />
          <Route path="sites" element={<AdminSitesManagePage />} />
          <Route path="analytics" element={<AdminAnalyticsPage />} />
          <Route path="monitoring" element={<AdminMonitoringPage />} />
          <Route path="feedback" element={<AdminFeedbackPage />} />
          <Route path="activity" element={<AdminActivityPage />} />
          <Route path="account" element={<AccountSecurityPage />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}

function App({ RouterComponent = Router }: { RouterComponent?: typeof Router } = {}) {
  return (
    <ErrorBoundary>
      <RouterComponent>
        <SiteLogoShell>
          <SeoMeta />
          <ScrollToTop />
          <CookieConsent />
          <AppContent />
        </SiteLogoShell>
      </RouterComponent>
    </ErrorBoundary>
  )
}

export default App
