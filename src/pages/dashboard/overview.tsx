import { useEffect, useMemo, useState, type ComponentType } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Clock3,
  FileSignature,
  Globe,
  MessageSquare,
  Package,
  Target,
} from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { StatCard } from "@/components/dashboard/stat-card";
import { api } from "@/lib/api";

type DashboardData = {
  stats: { sitesCount: number; pendingContracts: number; activePackages: number; progressPercent?: number };
  recentNotes: { id: number; content: string; created_at: string }[];
};

type ActivityItem = { id: number; action: string; description: string; created_at: string };

type ActionCard = {
  label: string;
  desc: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
};

const actions: ActionCard[] = [
  { label: "View my site", desc: "Preview and review analytics", href: "/dashboard/my-site", icon: Globe },
  { label: "Contracts", desc: "Sign and download files", href: "/dashboard/contracts", icon: FileSignature },
  { label: "Progress", desc: "Check milestones", href: "/dashboard/progress", icon: Target },
  { label: "Support", desc: "Send feedback or requests", href: "/dashboard/support", icon: MessageSquare },
];

const actionLabels: Record<string, string> = {
  contract_signed: "Contract signed",
  contract_generated: "Contract generated",
  feedback_sent: "Feedback sent",
  feedback_replied: "Admin replied",
  package_assigned: "Package assigned",
  milestone_created: "Milestone added",
  milestone_updated: "Milestone updated",
  client_invite_accepted: "Joined",
};

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("ro-RO", { month: "short", day: "numeric" });
}

function LoadingState() {
  return (
    <div className="max-w-6xl space-y-6" aria-busy="true">
      <div className="h-28 animate-pulse rounded-2xl bg-white dark:bg-gray-800" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="h-32 animate-pulse rounded-2xl bg-white dark:bg-gray-800" />
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="h-64 animate-pulse rounded-2xl bg-white dark:bg-gray-800" />
        <div className="h-64 animate-pulse rounded-2xl bg-white dark:bg-gray-800" />
      </div>
    </div>
  );
}

function NextAction({
  pendingContracts,
  progress,
}: {
  pendingContracts: number;
  progress: number;
}) {
  if (pendingContracts > 0) {
    return {
      href: "/dashboard/contracts",
      icon: FileSignature,
      tone: "amber",
      title: `Review ${pendingContracts} pending contract${pendingContracts > 1 ? "s" : ""}`,
      body: "This is the fastest way to keep the project moving.",
      action: "Open contracts",
    };
  }

  if (progress < 100) {
    return {
      href: "/dashboard/progress",
      icon: Target,
      tone: "primary",
      title: "Check the current milestone",
      body: "See what is done, what is active, and what still needs attention.",
      action: "View progress",
    };
  }

  return {
    href: "/dashboard/support",
    icon: CheckCircle2,
    tone: "emerald",
    title: "Project is in good shape",
    body: "Send feedback if you want changes or new work planned.",
    action: "Send feedback",
  };
}

function NextActionCard({ pendingContracts, progress }: { pendingContracts: number; progress: number }) {
  const next = NextAction({ pendingContracts, progress });
  const Icon = next.icon;
  const toneClasses = {
    amber: "bg-amber-50 text-amber-900 border-amber-200/80 dark:bg-amber-900/20 dark:text-amber-100 dark:border-amber-700/60",
    primary: "bg-primary-50 text-primary-900 border-primary-200/80 dark:bg-primary-900/20 dark:text-primary-100 dark:border-primary-700/60",
    emerald: "bg-emerald-50 text-emerald-900 border-emerald-200/80 dark:bg-emerald-900/20 dark:text-emerald-100 dark:border-emerald-700/60",
  }[next.tone];

  return (
    <Link to={next.href} className={`group block rounded-2xl border p-5 shadow-sm transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:shadow-md ${toneClasses}`}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex gap-3">
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/70 dark:bg-white/10">
            <Icon className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-sm font-semibold">{next.title}</h2>
            <p className="mt-1 max-w-2xl text-sm opacity-80">{next.body}</p>
          </div>
        </div>
        <span className="hidden items-center gap-1 text-xs font-semibold sm:inline-flex">
          {next.action}
          <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
        </span>
      </div>
    </Link>
  );
}

export function DashboardOverviewPage() {
  const { user } = useAuth();
  const prefersReducedMotion = useReducedMotion();
  const [data, setData] = useState<DashboardData | null>(null);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api<DashboardData>("/api/portal/dashboard").then(setData).catch(console.error),
      api<{ activity: ActivityItem[] }>("/api/portal/activity")
        .then((r) => setActivity((r.activity || []).slice(0, 5)))
        .catch(console.error),
    ]).finally(() => setLoading(false));
  }, []);

  const progress = data?.stats.progressPercent ?? 0;
  const firstName = useMemo(() => user?.name || user?.email?.split("@")[0] || "there", [user]);

  if (loading) return <LoadingState />;

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.22, 0.61, 0.36, 1] }}
      className="max-w-6xl space-y-6"
    >
      <div className="rounded-2xl border border-gray-200/80 bg-white p-6 shadow-sm dark:border-gray-700/80 dark:bg-gray-800">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div>
            <p className="text-sm font-medium text-primary-700 dark:text-primary-300">Client workspace</p>
            <h1 className="mt-2 text-2xl font-bold tracking-[-0.02em] text-gray-950 dark:text-gray-50">
              Welcome back, {firstName}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-gray-600 dark:text-gray-300">
              Your site preview, contracts, progress, support messages and analytics live here.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/dashboard/my-site"
              className="inline-flex items-center gap-2 rounded-full bg-primary-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-primary-600"
            >
              Open my site
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/dashboard/support"
              className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 transition-colors hover:border-gray-300 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
            >
              Send feedback
            </Link>
          </div>
        </div>
      </div>

      <NextActionCard pendingContracts={data?.stats.pendingContracts ?? 0} progress={progress} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Assigned Sites" value={data?.stats.sitesCount ?? 0} icon={Globe} variant="primary" subtitle="Preview access" />
        <StatCard
          title="Pending Contracts"
          value={data?.stats.pendingContracts ?? 0}
          icon={FileSignature}
          variant="secondary"
          subtitle={data?.stats.pendingContracts ? "Needs your signature" : "Nothing pending"}
        />
        <StatCard title="Active Packages" value={data?.stats.activePackages ?? 0} icon={Package} variant="accent" subtitle="Assigned services" />
        <StatCard title="Project Progress" value={`${progress}%`} icon={Target} variant="green" subtitle="Milestones completed" />
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-sm dark:border-gray-700/80 dark:bg-gray-800">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Primary actions</h2>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Most client tasks should start here.</p>
            </div>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {actions.map((action) => {
              const Icon = action.icon;
              return (
                <Link
                  key={action.href}
                  to={action.href}
                  className="group flex items-center justify-between rounded-xl border border-gray-200/80 bg-gray-50 px-4 py-4 transition-[background-color,border-color,box-shadow] duration-200 hover:border-primary-500/30 hover:bg-white hover:shadow-sm dark:border-gray-700/80 dark:bg-gray-900/40 dark:hover:bg-gray-800"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-gray-500 shadow-sm dark:bg-gray-800 dark:text-gray-400">
                      <Icon className="h-4 w-4 transition-colors duration-200 group-hover:text-primary-600 dark:group-hover:text-primary-400" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-gray-800 dark:text-gray-200">{action.label}</p>
                      <p className="truncate text-xs text-gray-500 dark:text-gray-400">{action.desc}</p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-gray-300 transition-colors duration-200 group-hover:text-primary-500 dark:text-gray-600" />
                </Link>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-sm dark:border-gray-700/80 dark:bg-gray-800">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Recent activity</h2>
            <Clock3 className="h-4 w-4 text-gray-400" />
          </div>
          {activity.length ? (
            <ul className="mt-4 space-y-3">
              {activity.map((item) => (
                <li key={item.id} className="flex gap-3 text-sm">
                  <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary-500" />
                  <div className="min-w-0">
                    <p className="line-clamp-2 text-gray-700 dark:text-gray-300">
                      <span className="font-medium text-gray-900 dark:text-gray-100">{actionLabels[item.action] || item.action}</span>: {item.description}
                    </p>
                    <p className="mt-0.5 text-xs text-gray-400 dark:text-gray-500">{formatDate(item.created_at)}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-4 rounded-xl border border-dashed border-gray-200 p-4 text-sm text-gray-500 dark:border-gray-700 dark:text-gray-400">
              No activity yet. Updates will appear here once your project moves.
            </div>
          )}
        </div>
      </div>

      {data?.recentNotes?.length ? (
        <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-sm dark:border-gray-700/80 dark:bg-gray-800">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Recent notes</h2>
            <Link to="/dashboard/support" className="text-xs font-semibold text-primary-700 hover:underline dark:text-primary-300">
              View all
            </Link>
          </div>
          <ul className="mt-4 grid gap-3 md:grid-cols-2">
            {data.recentNotes.slice(0, 4).map((note) => (
              <li key={note.id} className="rounded-xl bg-gray-50 p-4 text-sm text-gray-700 dark:bg-gray-900/40 dark:text-gray-300">
                <Activity className="mb-2 h-4 w-4 text-primary-500" />
                <p className="line-clamp-2">{note.content}</p>
                <p className="mt-2 text-xs text-gray-400 dark:text-gray-500">{formatDate(note.created_at)}</p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </motion.div>
  );
}
