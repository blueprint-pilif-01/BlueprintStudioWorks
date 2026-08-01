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
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";

type SiteEntry = { slug: string; url: string | null; label: string | null };
type DashboardTab = "preview" | "analytics";
type AnalyticsPeriod = "7d" | "30d" | "90d";
type AnalyticsResponse = {
  hasData: boolean;
  periodDays: number;
  summary: {
    pageViews: number;
    visitors: number;
    sessions: number;
    ctaClicks: number;
    formSubmits: number;
    avgEngagementSeconds: number;
    latestEvent?: string | null;
  };
  daily: { day: string; pageViews: number; visitors: number }[];
  topPages: { page: string; views: number }[];
  referrers: { source: string; views: number }[];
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

function trackerSnippet(site: SiteEntry) {
  return `<script defer src="https://blueprint-studio-works.ro/tracker.js?v=20260621" data-blueprint-tracker data-site="${site.slug}" data-endpoint="https://api.blueprint-studio-works.ro/api/analytics/event"></script>`;
}

function percent(part: number, total: number) {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}

function formatPercent(value: number) {
  return `${Number.isFinite(value) ? value : 0}%`;
}

function LoadingPanel() {
  return (
    <div className="space-y-4" aria-busy="true">
      <div className="h-24 animate-pulse rounded-2xl bg-white dark:bg-gray-800" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <div key={item} className="h-28 animate-pulse rounded-xl bg-white dark:bg-gray-800" />
        ))}
      </div>
      <div className="h-[520px] animate-pulse rounded-2xl bg-white dark:bg-gray-800" />
    </div>
  );
}

function SiteStatusPill({ site }: { site: SiteEntry }) {
  const isExternal = Boolean(site.url);
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
      isExternal
        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
        : "bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300"
    }`}>
      <span className={`h-1.5 w-1.5 rounded-full ${isExternal ? "bg-emerald-500" : "bg-primary-500"}`} />
      {isExternal ? "External live site" : "Local preview"}
    </span>
  );
}

function MetricCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = "primary",
}: {
  title: string;
  value: string;
  subtitle?: string;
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
    <div className="rounded-xl border border-gray-200/80 dark:border-gray-700/80 bg-white dark:bg-gray-800 p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400">{title}</p>
          <p className="mt-1 text-2xl font-semibold text-gray-900 dark:text-gray-100 tabular-nums">{value}</p>
          {subtitle && <p className="mt-1 text-[11px] text-gray-400 dark:text-gray-500">{subtitle}</p>}
        </div>
        <span className={`rounded-lg p-2 ${toneClasses[tone]}`}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
    </div>
  );
}

function InsightCard({
  title,
  value,
  detail,
  icon: Icon,
}: {
  title: string;
  value: string;
  detail: string;
  icon: LucideIcon;
}) {
  return (
    <div className="rounded-xl border border-gray-200/80 dark:border-gray-700/80 bg-white dark:bg-gray-800 p-4 shadow-sm">
      <div className="flex items-center gap-3">
        <span className="rounded-lg bg-gray-100 p-2 text-gray-600 dark:bg-gray-700 dark:text-gray-300">
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400">{title}</p>
          <p className="mt-0.5 truncate text-sm font-semibold text-gray-900 dark:text-gray-100">{value}</p>
          <p className="mt-0.5 text-[11px] text-gray-400 dark:text-gray-500">{detail}</p>
        </div>
      </div>
    </div>
  );
}

function RankingCard({
  title,
  rows,
  labelKey,
  emptyLabel = "No data yet.",
}: {
  title: string;
  rows: Record<string, string | number>[];
  labelKey: string;
  emptyLabel?: string;
}) {
  const max = Math.max(...rows.map((row) => Number(row.views || 0)), 1);

  return (
    <div className="rounded-xl border border-gray-200/80 dark:border-gray-700/80 bg-white dark:bg-gray-800 p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">{title}</h3>
        <span className="text-[11px] font-medium text-gray-400 dark:text-gray-500">{rows.length} items</span>
      </div>
      <div className="mt-4 space-y-3">
        {rows.length ? rows.map((row) => {
          const views = Number(row.views || 0);
          return (
            <div key={`${title}-${row[labelKey]}`} className="space-y-1.5">
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="truncate text-gray-600 dark:text-gray-300">{String(row[labelKey])}</span>
                <span className="font-medium text-gray-900 dark:text-gray-100 tabular-nums">{formatNumber(views)}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700">
                <div className="h-full rounded-full bg-primary-500" style={{ width: `${Math.max((views / max) * 100, 5)}%` }} />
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
    <div className="rounded-xl border border-gray-200/80 dark:border-gray-700/80 bg-white dark:bg-gray-800 p-5 shadow-sm">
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
    <div className="rounded-xl border border-gray-200/80 dark:border-gray-700/80 bg-white dark:bg-gray-800 p-5 shadow-sm">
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
    <div className="rounded-xl border border-gray-200/80 dark:border-gray-700/80 bg-white dark:bg-gray-800 p-5 shadow-sm">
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

function AnalyticsPanel({ site }: { site: SiteEntry }) {
  const [period, setPeriod] = useState<AnalyticsPeriod>("30d");
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    setError("");
    api<AnalyticsResponse>(`/api/portal/analytics?site=${encodeURIComponent(site.slug)}&period=${period}`)
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load analytics"))
      .finally(() => setLoading(false));
  }, [site.slug, period]);

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="h-28 animate-pulse rounded-2xl bg-white dark:bg-gray-800" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((item) => (
            <div key={item} className="h-28 animate-pulse rounded-xl bg-white dark:bg-gray-800" />
          ))}
        </div>
        <div className="h-80 animate-pulse rounded-xl bg-white dark:bg-gray-800" />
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
  const topPage = data?.topPages?.[0];
  const topDevice = data?.devices?.[0];

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-sm dark:border-gray-700/80 dark:bg-gray-800">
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
          <div className="flex rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 p-1">
            {(["7d", "30d", "90d"] as AnalyticsPeriod[]).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setPeriod(value)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  period === value ? "bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 shadow-sm" : "text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"
                }`}
              >
                {value}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-5 grid gap-3 md:grid-cols-3">
          <InsightCard title="Top source" value={topSource?.source || "No source yet"} detail={topSource ? `${formatNumber(topSource.views)} views` : "Awaiting visitors"} icon={Globe2} />
          <InsightCard title="Top page" value={topPage?.page || "No page yet"} detail={topPage ? `${formatNumber(topPage.views)} views` : "Awaiting pageviews"} icon={Activity} />
          <InsightCard title="Main device" value={topDevice?.device || "No device yet"} detail={topDevice && summary ? `${formatPercent(percent(topDevice.views, summary.pageViews))} of views` : "Awaiting traffic"} icon={Zap} />
        </div>
      </div>

      {!data?.hasData && (
        <div className="rounded-2xl border border-amber-200/80 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-900/20 p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">No analytics collected for this site yet.</p>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-amber-900/80 dark:text-amber-200/80">
                The preview can work before analytics starts. Tracking begins after this script exists on the live client site and visitors accept analytics cookies.
              </p>
            </div>
            <span className="w-fit rounded-full bg-white/70 px-3 py-1 text-xs font-semibold text-amber-900 shadow-sm dark:bg-white/10 dark:text-amber-100">
              Slug: {site.slug}
            </span>
          </div>
          <p className="mt-4 text-sm font-medium text-amber-950 dark:text-amber-100">Tracker snippet</p>
          <code className="mt-3 block overflow-x-auto rounded-lg bg-white/80 dark:bg-gray-950/70 p-3 text-xs text-gray-800 dark:text-gray-200">
            {trackerSnippet(site)}
          </code>
        </div>
      )}

      {summary && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <MetricCard title="Page views" value={formatNumber(summary.pageViews)} subtitle={`${data?.periodDays || 30} day period`} icon={Eye} tone="primary" />
          <MetricCard title="Visitors" value={formatNumber(summary.visitors)} subtitle={`${formatPercent(percent(summary.visitors, summary.pageViews))} view reach`} icon={Users} tone="emerald" />
          <MetricCard title="Sessions" value={formatNumber(summary.sessions)} subtitle={`${formatPercent(percent(summary.sessions, summary.visitors))} per visitor`} icon={BarChart3} tone="slate" />
          <MetricCard title="CTA clicks" value={formatNumber(summary.ctaClicks)} subtitle={`${formatPercent(percent(summary.ctaClicks, summary.pageViews))} click rate`} icon={MousePointerClick} tone="amber" />
          <MetricCard title="Forms sent" value={formatNumber(summary.formSubmits)} subtitle={`${formatPercent(percent(summary.formSubmits, summary.pageViews))} form rate`} icon={FileText} tone="rose" />
          <MetricCard title="Avg. time" value={formatDuration(summary.avgEngagementSeconds)} subtitle="Per tracked page" icon={Clock3} tone="primary" />
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <TrafficChart rows={data?.daily || []} />
        {summary && <FunnelCard summary={summary} />}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid gap-4 lg:grid-cols-2">
          <RankingCard title="Top pages" rows={data?.topPages || []} labelKey="page" />
          <RankingCard title="Traffic sources" rows={data?.referrers || []} labelKey="source" />
        </div>
        <DeviceDonut rows={data?.devices || []} />
      </div>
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

  const activeSite = sites[activeIndex] || null;
  const activeSiteUrl = activeSite ? resolveAbsoluteSiteUrl(activeSite) : "";

  function openFullSite() {
    if (!activeSite) return;
    window.open(activeSiteUrl, "_blank", "noopener,noreferrer");
  }

  useEffect(() => {
    api<{ sites?: SiteEntry[]; siteSlugs?: string[] }>("/api/portal/my-sites")
      .then((r) => {
        const list = r.sites || (r.siteSlugs || []).map((s: string) => ({ slug: s, url: null, label: null }));
        setSites(list);
        if (list.length) setActiveIndex(0);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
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

  if (!sites.length) {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="rounded-2xl border border-dashed border-gray-300 bg-white p-12 text-center shadow-sm dark:border-gray-700 dark:bg-gray-800">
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
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-5">
      <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-sm dark:border-gray-700/80 dark:bg-gray-800">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div className="min-w-0">
            <Link to="/dashboard" className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200">
              <ArrowLeft className="h-4 w-4" />
              Back to overview
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-[-0.02em] text-gray-950 dark:text-gray-50">{activeSite?.label || activeSite?.slug}</h1>
              {activeSite && <SiteStatusPill site={activeSite} />}
            </div>
            <p className="mt-2 max-w-3xl truncate text-sm text-gray-500 dark:text-gray-400">
              {activeSiteUrl || "Preview and analytics for the selected site."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {activeSite && (
              <Button type="button" size="sm" variant="primary" onClick={openFullSite} className="gap-1.5">
                <ExternalLink className="h-4 w-4" />
                Open live site
              </Button>
            )}
          </div>
        </div>
        {sites.length > 1 && (
          <div className="mt-4 flex flex-wrap gap-2 border-t border-gray-100 pt-4 dark:border-gray-700">
            {sites.map((site, index) => (
              <button
                key={site.slug}
                type="button"
                onClick={() => setActiveIndex(index)}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeIndex === index
                    ? "border-primary-500 bg-primary-500 text-white"
                    : "border-gray-200 bg-gray-50 text-gray-600 hover:border-gray-300 hover:bg-white dark:border-gray-700 dark:bg-gray-900/40 dark:text-gray-300 dark:hover:bg-gray-800"
                }`}
              >
                {site.label || site.slug}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex w-full max-w-md rounded-xl border border-gray-200 bg-gray-50 p-1 dark:border-gray-700 dark:bg-gray-800">
        <button
          type="button"
          onClick={() => setActiveTab("preview")}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
            activeTab === "preview" ? "bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 shadow-sm" : "text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"
          }`}
        >
          <Monitor className="h-4 w-4" />
          Preview
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("analytics")}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
            activeTab === "analytics" ? "bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 shadow-sm" : "text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"
          }`}
        >
          <BarChart3 className="h-4 w-4" />
          Analytics
        </button>
      </div>

      {activeTab === "preview" ? (
        <div className="rounded-2xl overflow-hidden border border-gray-200/80 dark:border-gray-700/80 bg-white dark:bg-gray-800 shadow-lg">
          <div className="flex items-center gap-2 px-4 py-2.5 bg-gray-50 dark:bg-gray-700/50 border-b border-gray-100 dark:border-gray-600">
            <div className="flex gap-1">
              <div className="w-2.5 h-2.5 rounded-full bg-red-400" />
              <div className="w-2.5 h-2.5 rounded-full bg-amber-400" />
              <div className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
            </div>
            <div className="flex-1 text-center min-w-0 px-2">
              <span className="text-xs text-gray-400 dark:text-gray-500 font-mono truncate block">{activeSite?.url || activeSite?.label || activeSite?.slug}</span>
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
