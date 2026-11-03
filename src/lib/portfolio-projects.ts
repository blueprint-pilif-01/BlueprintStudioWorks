import type { PortfolioPreviewSlug } from "@/lib/portfolio-previews"

export type PortfolioCategoryId = "simple" | "complex" | "webapps"

export const PORTFOLIO_CATEGORIES = [
  { id: "simple" as const, lead: "Simple", accent: "Sites", scroll: "forward" as const },
  { id: "complex" as const, lead: "Complex", accent: "Sites", scroll: "reverse" as const },
  { id: "webapps" as const, lead: "Web Apps", accent: "& E-commerce", scroll: "reverse" as const },
]

export type PortfolioProject = {
  id: string
  name: string
  description: string
  screenshot: string
  logo: string
  /** Bold uppercase wordmark on the logo panel instead of an image. */
  logoWordmark?: string
  brandColor: string
  /** When false, logo keeps original colors (full brand marks). Default: white via invert. */
  logoInvert?: boolean
  url?: string
  /** Public portfolio live preview route (`/portfolio/preview/:slug`). */
  previewSlug?: PortfolioPreviewSlug
  comingSoon?: boolean
  /** Footer status line — defaults to Live project / In progress. */
  statusLabel?: string
}

export const PORTFOLIO_PROJECTS: Record<PortfolioCategoryId, PortfolioProject[]> = {
  simple: [
    {
      id: "creation-house",
      name: "Creation House",
      description: "Brand refresh test — exploring layout, typography, and visual polish for a stronger studio presence.",
      screenshot: "/simplesite5.webp",
      logo: "/client-sites/creationhouse/assets/creationhouse-logo-diiTqXRg.svg",
      brandColor: "#6B4E3D",
      previewSlug: "creationhouse",
      statusLabel: "Brand test",
    },
    {
      id: "ruethis-design",
      name: "Ruethis Design",
      description: "Portfolio for an interior design studio — warm accents, project galleries, and a refined editorial feel.",
      screenshot: "/simplesite1.webp",
      logo: "/ruethis.png",
      brandColor: "#FF6F00",
      url: "https://ruethisdesign.ro",
    },
    {
      id: "imbromania",
      name: "IMBRomania",
      description: "Dark, rose-accented site for a music brand — gradient cards, nested routing, and a cinematic mood.",
      screenshot: "/simplesite6.webp",
      logo: "/portfolio/imbromania-logo.png",
      brandColor: "#000000",
      logoInvert: false,
      url: "https://imbromania.com",
    },
    {
      id: "alpha-pixels",
      name: "Alpha Pixels",
      description: "Media production company — monochrome design with Three.js-driven visual moments.",
      screenshot: "/simplesite2.webp",
      logo: "/portfolio/alpha-pixels.png",
      brandColor: "#18181B",
      comingSoon: true,
    },
    {
      id: "alora-bright",
      name: "Alora Bright",
      description: "Luxury lighting brand — dark editorial shell with gold accents and product-led storytelling.",
      screenshot: "/simplesite3.webp",
      logo: "/portfolio/alora-bright.png",
      brandColor: "#D4AF37",
      comingSoon: true,
    },
    {
      id: "ihoptm",
      name: "IhopTM",
      description: "Informational site for a prayer movement — donate flow, prayer room, and particle-driven hero.",
      screenshot: "/simplesite4.webp",
      logo: "/client-sites/ihoptm/logo.png",
      brandColor: "#DC2626",
      url: "https://ihop.ro",
    },
    {
      id: "termotaltm",
      name: "TermotalTM",
      description: "Industrial brand site — teal and orange hierarchy, country pages, and mobile-first gradients.",
      screenshot: "/simplesite7.webp",
      logo: "/client-sites/termotaltm/colorlogo.png",
      brandColor: "#0A4046",
      url: "/client-sites/termotaltm/",
    },
  ],
  complex: [
    {
      id: "divine-skin",
      name: "Divine Skin",
      description: "Premium aesthetics clinic — gold accents, service storytelling, and a calm luxury tone.",
      screenshot: "/complexsite4.webp",
      logo: "/divineskin.png",
      brandColor: "#B8860B",
      url: "https://divineskin.ro",
    },
    {
      id: "lucas-amelie",
      name: "Lucas & Amélie",
      description: "Wedding site refresh test — horizontal layout, RSVP flow, and refined pastel branding.",
      screenshot: "/complexsite3.webp",
      logo: "/portfolio/lucas-amelie.png",
      brandColor: "#FFB6C1",
      previewSlug: "lucasamelie",
    },
    {
      id: "la-calul-alb",
      name: "La Calul Alb",
      description: "Restaurant experience — cream and gold palette, menu flows, reservations, and catering.",
      screenshot: "/complexsite6.webp",
      logo: "/portfolio/la-calul-alb-logo.png",
      brandColor: "#B8861F",
      comingSoon: true,
    },
    {
      id: "xmet",
      name: "XMET",
      description: "Fence and gate configurator — industrial gold identity with live pricing and step-by-step ordering.",
      screenshot: "/complexsite1.webp",
      logo: "",
      logoWordmark: "XMET",
      brandColor: "#D4AF37",
      url: "https://garduri-xmet.ro",
    },
    {
      id: "carmina-estela",
      name: "Carmina Estela",
      description: "Luxury fashion house — serif editorial design, gold-on-black palette, and gallery-led pages.",
      screenshot: "/complexsite2.webp",
      logo: "/carminaestela.png",
      brandColor: "#C6A97E",
    },
    {
      id: "biserica-vertical",
      name: "Biserica Vertical",
      description: "Church and youth community — an animated video gallery, playful shaders, events, and community pages.",
      screenshot: "/complexsite5.webp",
      logo: "/vertical.png",
      brandColor: "#000000",
      url: "https://biserica-vertical.ro",
      previewSlug: "biserica-vertical",
    },
  ],
  webapps: [
    {
      id: "sunday-plan",
      name: "Sunday Plan",
      description: "Volunteer planning system — events, contracts, registrations, and team coordination.",
      screenshot: "/portfolio/sunday-plan-preview.png",
      logo: "/portfolio/sunday-plan-logo.png",
      brandColor: "#0f172a",
      comingSoon: true,
    },
    {
      id: "eges",
      name: "Eges",
      description: "Custom web application — structured workflows and a focused product shell.",
      screenshot: "/webapp2.webp",
      logo: "/portfolio/eges-logo.png",
      brandColor: "#7BC143",
      comingSoon: true,
    },
    {
      id: "selectrick",
      name: "Selectrick",
      description: "Full-stack electrical services platform — quoting, project tracking, and client dashboards.",
      screenshot: "/webapp5.webp",
      logo: "/selectrik.png",
      brandColor: "#2B5FA5",
      url: "https://selectrik.ro",
    },
    {
      id: "ltbt",
      name: "Liceul Teologic Baptist Timișoara",
      description: "School web app — admissions, programs, and an accessible content structure for families.",
      screenshot: "/webapp4.webp",
      logo: "/portfolio/ltbt-logo.png",
      brandColor: "#1A3D5C",
      url: "https://onr-ltbtm.ro",
    },
    {
      id: "garmedi",
      name: "Garmedi",
      description: "E-commerce and admin suite — catalog, checkout, inventory, and operational dashboards.",
      screenshot: "/webapp3.webp",
      logo: "/portfolio/garmedi-logo.png",
      brandColor: "#FA7C1F",
      url: "https://garmedi.ro",
    },
  ],
}

export function isPortfolioCategoryId(value: string): value is PortfolioCategoryId {
  return PORTFOLIO_CATEGORIES.some((category) => category.id === value)
}

export function getPortfolioCategory(categoryId: PortfolioCategoryId) {
  return PORTFOLIO_CATEGORIES.find((category) => category.id === categoryId)!
}
