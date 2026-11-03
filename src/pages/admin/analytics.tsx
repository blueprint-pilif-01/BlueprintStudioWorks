import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { BarChart3 } from "lucide-react";
import { DashboardPageHeader } from "@/components/dashboard/dashboard-page-header";
import { dashInput, dashPage } from "@/components/dashboard/dashboard-ui";
import { AnalyticsPanel, type SiteEntry } from "@/pages/dashboard/my-site";
import { api } from "@/lib/api";

type AdminAnalyticsSite = {
  slug: string;
  label: string | null;
  isOwnSite: boolean;
  assigned: boolean;
  pageViews: number;
  latestEvent: string | null;
};

type AdminAnalyticsSitesResponse = {
  ownSiteSlug: string;
  sites: AdminAnalyticsSite[];
};

function formatViews(value: number) {
  return new Intl.NumberFormat("ro-RO").format(value || 0);
}

function siteLabel(site: AdminAnalyticsSite) {
  if (site.label) return site.label;
  return site.slug;
}

export function AdminAnalyticsPage() {
  const [sites, setSites] = useState<AdminAnalyticsSite[]>([]);
  const [ownSiteSlug, setOwnSiteSlug] = useState("blueprintstudioworks");
  const [activeSlug, setActiveSlug] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    api<AdminAnalyticsSitesResponse>("/api/admin/analytics/sites")
      .then((response) => {
        if (cancelled) return;
        const list = response.sites || [];
        const own = response.ownSiteSlug || "blueprintstudioworks";
        setOwnSiteSlug(own);
        setSites(list);
        setActiveSlug((current) => current || own || list[0]?.slug || null);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load analytics sites");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const activeSite = useMemo(() => {
    const match = sites.find((site) => site.slug === activeSlug);
    if (match) {
      return {
        slug: match.slug,
        url: null,
        label: siteLabel(match),
        isOwnSite: match.isOwnSite,
      };
    }
    if (!activeSlug) return null;
    return {
      slug: activeSlug,
      url: null,
      label: activeSlug === ownSiteSlug ? "Blueprint Studio Works" : activeSlug,
      isOwnSite: activeSlug === ownSiteSlug,
    };
  }, [activeSlug, ownSiteSlug, sites]);

  const panelSite: SiteEntry | null = activeSite
    ? { slug: activeSite.slug, url: activeSite.url, label: activeSite.label }
    : null;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className={dashPage}>
      <DashboardPageHeader
        kicker="Admin"
        title="Analytics"
        subtitle="Same reports clients see on My Site — starting with Blueprint Studio Works, with every tracked client site available from the picker."
        actions={
          sites.length ? (
            <label className="block min-w-[16rem]">
              <span className="sr-only">Choose site</span>
              <select
                value={activeSlug ?? ""}
                onChange={(event) => setActiveSlug(event.target.value || null)}
                className={dashInput}
              >
                {sites.map((site) => (
                  <option key={site.slug} value={site.slug}>
                    {site.isOwnSite ? "Own · " : ""}
                    {siteLabel(site)}
                    {site.pageViews ? ` · ${formatViews(site.pageViews)} views` : ""}
                  </option>
                ))}
              </select>
            </label>
          ) : null
        }
      />

      {loading ? (
        <div className="space-y-4" aria-busy="true">
          <div className="h-28 animate-pulse rounded-2xl bg-white/72 dark:bg-gray-900/72" />
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((item) => (
              <div key={item} className="h-28 animate-pulse rounded-xl bg-white/72 dark:bg-gray-900/72" />
            ))}
          </div>
        </div>
      ) : error ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800 dark:border-red-800 dark:bg-red-900/20 dark:text-red-200">
          {error}
        </div>
      ) : panelSite ? (
        <AnalyticsPanel
          site={panelSite}
          endpoint="/api/admin/analytics"
          showTrackerSnippet={false}
          emptyTitle={activeSite?.isOwnSite ? "No traffic recorded on Blueprint Studio Works yet." : "No analytics collected for this site yet."}
          emptyDescription={
            activeSite?.isOwnSite
              ? "Numbers appear after visitors accept cookies on the public site. Admin and client dashboard pages are not counted."
              : "Tracking starts after the Blueprint tracker is on the live client site and visitors accept analytics cookies."
          }
        />
      ) : (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-12 text-center shadow-sm dark:border-gray-700 dark:bg-gray-800">
          <BarChart3 className="mx-auto mb-4 h-11 w-11 text-gray-300 dark:text-gray-600" />
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">No tracked sites yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-gray-500 dark:text-gray-400">
            Your own site will show up here automatically. Client sites appear after they are assigned or start sending events.
          </p>
        </div>
      )}
    </motion.div>
  );
}
