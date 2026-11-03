import { useEffect, useMemo, useState, type ComponentType } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  ChevronRight,
  BarChart3,
  DollarSign,
  FileSignature,
  FolderOpen,
  Globe,
  Inbox,
  Package,
  Users,
} from "lucide-react";
import { StatCard } from "@/components/dashboard/stat-card";
import { DashboardPageHeader } from "@/components/dashboard/dashboard-page-header";
import { dashLinkCard, dashPage, dashPanel } from "@/components/dashboard/dashboard-ui";
import { api } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";

type Stats = {
  clientsCount: number;
  pendingContracts: number;
  activePackages: number;
  totalRevenue: number;
};

type ActivityItem = {
  id: number;
  action: string;
  description: string;
  client_email?: string;
  client_name?: string;
  created_at: string;
};

type QuickLink = {
  label: string;
  desc: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
  priority?: boolean;
};

const quickLinks: QuickLink[] = [
  { label: "Clients", desc: "Invite, view, assign", href: "/admin/clients", icon: Users, priority: true },
  { label: "Sites", desc: "Attach live URLs and previews", href: "/admin/sites", icon: Globe, priority: true },
  { label: "Analytics", desc: "Your site and client traffic", href: "/admin/analytics", icon: BarChart3, priority: true },
  { label: "Feedback", desc: "Client notes and replies", href: "/admin/feedback", icon: Inbox },
  { label: "Packages", desc: "Pricing and features", href: "/admin/packages", icon: Package },
  { label: "Contracts", desc: "Generated and signed files", href: "/admin/contracts", icon: FileSignature },
  { label: "Templates", desc: "Contract templates", href: "/admin/contracts/templates", icon: FolderOpen },
];

const actionLabels: Record<string, string> = {
  contract_signed: "Contract signed",
  contract_generated: "Contract generated",
  feedback_sent: "Feedback sent",
  feedback_replied: "Admin replied",
  package_assigned: "Package assigned",
  milestone_created: "Milestone added",
  milestone_updated: "Milestone updated",
  client_invite_accepted: "Client joined",
};

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("ro-RO", { month: "short", day: "numeric" });
}

function LoadingState() {
  return (
    <div className="mx-auto max-w-6xl space-y-6" aria-busy="true">
      <div className="h-32 animate-pulse rounded-2xl bg-white dark:bg-gray-800" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="h-32 animate-pulse rounded-2xl bg-white dark:bg-gray-800" />
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="h-72 animate-pulse rounded-2xl bg-white dark:bg-gray-800" />
        <div className="h-72 animate-pulse rounded-2xl bg-white dark:bg-gray-800" />
      </div>
    </div>
  );
}

export function AdminOverviewPage() {
  const prefersReducedMotion = useReducedMotion();
  const [stats, setStats] = useState<Stats | null>(null);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api<Stats>("/api/clients/stats").then(setStats).catch(console.error),
      api<{ activity: ActivityItem[] }>("/api/clients/activity")
        .then((r) => setActivity((r.activity || []).slice(0, 6)))
        .catch(console.error),
    ]).finally(() => setLoading(false));
  }, []);

  const needsAttention = useMemo(() => {
    const pending = stats?.pendingContracts ?? 0;
    if (pending > 0) {
      return {
        href: "/admin/contracts",
        title: `${pending} pending contract${pending > 1 ? "s" : ""}`,
        body: "Review generated contracts and keep signatures moving.",
      };
    }
    return {
      href: "/admin/clients",
      title: "Client operations are clear",
      body: "Use this screen as the starting point for daily portal work.",
    };
  }, [stats]);

  if (loading) return <LoadingState />;

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.22, 0.61, 0.36, 1] }}
      className={dashPage}
    >
      <DashboardPageHeader
        kicker="Admin command center"
        title="Blueprint operations"
        subtitle="Manage clients, assigned sites, contracts, feedback and revenue from one focused workspace."
        actions={
          <>
            <Link to="/admin/clients" className="inline-flex items-center gap-2 rounded-full bg-[#07101f] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#0f1730] dark:bg-primary-500 dark:hover:bg-primary-600">
              Manage clients
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link to="/admin/sites" className="inline-flex items-center gap-2 rounded-full border border-[#0f1730]/10 bg-white/70 px-4 py-2.5 text-sm font-semibold text-[#07101f] transition-colors hover:border-primary-500/25 dark:border-white/10 dark:bg-gray-900/70 dark:text-white">
              Assign sites
            </Link>
          </>
        }
      />

      <Link
        to={needsAttention.href}
        className="group flex items-start justify-between gap-4 rounded-2xl border border-amber-200/80 bg-amber-50 p-5 text-amber-950 shadow-sm transition-[box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:shadow-md dark:border-amber-700/60 dark:bg-amber-900/20 dark:text-amber-100"
      >
        <div className="flex gap-3">
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/70 dark:bg-white/10">
            <AlertCircle className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-sm font-semibold">{needsAttention.title}</h2>
            <p className="mt-1 max-w-2xl text-sm opacity-80">{needsAttention.body}</p>
          </div>
        </div>
        <ArrowRight className="mt-2 h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-1" />
      </Link>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Clients" value={stats?.clientsCount ?? 0} icon={Users} variant="primary" subtitle="Portal accounts" />
        <StatCard title="Pending Contracts" value={stats?.pendingContracts ?? 0} icon={FileSignature} variant="secondary" subtitle="Needs follow-up" />
        <StatCard title="Active Packages" value={stats?.activePackages ?? 0} icon={Package} variant="accent" subtitle="Assigned plans" />
        <StatCard title="Revenue Active" value={stats ? formatCurrency(stats.totalRevenue) : "0 EUR"} icon={DollarSign} variant="green" subtitle="Current package value" />
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className={dashPanel}>
          <div>
            <h2 className="font-display text-lg font-normal tracking-[-0.02em] text-[#07101f] dark:text-gray-100">Operational shortcuts</h2>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">High-frequency admin tasks first; slower setup tasks second.</p>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {quickLinks.map((link) => {
              const Icon = link.icon;
              return (
                <Link
                  key={link.href}
                  to={link.href}
                  className={link.priority ? `${dashLinkCard} border-primary-500/20 bg-primary-500/8` : dashLinkCard}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-gray-500 shadow-sm dark:bg-gray-800 dark:text-gray-400">
                      <Icon className="h-[18px] w-[18px] transition-colors duration-200 group-hover:text-primary-600 dark:group-hover:text-primary-400" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-gray-800 dark:text-gray-200">{link.label}</p>
                      <p className="truncate text-xs text-gray-500 dark:text-gray-400">{link.desc}</p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-gray-300 transition-colors duration-200 group-hover:text-primary-500 dark:text-gray-600" />
                </Link>
              );
            })}
          </div>
        </div>

        <div className={dashPanel}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-lg font-normal tracking-[-0.02em] text-[#07101f] dark:text-gray-100">Recent activity</h2>
            <Link to="/admin/activity" className="text-xs font-semibold text-primary-700 hover:underline dark:text-primary-300">
              View all
            </Link>
          </div>
          {activity.length ? (
            <ul className="mt-4 space-y-3">
              {activity.map((item) => (
                <li key={item.id} className="flex gap-3 text-sm">
                  <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary-500/10 text-primary-600 dark:text-primary-300">
                    <Activity className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="line-clamp-2 text-gray-700 dark:text-gray-300">
                      <span className="font-medium text-gray-900 dark:text-gray-100">{actionLabels[item.action] || item.action}</span>: {item.description}
                    </p>
                    <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                      {item.client_name || item.client_email || "No client"} · {formatDate(item.created_at)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-4 rounded-xl border border-dashed border-gray-200 p-4 text-sm text-gray-500 dark:border-gray-700 dark:text-gray-400">
              No activity yet. Client actions and admin updates will appear here.
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
