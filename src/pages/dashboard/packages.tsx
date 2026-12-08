import { api } from "@/lib/api"
import type { Package } from "@/hooks/use-api"
import { fmtDate, fmtMoney } from "@/components/dashboard/format"
import { Empty, LinkButton, Loaded, Page, Sheet, Status, TitleBlock, type Tone } from "@/components/dashboard/kit"
import { useLoad } from "@/components/dashboard/use-load"
import { periodWords } from "./portal"

type MyPackage = {
  id: number
  status: string
  slug: string
  name_ro: string
  price: number | string
  period: string | null
  created_at: string
  started_at?: string | null
  expires_at?: string | null
}

const PACKAGE_STATE: Record<string, { tone: Tone; label: string }> = {
  active: { tone: "ok", label: "Activ" },
  pending_signature: { tone: "wait", label: "Așteaptă semnătura" },
  expired: { tone: "neutral", label: "Încheiat" },
  cancelled: { tone: "neutral", label: "Retras" },
}

function priceLine(price: number | string, period: string | null | undefined) {
  const words = periodWords(period)
  return words ? `${fmtMoney(price)} ${words}` : fmtMoney(price)
}

function sinceLine(pkg: MyPackage) {
  if (pkg.status === "active") {
    const since = `activ din ${fmtDate(pkg.started_at || pkg.created_at)}`
    return pkg.expires_at ? `${since}, până la ${fmtDate(pkg.expires_at)}` : since
  }
  if (pkg.status === "pending_signature") return "devine activ după ce semnezi contractul"
  return `din ${fmtDate(pkg.created_at)}`
}

function askAbout(name: string) {
  return `/dashboard/support?subiect=${encodeURIComponent(`Întrebare despre ${name}`)}`
}

function Offers({ title, offers }: { title: string; offers: Package[] }) {
  if (offers.length === 0) return null
  return (
    <>
      <h3 className="bp-cl-group">{title}</h3>
      <ul className="bp-cl-offers">
        {offers.map((offer) => {
          const features = offer.features_ro || []
          const period = periodWords(offer.period) || (offer.type === "plan" ? "pe proiect" : "")
          return (
            <li key={offer.id} className="bp-cl-offer">
              <div className="min-w-0">
                <span className="bp-row-title">{offer.name_ro}</span>
                {offer.description_ro && <span className="bp-row-meta">{offer.description_ro}</span>}
                {features.length > 0 && (
                  <ul className="bp-cl-features">
                    {features.slice(0, 4).map((feature, index) => (
                      <li key={index}>{feature}</li>
                    ))}
                    {features.length > 4 && <li>și încă {features.length - 4} incluse</li>}
                  </ul>
                )}
              </div>
              <div className="bp-cl-offer-side">
                <span className="bp-cl-price">
                  {fmtMoney(offer.price)}
                  {period && <small>{period}</small>}
                </span>
                <LinkButton to={askAbout(offer.name_ro)} size="sm">
                  Întreabă despre acest pachet
                </LinkButton>
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}

export function DashboardPackagesPage() {
  const mine = useLoad(() => api<{ packages: MyPackage[] }>("/api/portal/my-packages").then((result) => result.packages || []))
  const catalog = useLoad(() => api<{ packages: Package[] }>("/api/packages").then((result) => result.packages || []))

  const owned = mine.data || []
  const active = owned.filter((pkg) => pkg.status === "active")
  const waiting = owned.filter((pkg) => pkg.status === "pending_signature")
  const takenSlugs = new Set([...active, ...waiting].map((pkg) => pkg.slug))

  const offers = (catalog.data || []).filter((offer) => !takenSlugs.has(offer.slug))
  const plans = offers.filter((offer) => offer.type === "plan")
  const addons = offers.filter((offer) => offer.type === "addon")
  const hasPlan = (catalog.data || []).some((offer) => offer.type === "plan" && takenSlugs.has(offer.slug))

  return (
    <Page>
      <TitleBlock
        code="C-06"
        title="Pachete"
        subtitle="Ce ai luat de la noi și ce mai poți adăuga oricând."
        cells={[
          { label: "Active", value: mine.data ? active.length : "—" },
          { label: "Așteaptă semnătura", value: mine.data ? waiting.length : "—", tone: waiting.length > 0 ? "wait" : undefined },
        ]}
      />

      <Sheet title="Pachetele tale" count={mine.data ? owned.length : undefined} flush>
        <Loaded state={mine} rows={2}>
          {() =>
            owned.length === 0 ? (
              <Empty title="Încă nu ai niciun pachet">
                Pachetele apar aici după ce stabilim împreună ce construim. Mai jos vezi ce oferim; dacă te interesează ceva, întreabă-ne.
              </Empty>
            ) : (
              <ul className="bp-rows">
                {owned.map((pkg) => {
                  const state = PACKAGE_STATE[pkg.status] || { tone: "neutral" as Tone, label: pkg.status }
                  return (
                    <li key={pkg.id} className="bp-row bp-row--stack">
                      <Status tone={state.tone} className="min-[600px]:w-[9.5rem]">
                        {state.label}
                      </Status>
                      <div className="bp-row-main">
                        <span className="bp-row-title">{pkg.name_ro}</span>
                        <span className="bp-row-meta">
                          {priceLine(pkg.price, pkg.period)} · {sinceLine(pkg)}
                        </span>
                      </div>
                      {pkg.status === "pending_signature" && (
                        <LinkButton to="/dashboard/contracts" variant="primary" size="sm">
                          Semnează contractul
                        </LinkButton>
                      )}
                    </li>
                  )
                })}
              </ul>
            )
          }
        </Loaded>
      </Sheet>

      <Sheet
        title="Ce mai poți adăuga"
        flush
        footer={
          offers.length > 0 ? (
            <p className="bp-note">Butonul „Întreabă despre acest pachet” deschide un mesaj către noi. Nu cumperi nimic apăsându-l.</p>
          ) : undefined
        }
      >
        <Loaded state={catalog} rows={4}>
          {() =>
            offers.length === 0 ? (
              <Empty
                title="Ai deja tot ce oferim"
                action={
                  <LinkButton to="/dashboard/support" size="sm">
                    Scrie-ne un mesaj
                  </LinkButton>
                }
              >
                Dacă ai nevoie de ceva ce nu se află pe listă, scrie-ne și găsim o soluție.
              </Empty>
            ) : (
              <>
                <Offers title={hasPlan ? "Alte planuri" : "Planuri"} offers={plans} />
                <Offers title="Servicii suplimentare" offers={addons} />
              </>
            )
          }
        </Loaded>
      </Sheet>
    </Page>
  )
}
