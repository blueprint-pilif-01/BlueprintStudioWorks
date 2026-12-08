import { useSearchParams } from "react-router-dom"
import { api } from "@/lib/api"
import { AnalyticsPanel, type SiteEntry } from "@/components/dashboard/analytics-panel"
import { fmtNumber } from "@/components/dashboard/format"
import { Empty, Field, Loaded, Page, Select, Sheet, TitleBlock } from "@/components/dashboard/kit"
import { useLoad } from "@/components/dashboard/use-load"
import { SitesTabs } from "./sites-tabs"

type VisitSite = {
  slug: string
  label: string | null
  isOwnSite: boolean
  assigned: boolean
  pageViews: number
  latestEvent: string | null
}

type VisitSites = { ownSiteSlug: string; sites: VisitSite[] }

const OWN_SITE_NAME = "Blueprint Studio Works"

export function AdminAnalyticsPage() {
  const [params, setParams] = useSearchParams()
  const state = useLoad(() => api<VisitSites>("/api/admin/analytics/sites"))

  const sites = state.data?.sites || []
  const ownSlug = state.data?.ownSiteSlug || "blueprintstudioworks"
  const wanted = params.get("site")
  const activeSlug = wanted || ownSlug || sites[0]?.slug || null
  const match = sites.find((site) => site.slug === activeSlug)
  const isOwn = match ? match.isOwnSite : activeSlug === ownSlug
  const withVisits = sites.filter((site) => site.pageViews > 0).length

  // A site that has not sent anything yet can still be opened from "Toate site-urile".
  const options: { slug: string; text: string }[] = sites.map((site) => ({
    slug: site.slug,
    text: `${site.label || site.slug}${site.isOwnSite ? " (site-ul propriu)" : ""}${site.pageViews ? ` · ${fmtNumber(site.pageViews)} afișări` : " · fără vizite"}`,
  }))
  if (activeSlug && !match) {
    options.unshift({ slug: activeSlug, text: `${activeSlug === ownSlug ? OWN_SITE_NAME : activeSlug} · fără vizite` })
  }

  const panelSite: SiteEntry | null = activeSlug
    ? { slug: activeSlug, url: null, label: match?.label || (activeSlug === ownSlug ? OWN_SITE_NAME : activeSlug) }
    : null

  return (
    <Page wide>
      <TitleBlock
        code="A-05"
        title="Site-uri"
        subtitle="Câți oameni intră pe fiecare site, de unde vin și ce fac acolo. Clienții văd aceleași cifre în pagina lor."
        cells={[
          { label: "Site-uri", value: state.data ? sites.length : "—" },
          { label: "Cu vizite", value: state.data ? withVisits : "—" },
        ]}
      />
      <SitesTabs />

      <Loaded state={state} rows={5}>
        {() =>
          panelSite ? (
            <div className="bp-stack">
              <div className="bp-site-bar">
                <Field label="Site">
                  {(control) => (
                    <Select
                      {...control}
                      value={panelSite.slug}
                      onChange={(event) => {
                        const next = new URLSearchParams(params)
                        next.set("site", event.target.value)
                        setParams(next, { replace: true })
                      }}
                    >
                      {options.map((option) => (
                        <option key={option.slug} value={option.slug}>
                          {option.text}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              </div>
              <AnalyticsPanel
                key={panelSite.slug}
                site={panelSite}
                endpoint="/api/admin/analytics"
                showTrackerSnippet={!isOwn}
                emptyTitle={isOwn ? "Încă nu sunt vizite înregistrate pe site-ul propriu." : "Încă nu sunt vizite înregistrate pentru acest site."}
                emptyDescription={
                  isOwn
                    ? "Cifrele apar după ce vizitatorii acceptă cookie-urile de statistică pe site-ul public. Paginile de administrare și cele ale clienților nu se numără."
                    : "Statisticile pornesc după ce site-ul publicat are codul de mai jos și vizitatorii acceptă cookie-urile de statistică."
                }
              />
            </div>
          ) : (
            <Sheet>
              <Empty title="Încă nu este niciun site de urmărit">
                Site-ul propriu apare aici singur. Site-urile clienților apar după ce sunt legate de un client sau încep să trimită vizite.
              </Empty>
            </Sheet>
          )
        }
      </Loaded>
    </Page>
  )
}
