import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  Monitor,
  MessageSquare,
  X,
  Send,
  CheckCircle,
  ExternalLink,
  BarChart3,
  Eye,
  Users,
  MousePointerClick,
  FileText,
  Clock3,
  Globe2,
  Smartphone,
  Laptop,
  Tablet,
  Activity,
  Zap,
  Search,
  AlertCircle,
  LogIn,
  LogOut,
  MapPin,
  Route,
  RefreshCcw,
  UserPlus,
  TrendingUp,
  TrendingDown,
  Minus,
  Target,
  Megaphone,
  Gauge,
  Bug,
  ShieldCheck,
  Bell,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { dashCard, dashToolbar, dashToolbarActive } from "@/components/dashboard/dashboard-ui";

export type SiteEntry = { slug: string; url: string | null; label: string | null };
type DashboardTab = "preview" | "analytics";
type AnalyticsPeriod = "7d" | "30d" | "90d";
type AnalyticsView = "overview" | "acquisition" | "behavior" | "quality";
type Trend = { previous: number; change: number; percentChange: number | null };
type AnalyticsResponse = {
  hasData: boolean;
  periodDays: number;
  summary: {
    pageViews: number;
    visitors: number;
    sessions: number;
    newVisitors: number;
    returningVisitors: number;
    conversions: number;
    ctaClicks: number;
    formSubmits: number;
    jsErrors: number;
    avgEngagementSeconds: number;
    latestEvent?: string | null;
  };
  comparison: {
    pageViews: Trend;
    visitors: Trend;
    sessions: Trend;
    newVisitors: Trend;
    returningVisitors: Trend;
    conversions: Trend;
    ctaClicks: Trend;
    formSubmits: Trend;
    jsErrors: Trend;
    avgEngagementSeconds: Trend;
  };
  daily: { day: string; pageViews: number; visitors: number }[];
  topPages: { page: string; views: number }[];
  referrers: { source: string; views: number }[];
  searchKeywords: { keyword: string; source: string; views: number }[];
  entryPages: { page: string; sessions: number }[];
  exitPages: { page: string; sessions: number }[];
  visitorPaths: { path: string; pages: string[]; sessions: number; pageViews: number; latestEvent?: string | null }[];
  countries: { country: string; visitors: number; views: number }[];
  contactClicksByPage: { page: string; clicks: number }[];
  goals: { goal: string; conversions: number }[];
  campaigns: { source: string; medium: string; campaign: string; content: string; term: string; views: number; visitors: number; sessions: number }[];
  scrollDepth: { threshold: number; events: number; sessions: number }[];
  formFunnel: { form: string; starts: number; progress: number; abandons: number; submits: number }[];
  outboundClicks: { destinationType: string; source: string; clicks: number }[];
  performance: {
    samples: number;
    avgLcpMs: number;
    avgCls: number;
    avgInpMs: number;
    avgLoadTimeMs: number;
    pages: { page: string; samples: number; avgLcpMs: number; avgCls: number; avgInpMs: number; avgLoadTimeMs: number }[];
  };
  jsErrors: { message: string; source: string; count: number; latestEvent?: string | null }[];
  consent: { state: string; count: number }[];
  botTraffic: { events: number; pageViews: number };
  alerts: { type: string; severity: "info" | "warning" | "critical"; title: string; detail: string }[];
  devices: { device: string; views: number }[];
};

function resolveSiteUrl(site: SiteEntry) {
  if (site.url) return site.url;
  const base = import.meta.env.BASE_URL ?? "/";
  return `${base.replace(/\/$/, "")}/client-sites/${site.slug}/index.html`;
}

function resolveAbsoluteSiteUrl(site: SiteEntry) {
  const url = resolveSiteUrl(site);
  if (typeof window === "undefined") return url;
  if (/^https?:\/\//i.test(url)) return url;
  return new URL(url, window.location.origin).href;
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("ro-RO").format(value || 0);
}

function formatDuration(seconds: number) {
  if (!seconds) return "0s";
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest ? `${minutes}m ${rest}s` : `${minutes}m`;
}

function formatMs(value: number) {
  if (!value) return "0ms";
  if (value >= 1000) return `${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}s`;
  return `${Math.round(value)}ms`;
}

function formatGoal(value: string) {
  const labels: Record<string, string> = {
    contact_page_visit: "Contact page visit",
    contact_form_submit: "Contact form submit",
    whatsapp_click: "WhatsApp click",
    phone_click: "Phone click",
    email_click: "Email click",
    contact_click: "Contact click",
    quote_request: "Quote request",
  };
  return labels[value] || value.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

function trackerSnippet(site: SiteEntry) {
  return `<script defer src="https://api.blueprint-studio-works.ro/tracker.js" data-blueprint-tracker data-site="${site.slug}" data-endpoint="https://api.blueprint-studio-works.ro/api/analytics/event"></script>`;
}

function percent(part: number, total: number) {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}

const dashMetricCard = cn(dashCard, "p-4");
const dashSectionCard = cn(dashCard, "p-5");

function formatPercent(value: number) {
  return `${Number.isFinite(value) ? value : 0}%`;
}

function formatTrendPercent(trend: Trend) {
  if (trend.percentChange === null) return "";
  const sign = trend.percentChange > 0 ? "+" : "";
  return `${sign}${trend.percentChange}%`;
}

function formatCountry(code: string) {
  const normalized = String(code || "").toUpperCase();
  if (!normalized || normalized === "UNKNOWN") return "Unknown";

  try {
    const name = new Intl.DisplayNames(["ro"], { type: "region" }).of(normalized);
    return name ? `${name} (${normalized})` : normalized;
  } catch {
    return normalized;
  }
}

function TrendBadge({ trend }: { trend?: Trend }) {
  if (!trend) return null;
  if (trend.percentChange === null || trend.change === 0) return null;
  const isUp = trend.change > 0;
  const isDown = trend.change < 0;
  const Icon = isUp ? TrendingUp : isDown ? TrendingDown : Minus;
  const classes = isUp
    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
    : isDown
      ? "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300"
      : "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400";

  return (
    <span
      className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums", classes)}
      title={`Previous period: ${formatNumber(trend.previous)}`}
    >
      <Icon className="h-3 w-3" />
      {formatTrendPercent(trend)}
    </span>
  );
}

function LoadingPanel() {
  return (
    <div className="space-y-4" aria-busy="true">
      <div className="h-24 animate-pulse rounded-2xl bg-white/72 dark:bg-gray-900/72" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <div key={item} className="h-28 animate-pulse rounded-xl bg-white/72 dark:bg-gray-900/72" />
        ))}
      </div>
      <div className="h-[520px] animate-pulse rounded-2xl bg-white/72 dark:bg-gray-900/72" />
    </div>
  );
}

function MetricCard({
  title,
  value,
  subtitle,
  trend,
  icon: Icon,
  tone = "primary",
}: {
  title: string;
  value: string;
  subtitle?: string;
  trend?: Trend;
  icon: LucideIcon;
  tone?: "primary" | "emerald" | "amber" | "rose" | "slate";
}) {
  const toneClasses = {
    primary: "bg-primary-500/10 text-primary-600 dark:text-primary-400",
    emerald: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    amber: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
    rose: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
    slate: "bg-slate-500/10 text-slate-600 dark:text-slate-400",
  };

  return (
    <div className={dashMetricCard}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400">{title}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <p className="text-2xl font-semibold text-gray-900 dark:text-gray-100 tabular-nums">{value}</p>
            <TrendBadge trend={trend} />
          </div>
          {subtitle && <p className="mt-1 text-[11px] text-gray-400 dark:text-gray-500">{subtitle}</p>}
        </div>
        <span className={`rounded-lg p-2 ${toneClasses[tone]}`}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
    </div>
  );
}

function SignalPill({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: LucideIcon;
}) {
  return (
    <div className="inline-flex min-w-0 items-center gap-2 rounded-xl border border-white/55 bg-white/55 px-3 py-2 dark:border-white/10 dark:bg-gray-900/45">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400">
        <Icon className="h-3.5 w-3.5" />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-medium text-gray-400 dark:text-gray-500">{label}</p>
        <p className="truncate text-xs font-semibold text-gray-800 dark:text-gray-100">{value}</p>
      </div>
    </div>
  );
}

function CompactMetric({
  label,
  value,
  detail,
  icon: Icon,
}: {
  label: string;
  value: string;
  detail: string;
  icon: LucideIcon;
}) {
  return (
    <div className="rounded-xl border border-white/45 bg-white/45 p-3 dark:border-white/10 dark:bg-gray-900/40">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400">{label}</p>
          <p className="mt-1 truncate text-lg font-semibold text-gray-900 dark:text-gray-100 tabular-nums">{value}</p>
          <p className="mt-0.5 truncate text-[11px] text-gray-400 dark:text-gray-500">{detail}</p>
        </div>
        <Icon className="h-4 w-4 shrink-0 text-gray-400" />
      </div>
    </div>
  );
}

function AnalyticsViewTabs({
  value,
  onChange,
}: {
  value: AnalyticsView;
  onChange: (value: AnalyticsView) => void;
}) {
  const tabs: { value: AnalyticsView; label: string }[] = [
    { value: "overview", label: "Overview" },
    { value: "acquisition", label: "Acquisition" },
    { value: "behavior", label: "Behavior" },
    { value: "quality", label: "Quality" },
  ];

  return (
    <div className={cn(dashToolbar, "flex w-full overflow-x-auto sm:w-auto")}>
      {tabs.map((tab) => (
        <button
          key={tab.value}
          type="button"
          onClick={() => onChange(tab.value)}
          className={cn(
            "whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
            value === tab.value
              ? dashToolbarActive
              : "text-[#4b5567] hover:text-[#07101f] dark:text-gray-400 dark:hover:text-gray-200"
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

function SearchKeywordsCard({
  rows,
}: {
  rows: AnalyticsResponse["searchKeywords"];
}) {
  const max = Math.max(...rows.map((row) => row.views), 1);

  return (
    <div className={dashSectionCard}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Search keywords (Google/Bing)</h3>
        <Search className="h-4 w-4 text-gray-400" />
      </div>
      <p className="mt-2 text-xs leading-relaxed text-gray-500 dark:text-gray-400">
        Capturate din Google/Bing referrer si UTM tags cand sunt disponibile. Google ascunde des keyword-ul organic.
      </p>
      <div className="mt-4 space-y-3">
        {rows.length ? rows.map((row) => (
          <div key={`${row.keyword}-${row.source}`} className="space-y-1.5">
            <div className="flex items-start justify-between gap-3 text-xs">
              <div className="min-w-0">
                <p className="truncate font-medium text-gray-700 dark:text-gray-200">{row.keyword}</p>
                <p className="truncate text-[11px] text-gray-400 dark:text-gray-500">{row.source}</p>
              </div>
              <span className="shrink-0 font-medium text-gray-900 dark:text-gray-100 tabular-nums">{formatNumber(row.views)}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700">
              <div className="h-full rounded-full bg-violet-500" style={{ width: `${Math.max((row.views / max) * 100, 5)}%` }} />
            </div>
          </div>
        )) : (
          <p className="text-sm text-gray-400 dark:text-gray-500">Nu exista keyword-uri capturate inca.</p>
        )}
      </div>
    </div>
  );
}

function RankingCard({
  title,
  rows,
  labelKey,
  valueKey = "views",
  icon: Icon,
  formatLabel,
  emptyLabel = "No data yet.",
}: {
  title: string;
  rows: Record<string, string | number>[];
  labelKey: string;
  valueKey?: string;
  icon?: LucideIcon;
  formatLabel?: (value: string) => string;
  emptyLabel?: string;
}) {
  const max = Math.max(...rows.map((row) => Number(row[valueKey] || 0)), 1);

  return (
    <div className={dashSectionCard}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">{title}</h3>
        {Icon ? <Icon className="h-4 w-4 text-gray-400" /> : <span className="text-[11px] font-medium text-gray-400 dark:text-gray-500">{rows.length} items</span>}
      </div>
      <div className="mt-4 space-y-3">
        {rows.length ? rows.map((row) => {
          const value = Number(row[valueKey] || 0);
          const label = String(row[labelKey]);
          return (
            <div key={`${title}-${row[labelKey]}`} className="space-y-1.5">
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="truncate text-gray-600 dark:text-gray-300">{formatLabel ? formatLabel(label) : label}</span>
                <span className="font-medium text-gray-900 dark:text-gray-100 tabular-nums">{formatNumber(value)}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700">
                <div className="h-full rounded-full bg-primary-500" style={{ width: `${Math.max((value / max) * 100, 5)}%` }} />
              </div>
            </div>
          );
        }) : (
          <p className="text-sm text-gray-400 dark:text-gray-500">{emptyLabel}</p>
        )}
      </div>
    </div>
  );
}

function VisitorPathsCard({ rows }: { rows: AnalyticsResponse["visitorPaths"] }) {
  return (
    <div className={dashSectionCard}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Traseu vizitatori</h3>
        <Route className="h-4 w-4 text-gray-400" />
      </div>
      <div className="mt-4 space-y-3">
        {rows.length ? rows.map((row) => (
          <div key={row.path || row.pages.join("->")} className="rounded-xl border border-gray-100 bg-white/55 p-3 dark:border-gray-800 dark:bg-gray-950/25">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1 text-xs text-gray-600 dark:text-gray-300">
                  {row.pages.map((page, index) => (
                    <span key={`${row.path}-${page}-${index}`} className="inline-flex min-w-0 items-center gap-1">
                      {index > 0 && <span className="text-gray-300 dark:text-gray-600">-&gt;</span>}
                      <span className="max-w-[12rem] truncate rounded-md bg-gray-100 px-1.5 py-0.5 font-medium dark:bg-gray-800">{page}</span>
                    </span>
                  ))}
                </div>
                <p className="mt-2 text-[11px] text-gray-400 dark:text-gray-500">{formatNumber(row.pageViews)} page views in traseu</p>
              </div>
              <span className="shrink-0 rounded-full bg-primary-50 px-2 py-0.5 text-xs font-semibold text-primary-700 dark:bg-primary-900/30 dark:text-primary-300">
                {formatNumber(row.sessions)}
              </span>
            </div>
          </div>
        )) : (
          <p className="text-sm text-gray-400 dark:text-gray-500">No visitor paths captured yet.</p>
        )}
      </div>
    </div>
  );
}

function AlertsCard({ rows }: { rows: AnalyticsResponse["alerts"] }) {
  const tone = {
    info: "border-blue-100 bg-blue-50 text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-200",
    warning: "border-amber-100 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100",
    critical: "border-rose-100 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-100",
  };

  return (
    <div className={dashSectionCard}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Alerte</h3>
        <Bell className="h-4 w-4 text-gray-400" />
      </div>
      <div className="mt-4 space-y-2">
        {rows.length ? rows.map((row) => (
          <div key={`${row.type}-${row.title}`} className={cn("rounded-xl border p-3", tone[row.severity] || tone.info)}>
            <p className="text-sm font-semibold">{row.title}</p>
            <p className="mt-1 text-xs leading-relaxed opacity-80">{row.detail}</p>
          </div>
        )) : (
          <p className="text-sm text-gray-400 dark:text-gray-500">No active alerts.</p>
        )}
      </div>
    </div>
  );
}

function CampaignsCard({ rows }: { rows: AnalyticsResponse["campaigns"] }) {
  return (
    <div className={dashSectionCard}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">UTM campaigns</h3>
        <Megaphone className="h-4 w-4 text-gray-400" />
      </div>
      <div className="mt-4 space-y-3">
        {rows.length ? rows.map((row) => (
          <div key={`${row.source}-${row.medium}-${row.campaign}-${row.content}-${row.term}`} className="rounded-xl border border-gray-100 bg-white/55 p-3 dark:border-gray-800 dark:bg-gray-950/25">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-gray-900 dark:text-gray-100">{row.campaign}</p>
                <p className="mt-1 truncate text-xs text-gray-500 dark:text-gray-400">
                  {row.source} / {row.medium}{row.content ? ` / ${row.content}` : ""}{row.term ? ` / ${row.term}` : ""}
                </p>
              </div>
              <div className="text-right text-xs tabular-nums">
                <p className="font-semibold text-gray-900 dark:text-gray-100">{formatNumber(row.visitors)}</p>
                <p className="text-gray-400 dark:text-gray-500">{formatNumber(row.views)} views</p>
              </div>
            </div>
          </div>
        )) : (
          <p className="text-sm text-gray-400 dark:text-gray-500">No UTM campaign traffic yet.</p>
        )}
      </div>
    </div>
  );
}

function ScrollDepthCard({ rows }: { rows: AnalyticsResponse["scrollDepth"] }) {
  const max = Math.max(...rows.map((row) => row.sessions), 1);

  return (
    <div className={dashSectionCard}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Scroll depth</h3>
        <Activity className="h-4 w-4 text-gray-400" />
      </div>
      <div className="mt-4 space-y-3">
        {[25, 50, 75, 100].map((threshold) => {
          const row = rows.find((item) => item.threshold === threshold);
          const sessions = row?.sessions || 0;
          return (
            <div key={threshold} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-gray-600 dark:text-gray-300">{threshold}%</span>
                <span className="font-semibold text-gray-900 dark:text-gray-100 tabular-nums">{formatNumber(sessions)}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700">
                <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.max((sessions / max) * 100, sessions ? 6 : 0)}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function FormFunnelAnalyticsCard({ rows }: { rows: AnalyticsResponse["formFunnel"] }) {
  return (
    <div className={dashSectionCard}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Form funnel</h3>
        <FileText className="h-4 w-4 text-gray-400" />
      </div>
      <div className="mt-4 space-y-4">
        {rows.length ? rows.map((row) => {
          const max = Math.max(row.starts, row.progress, row.abandons, row.submits, 1);
          return (
            <div key={row.form} className="space-y-2">
              <p className="truncate text-xs font-semibold text-gray-700 dark:text-gray-200">{row.form}</p>
              {[
                ["Start", row.starts, "bg-primary-500"],
                ["Progress", row.progress, "bg-emerald-500"],
                ["Abandon", row.abandons, "bg-amber-500"],
                ["Submit", row.submits, "bg-rose-500"],
              ].map(([label, rawValue, color]) => {
                const value = Number(rawValue);
                return (
                  <div key={`${row.form}-${label}`} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-gray-500 dark:text-gray-400">{label}</span>
                      <span className="font-semibold text-gray-900 dark:text-gray-100 tabular-nums">{formatNumber(value)}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700">
                      <div className={cn("h-full rounded-full", String(color))} style={{ width: `${Math.max((value / max) * 100, value ? 6 : 0)}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          );
        }) : (
          <p className="text-sm text-gray-400 dark:text-gray-500">No form funnel data yet.</p>
        )}
      </div>
    </div>
  );
}

function PerformanceCard({ performance }: { performance: AnalyticsResponse["performance"] }) {
  return (
    <div className={dashSectionCard}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Real-user performance</h3>
        <Gauge className="h-4 w-4 text-gray-400" />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        {[
          ["LCP", formatMs(performance.avgLcpMs)],
          ["CLS", performance.avgCls.toFixed(3)],
          ["INP", formatMs(performance.avgInpMs)],
          ["Load", formatMs(performance.avgLoadTimeMs)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-gray-50 p-3 dark:bg-gray-800/60">
            <p className="text-[11px] font-medium text-gray-400 dark:text-gray-500">{label}</p>
            <p className="mt-1 text-sm font-semibold text-gray-900 dark:text-gray-100 tabular-nums">{value}</p>
          </div>
        ))}
      </div>
      <div className="mt-4 space-y-2">
        {performance.pages.length ? performance.pages.map((row) => (
          <div key={row.page} className="flex items-center justify-between gap-3 text-xs">
            <span className="truncate text-gray-600 dark:text-gray-300">{row.page}</span>
            <span className="font-semibold text-gray-900 dark:text-gray-100 tabular-nums">{formatMs(row.avgLcpMs)}</span>
          </div>
        )) : (
          <p className="text-sm text-gray-400 dark:text-gray-500">No performance samples yet.</p>
        )}
      </div>
    </div>
  );
}

function JsErrorsCard({ rows }: { rows: AnalyticsResponse["jsErrors"] }) {
  return (
    <div className={dashSectionCard}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">JavaScript errors</h3>
        <Bug className="h-4 w-4 text-gray-400" />
      </div>
      <div className="mt-4 space-y-3">
        {rows.length ? rows.map((row) => (
          <div key={`${row.message}-${row.source}`} className="rounded-xl border border-gray-100 bg-white/55 p-3 dark:border-gray-800 dark:bg-gray-950/25">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-gray-800 dark:text-gray-100">{row.message}</p>
                <p className="mt-1 truncate text-[11px] text-gray-400 dark:text-gray-500">{row.source}</p>
              </div>
              <span className="shrink-0 text-xs font-semibold text-gray-900 dark:text-gray-100 tabular-nums">{formatNumber(row.count)}</span>
            </div>
          </div>
        )) : (
          <p className="text-sm text-gray-400 dark:text-gray-500">No JavaScript errors reported.</p>
        )}
      </div>
    </div>
  );
}

function ConsentBotCard({
  consent,
  botTraffic,
}: {
  consent: AnalyticsResponse["consent"];
  botTraffic: AnalyticsResponse["botTraffic"];
}) {
  const totalConsent = consent.reduce((sum, row) => sum + row.count, 0);
  const accepted = consent.find((row) => row.state === "accepted")?.count || 0;
  const declined = consent.find((row) => row.state === "declined")?.count || 0;

  return (
    <div className={dashSectionCard}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Consent & bots</h3>
        <ShieldCheck className="h-4 w-4 text-gray-400" />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-gray-50 p-3 dark:bg-gray-800/60">
          <p className="text-[11px] font-medium text-gray-400 dark:text-gray-500">Accept rate</p>
          <p className="mt-1 text-sm font-semibold text-gray-900 dark:text-gray-100">{formatPercent(percent(accepted, totalConsent))}</p>
        </div>
        <div className="rounded-xl bg-gray-50 p-3 dark:bg-gray-800/60">
          <p className="text-[11px] font-medium text-gray-400 dark:text-gray-500">Declined</p>
          <p className="mt-1 text-sm font-semibold text-gray-900 dark:text-gray-100 tabular-nums">{formatNumber(declined)}</p>
        </div>
        <div className="rounded-xl bg-gray-50 p-3 dark:bg-gray-800/60">
          <p className="text-[11px] font-medium text-gray-400 dark:text-gray-500">Bot events</p>
          <p className="mt-1 text-sm font-semibold text-gray-900 dark:text-gray-100 tabular-nums">{formatNumber(botTraffic.events)}</p>
        </div>
        <div className="rounded-xl bg-gray-50 p-3 dark:bg-gray-800/60">
          <p className="text-[11px] font-medium text-gray-400 dark:text-gray-500">Bot views</p>
          <p className="mt-1 text-sm font-semibold text-gray-900 dark:text-gray-100 tabular-nums">{formatNumber(botTraffic.pageViews)}</p>
        </div>
      </div>
    </div>
  );
}

function TrafficChart({ rows }: { rows: AnalyticsResponse["daily"] }) {
  const width = 720;
  const height = 250;
  const padX = 36;
  const padTop = 24;
  const padBottom = 42;
  const chartHeight = height - padTop - padBottom;
  const maxValue = Math.max(...rows.map((row) => Math.max(row.pageViews, row.visitors)), 1);

  function pointsFor(key: "pageViews" | "visitors") {
    return rows.map((row, index) => {
      const x = rows.length === 1 ? width / 2 : padX + index * ((width - padX * 2) / (rows.length - 1));
      const y = padTop + (1 - row[key] / maxValue) * chartHeight;
      return { x, y, value: row[key], day: row.day };
    });
  }

  const views = pointsFor("pageViews");
  const visitors = pointsFor("visitors");
  const viewsPolyline = views.map((point) => `${point.x},${point.y}`).join(" ");
  const visitorsPolyline = visitors.map((point) => `${point.x},${point.y}`).join(" ");
  const area = views.length
    ? `${padX},${height - padBottom} ${viewsPolyline} ${width - padX},${height - padBottom}`
    : "";

  return (
    <div className={dashSectionCard}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Traffic trend</h3>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">Page views and visitors by day</p>
        </div>
        <div className="flex items-center gap-4 text-xs">
          <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: "#2563eb" }} />Views</span>
          <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: "#10b981" }} />Visitors</span>
        </div>
      </div>
      <div className="mt-5 h-[250px] overflow-hidden">
        {rows.length ? (
          <svg viewBox={`0 0 ${width} ${height}`} className="h-full w-full" role="img" aria-label="Traffic trend chart">
            {[0, 1, 2, 3].map((line) => {
              const y = padTop + (chartHeight / 3) * line;
              return <line key={line} x1={padX} x2={width - padX} y1={y} y2={y} stroke="currentColor" className="text-gray-100 dark:text-gray-700" strokeWidth="1" />;
            })}
            <polygon points={area} fill="#3b82f6" opacity="0.1" />
            <polyline points={viewsPolyline} fill="none" stroke="#2563eb" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            <polyline points={visitorsPolyline} fill="none" stroke="#10b981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            {views.map((point) => (
              <circle key={`view-${point.day}`} cx={point.x} cy={point.y} r="4" fill="#2563eb">
                <title>{`${point.day}: ${point.value} views`}</title>
              </circle>
            ))}
            {visitors.map((point) => (
              <circle key={`visitor-${point.day}`} cx={point.x} cy={point.y} r="3" fill="#10b981">
                <title>{`${point.day}: ${point.value} visitors`}</title>
              </circle>
            ))}
            {rows.map((row, index) => {
              if (rows.length > 12 && index % Math.ceil(rows.length / 8) !== 0 && index !== rows.length - 1) return null;
              const x = rows.length === 1 ? width / 2 : padX + index * ((width - padX * 2) / (rows.length - 1));
              return (
                <text key={row.day} x={x} y={height - 16} textAnchor="middle" className="fill-gray-400 text-[11px]">
                  {row.day.slice(5)}
                </text>
              );
            })}
          </svg>
        ) : (
          <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-gray-200 text-sm text-gray-400 dark:border-gray-700 dark:text-gray-500">
            No traffic yet.
          </div>
        )}
      </div>
    </div>
  );
}

function DeviceDonut({ rows }: { rows: AnalyticsResponse["devices"] }) {
  const total = rows.reduce((sum, row) => sum + row.views, 0);
  const colors = ["#2563eb", "#10b981", "#f59e0b", "#e11d48"];
  const circumference = 2 * Math.PI * 42;
  let offset = 0;

  function iconFor(device: string) {
    if (device === "mobile") return Smartphone;
    if (device === "tablet") return Tablet;
    return Laptop;
  }

  return (
    <div className={dashSectionCard}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Device mix</h3>
        <span className="text-[11px] font-medium text-gray-400 dark:text-gray-500">{formatNumber(total)} views</span>
      </div>
      <div className="mt-5 flex items-center gap-5">
        <div className="relative h-32 w-32 shrink-0">
          <svg viewBox="0 0 100 100" className="-rotate-90">
            <circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" strokeWidth="12" className="text-gray-100 dark:text-gray-700" />
            {total > 0 && rows.map((row, index) => {
              const length = (row.views / total) * circumference;
              const segment = (
                <circle
                  key={row.device}
                  cx="50"
                  cy="50"
                  r="42"
                  fill="none"
                  stroke={colors[index % colors.length]}
                  strokeWidth="12"
                  strokeDasharray={`${length} ${circumference - length}`}
                  strokeDashoffset={-offset}
                />
              );
              offset += length;
              return segment;
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-xl font-semibold text-gray-900 dark:text-gray-100">{formatPercent(percent(rows[0]?.views || 0, total))}</span>
            <span className="text-[11px] text-gray-400 dark:text-gray-500">{rows[0]?.device || "none"}</span>
          </div>
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          {rows.length ? rows.map((row, index) => {
            const Icon = iconFor(row.device);
            return (
              <div key={row.device} className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: `${colors[index % colors.length]}18`, color: colors[index % colors.length] }}>
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <span className="truncate text-sm text-gray-600 dark:text-gray-300 capitalize">{row.device}</span>
                </div>
                <span className="text-sm font-medium text-gray-900 dark:text-gray-100">{formatPercent(percent(row.views, total))}</span>
              </div>
            );
          }) : (
            <p className="text-sm text-gray-400 dark:text-gray-500">No device data yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function FunnelCard({ summary }: { summary: AnalyticsResponse["summary"] }) {
  const steps = [
    { label: "Views", value: summary.pageViews, color: "bg-primary-500" },
    { label: "CTA clicks", value: summary.ctaClicks, color: "bg-emerald-500" },
    { label: "Forms", value: summary.formSubmits, color: "bg-amber-500" },
  ];
  const max = Math.max(summary.pageViews, summary.ctaClicks, summary.formSubmits, 1);

  return (
    <div className={dashSectionCard}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Conversion funnel</h3>
        <span className="text-[11px] font-medium text-gray-400 dark:text-gray-500">{formatPercent(percent(summary.formSubmits, summary.pageViews))} form rate</span>
      </div>
      <div className="mt-5 space-y-4">
        {steps.map((step) => (
          <div key={step.label} className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-gray-600 dark:text-gray-300">{step.label}</span>
              <span className="font-semibold text-gray-900 dark:text-gray-100 tabular-nums">{formatNumber(step.value)}</span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700">
              <div className={`h-full rounded-full ${step.color}`} style={{ width: `${Math.max((step.value / max) * 100, step.value ? 7 : 0)}%` }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AnalyticsPanel({
  site,
  endpoint = "/api/portal/analytics",
  showTrackerSnippet = true,
  emptyTitle = "No analytics collected for this site yet.",
  emptyDescription = "The preview can work before analytics starts. Tracking begins after this script exists on the live client site and visitors accept analytics cookies.",
}: {
  site: SiteEntry;
  endpoint?: string;
  showTrackerSnippet?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  const [period, setPeriod] = useState<AnalyticsPeriod>("30d");
  const [analyticsView, setAnalyticsView] = useState<AnalyticsView>("overview");
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    setError("");
    api<AnalyticsResponse>(`${endpoint}?site=${encodeURIComponent(site.slug)}&period=${period}`)
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load analytics"))
      .finally(() => setLoading(false));
  }, [endpoint, site.slug, period]);

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="h-28 animate-pulse rounded-2xl bg-white/72 dark:bg-gray-900/72" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((item) => (
            <div key={item} className="h-28 animate-pulse rounded-xl bg-white/72 dark:bg-gray-900/72" />
          ))}
        </div>
        <div className="h-80 animate-pulse rounded-xl bg-white/72 dark:bg-gray-900/72" />
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800 dark:border-red-800 dark:bg-red-900/20 dark:text-red-200">
        {error}
      </div>
    );
  }

  const summary = data?.summary;
  const topSource = data?.referrers?.[0];
  const topEntryPage = data?.entryPages?.[0];
  const topCountry = data?.countries?.[0];
  const topContactPage = data?.contactClicksByPage?.[0];
  const topDevice = data?.devices?.[0];
  const topGoal = data?.goals?.[0];
  const comparison = data?.comparison;
  const signals = [
    topSource ? { label: "Source", value: topSource.source, icon: Globe2 } : null,
    topEntryPage ? { label: "Entry", value: topEntryPage.page, icon: LogIn } : null,
    topGoal ? { label: "Goal", value: formatGoal(topGoal.goal), icon: Target } : null,
    topContactPage ? { label: "Contact from", value: topContactPage.page, icon: MousePointerClick } : null,
    topCountry && topCountry.country !== "Unknown" ? { label: "Country", value: formatCountry(topCountry.country), icon: MapPin } : null,
    topDevice ? { label: "Device", value: topDevice.device, icon: Zap } : null,
  ].filter(Boolean) as { label: string; value: string; icon: LucideIcon }[];

  return (
    <div className="space-y-4">
      <div className={dashSectionCard}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">Analytics for {site.label || site.slug}</h2>
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${data?.hasData ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300" : "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300"}`}>
                {data?.hasData ? "Live data" : "Waiting for data"}
              </span>
            </div>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Tracker slug: <span className="font-mono">{site.slug}</span></p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <AnalyticsViewTabs value={analyticsView} onChange={setAnalyticsView} />
            <div className={cn(dashToolbar, "flex")}>
              {(["7d", "30d", "90d"] as AnalyticsPeriod[]).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setPeriod(value)}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                    period === value
                      ? dashToolbarActive
                      : "text-[#4b5567] hover:text-[#07101f] dark:text-gray-400 dark:hover:text-gray-200"
                  )}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>
        </div>
        {signals.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {signals.slice(0, 5).map((signal) => (
              <SignalPill key={`${signal.label}-${signal.value}`} {...signal} />
            ))}
          </div>
        )}
      </div>

      {!data?.hasData && (
        <div className="rounded-2xl border border-amber-200/80 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-900/20 p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">{emptyTitle}</p>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-amber-900/80 dark:text-amber-200/80">
                {emptyDescription}
              </p>
            </div>
            <span className="w-fit rounded-full bg-white/70 px-3 py-1 text-xs font-semibold text-amber-900 shadow-sm dark:bg-white/10 dark:text-amber-100">
              Slug: {site.slug}
            </span>
          </div>
          {showTrackerSnippet ? (
            <>
              <p className="mt-4 text-sm font-medium text-amber-950 dark:text-amber-100">Tracker snippet</p>
              <code className="mt-3 block overflow-x-auto rounded-lg bg-white/80 dark:bg-gray-950/70 p-3 text-xs text-gray-800 dark:text-gray-200">
                {trackerSnippet(site)}
              </code>
            </>
          ) : null}
        </div>
      )}

      {summary && analyticsView === "overview" && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <MetricCard title="Page views" value={formatNumber(summary.pageViews)} trend={comparison?.pageViews} subtitle={`${data?.periodDays || 30} day period`} icon={Eye} tone="primary" />
            <MetricCard title="Visitors" value={formatNumber(summary.visitors)} trend={comparison?.visitors} subtitle={`${formatPercent(percent(summary.visitors, summary.pageViews))} view reach`} icon={Users} tone="emerald" />
            <MetricCard title="Conversions" value={formatNumber(summary.conversions)} trend={comparison?.conversions} subtitle={`${formatPercent(percent(summary.conversions, summary.pageViews))} conversion rate`} icon={Target} tone="emerald" />
            <MetricCard title="CTA clicks" value={formatNumber(summary.ctaClicks)} trend={comparison?.ctaClicks} subtitle={`${formatPercent(percent(summary.ctaClicks, summary.pageViews))} click rate`} icon={MousePointerClick} tone="amber" />
            <MetricCard title="Avg. time" value={formatDuration(summary.avgEngagementSeconds)} trend={comparison?.avgEngagementSeconds} subtitle="Per tracked page" icon={Clock3} tone="primary" />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <CompactMetric label="Sessions" value={formatNumber(summary.sessions)} detail={`${formatPercent(percent(summary.sessions, summary.visitors))} per visitor`} icon={BarChart3} />
            <CompactMetric label="New visitors" value={formatNumber(summary.newVisitors)} detail="Prima vizita detectata" icon={UserPlus} />
            <CompactMetric label="Returning" value={formatNumber(summary.returningVisitors)} detail="Au mai vizitat site-ul" icon={RefreshCcw} />
            <CompactMetric label="Forms sent" value={formatNumber(summary.formSubmits)} detail={`${formatPercent(percent(summary.formSubmits, summary.pageViews))} form rate`} icon={FileText} />
            <CompactMetric label="JS errors" value={formatNumber(summary.jsErrors)} detail="Browser reports" icon={Bug} />
          </div>

          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
            <TrafficChart rows={data?.daily || []} />
            <FunnelCard summary={summary} />
          </div>

          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
            <RankingCard title="Goals / conversii" rows={data?.goals || []} labelKey="goal" valueKey="conversions" icon={Target} formatLabel={formatGoal} emptyLabel="No conversion goals yet." />
            <AlertsCard rows={data?.alerts || []} />
          </div>
        </>
      )}

      {analyticsView === "acquisition" && (
        <>
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
            <CampaignsCard rows={data?.campaigns || []} />
            <DeviceDonut rows={data?.devices || []} />
          </div>
          <div className="grid gap-4 xl:grid-cols-3">
            <RankingCard title="Traffic sources" rows={data?.referrers || []} labelKey="source" icon={Globe2} />
            <RankingCard title="Tari" rows={data?.countries || []} labelKey="country" valueKey="visitors" icon={MapPin} formatLabel={formatCountry} emptyLabel="No country data yet." />
            <SearchKeywordsCard rows={data?.searchKeywords || []} />
          </div>
        </>
      )}

      {analyticsView === "behavior" && (
        <>
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
            <div className="grid gap-4 lg:grid-cols-2">
              <RankingCard title="Paginile cele mai vizitate" rows={data?.topPages || []} labelKey="page" icon={Activity} />
              <RankingCard title="Click Contact din pagina" rows={data?.contactClicksByPage || []} labelKey="page" valueKey="clicks" icon={MousePointerClick} emptyLabel="No Contact clicks yet." />
            </div>
            <ScrollDepthCard rows={data?.scrollDepth || []} />
          </div>
          <div className="grid gap-4 xl:grid-cols-3">
            <RankingCard title="Prima pagina pe site" rows={data?.entryPages || []} labelKey="page" valueKey="sessions" icon={LogIn} emptyLabel="No landing pages yet." />
            <RankingCard title="Pagina de iesire" rows={data?.exitPages || []} labelKey="page" valueKey="sessions" icon={LogOut} emptyLabel="No exit pages yet." />
            <RankingCard title="Outbound clicks" rows={data?.outboundClicks || []} labelKey="source" valueKey="clicks" icon={ExternalLink} emptyLabel="No outbound clicks yet." />
          </div>
          <VisitorPathsCard rows={data?.visitorPaths || []} />
        </>
      )}

      {analyticsView === "quality" && (
        <>
          <div className="grid gap-4 xl:grid-cols-3">
            <PerformanceCard performance={data?.performance || { samples: 0, avgLcpMs: 0, avgCls: 0, avgInpMs: 0, avgLoadTimeMs: 0, pages: [] }} />
            <FormFunnelAnalyticsCard rows={data?.formFunnel || []} />
            <ConsentBotCard consent={data?.consent || []} botTraffic={data?.botTraffic || { events: 0, pageViews: 0 }} />
          </div>
          <JsErrorsCard rows={data?.jsErrors || []} />
        </>
      )}
    </div>
  );
}

export function DashboardMySitePage() {
  const [sites, setSites] = useState<SiteEntry[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [activeTab, setActiveTab] = useState<DashboardTab>("preview");
  const [loadError, setLoadError] = useState("");

  const activeSite = sites[activeIndex] || null;
  const activeSiteUrl = activeSite ? resolveAbsoluteSiteUrl(activeSite) : "";

  function openFullSite() {
    if (!activeSite) return;
    window.open(activeSiteUrl, "_blank", "noopener,noreferrer");
  }

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError("");

    api<{ sites?: SiteEntry[]; siteSlugs?: string[] }>("/api/portal/my-sites")
      .then((r) => {
        if (cancelled) return;
        const list = r.sites || (r.siteSlugs || []).map((s: string) => ({ slug: s, url: null, label: null }));
        setSites(list);
        if (list.length) setActiveIndex(0);
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Could not load assigned sites");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleFeedbackSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!message.trim()) return;
    setSubmitting(true);
    try {
      await api("/api/portal/feedback", {
        method: "POST",
        body: { site_slug: activeSite?.slug || null, subject: subject.trim() || null, message: message.trim() },
      });
      setMessage("");
      setSubject("");
      setSent(true);
      setTimeout(() => setSent(false), 3000);
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <LoadingPanel />;

  if (loadError) {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} role="alert" className="mx-auto max-w-2xl rounded-2xl border border-red-200 bg-red-50 p-8 text-center shadow-sm dark:border-red-800 dark:bg-red-900/20">
        <AlertCircle className="mx-auto mb-4 h-10 w-10 text-red-500 dark:text-red-300" />
        <h1 className="text-lg font-semibold text-red-950 dark:text-red-100">Could not load assigned sites</h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-red-800 dark:text-red-200">{loadError}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-5 inline-flex items-center rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
        >
          Try again
        </button>
      </motion.div>
    );
  }

  if (!sites.length) {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mx-auto max-w-2xl rounded-2xl border border-dashed border-gray-300 bg-white p-12 text-center shadow-sm dark:border-gray-700 dark:bg-gray-800">
        <Monitor className="mx-auto mb-4 h-11 w-11 text-gray-300 dark:text-gray-600" />
        <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-100">No site assigned yet</h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-gray-500 dark:text-gray-400">
          Once an admin links a site or external URL to your account, preview and analytics will appear here.
        </p>
        <Link to="/dashboard" className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-primary-500 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-600">
          <ArrowLeft className="h-4 w-4" /> Back to overview
        </Link>
      </motion.div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className={cn(dashToolbar, "flex w-full max-w-xs sm:max-w-sm")}>
          <button
            type="button"
            onClick={() => setActiveTab("preview")}
            className={cn(
              "flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              activeTab === "preview"
                ? dashToolbarActive
                : "text-[#4b5567] hover:text-[#07101f] dark:text-gray-400 dark:hover:text-gray-200"
            )}
          >
            <Monitor className="h-4 w-4" />
            Preview
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("analytics")}
            className={cn(
              "flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              activeTab === "analytics"
                ? dashToolbarActive
                : "text-[#4b5567] hover:text-[#07101f] dark:text-gray-400 dark:hover:text-gray-200"
            )}
          >
            <BarChart3 className="h-4 w-4" />
            Analytics
          </button>
        </div>

        {sites.length > 1 && (
          <div className={cn(dashToolbar, "flex flex-wrap gap-1")}>
            {sites.map((site, index) => (
              <button
                key={site.slug}
                type="button"
                onClick={() => setActiveIndex(index)}
                className={cn(
                  "rounded-lg px-3 py-2 text-xs font-semibold transition-colors",
                  activeIndex === index
                    ? dashToolbarActive
                    : "text-[#4b5567] hover:text-[#07101f] dark:text-gray-400 dark:hover:text-gray-200"
                )}
              >
                {site.label || site.slug}
              </button>
            ))}
          </div>
        )}
      </div>

      {activeTab === "preview" ? (
        <div className="overflow-hidden rounded-2xl border border-white/55 bg-white/72 shadow-[0_8px_32px_rgba(15,23,48,0.06)] backdrop-blur-xl dark:border-white/10 dark:bg-gray-900/72">
          <div className="flex items-center gap-2 border-b border-white/45 bg-white/55 px-4 py-2.5 dark:border-white/10 dark:bg-gray-900/55">
            <div className="flex gap-1">
              <div className="w-2.5 h-2.5 rounded-full bg-red-400" />
              <div className="w-2.5 h-2.5 rounded-full bg-amber-400" />
              <div className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
            </div>
            <div className="flex-1 text-center min-w-0 px-2">
              <span className="text-xs text-gray-400 dark:text-gray-500 font-mono truncate block">{activeSite?.label || activeSite?.slug}</span>
            </div>
            {activeSite && (
              <button
                type="button"
                onClick={openFullSite}
                className="rounded-md p-1.5 text-gray-400 hover:text-primary-600 hover:bg-white dark:hover:bg-gray-600 transition-colors"
                title="Open in browser"
                aria-label="Open site in browser"
              >
                <ExternalLink className="h-4 w-4" />
              </button>
            )}
          </div>
          {activeSite && (
            <iframe
              src={resolveSiteUrl(activeSite)}
              title="Client site preview"
              allow={activeSite.slug === 'biserica-vertical' ? "accelerometer 'self'; gyroscope 'self'" : undefined}
              className="w-full h-[calc(100vh-14rem)] min-h-[500px] border-0"
              sandbox="allow-scripts allow-same-origin allow-popups"
              referrerPolicy="no-referrer"
            />
          )}
        </div>
      ) : activeSite ? (
        <AnalyticsPanel site={activeSite} />
      ) : null}

      {/* Floating feedback button */}
      <button
        onClick={() => setFeedbackOpen(true)}
        className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-full bg-primary-500 text-white px-4 py-3 shadow-lg hover:bg-primary-600 transition-colors"
        title="Give feedback about this site"
      >
        <MessageSquare className="h-5 w-5" />
        <span className="font-medium">Feedback</span>
      </button>

      {/* Feedback panel */}
      <AnimatePresence>
        {feedbackOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm"
              onClick={() => setFeedbackOpen(false)}
            />
            <motion.div
              initial={{ x: 320 }}
              animate={{ x: 0 }}
              exit={{ x: 320 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-md bg-white dark:bg-gray-800 shadow-xl border-l border-gray-200 dark:border-gray-700"
            >
              <div className="flex flex-col h-full">
                <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 dark:border-gray-700">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="h-5 w-5 text-primary-500 dark:text-primary-400" />
                    <h2 className="font-semibold text-gray-900 dark:text-gray-100">Feedback pentru {activeSite?.label || activeSite?.slug}</h2>
                  </div>
                  <button
                    onClick={() => setFeedbackOpen(false)}
                    aria-label="Close feedback panel"
                    className="p-2 rounded-lg text-gray-500 hover:text-gray-700 hover:bg-gray-100 dark:text-gray-400 dark:hover:text-gray-200 dark:hover:bg-gray-700"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <form onSubmit={handleFeedbackSubmit} className="flex-1 flex flex-col p-5 overflow-auto">
                  <div className="space-y-4">
                    <div>
                      <label className="text-xs font-medium text-gray-500 dark:text-gray-400">Site</label>
                      <p className="mt-0.5 text-sm font-medium text-gray-900 dark:text-gray-100">{activeSite?.label || activeSite?.slug}</p>
                    </div>
                    <div>
                      <label htmlFor="feedback-subject" className="text-xs font-medium text-gray-500 dark:text-gray-400">Subject</label>
                      <Input
                        id="feedback-subject"
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder="What is this about?"
                        className="mt-1 !bg-gray-50 dark:!bg-gray-700 !border-gray-200 dark:!border-gray-600"
                      />
                    </div>
                    <div>
                      <label htmlFor="feedback-message" className="text-xs font-medium text-gray-500 dark:text-gray-400">Mesaj</label>
                      <Textarea
                        id="feedback-message"
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="Descrie modificările, corectările sau îmbunătățirile pe care le dorești..."
                        rows={5}
                        className="mt-1 !bg-gray-50 dark:!bg-gray-700 !border-gray-200 dark:!border-gray-600"
                      />
                    </div>
                  </div>
                  <div className="mt-6 flex items-center gap-3">
                    <Button type="submit" size="sm" variant="primary" disabled={submitting || !message.trim()}>
                      <Send className="h-3.5 w-3.5 mr-1" />
                      {submitting ? "Sending..." : "Send"}
                    </Button>
                    {sent && (
                      <span role="status" className="text-xs text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                        <CheckCircle className="h-3.5 w-3.5" /> Sent!
                      </span>
                    )}
                  </div>
                </form>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
