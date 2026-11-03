import { useEffect } from "react"
import { useLocation } from "react-router-dom"
import { useLanguage } from "@/contexts/language-context"

const SITE_ORIGIN = "https://blueprint-studio-works.ro"
const SITE_NAME = "Blueprint Studio Works"

type RouteMeta = {
  title: string
  description: string
  canonicalPath: string
  robots?: string
}

const defaultMeta: RouteMeta = {
  title: "Blueprint Studio Works | Web Design & React Development",
  description:
    "Blueprint Studio Works designs and builds premium websites, web apps, client portals, and e-commerce experiences with React, TypeScript, and production-minded execution.",
  canonicalPath: "/",
}

function routeMeta(pathname: string): RouteMeta {
  if (pathname === "/") return defaultMeta

  if (pathname === "/process") {
    return {
      title: `Process | ${SITE_NAME}`,
      description:
        "See how Blueprint Studio Works takes a website from first idea through discovery, design, development, refinement, launch, and support.",
      canonicalPath: "/process",
    }
  }

  if (pathname === "/portfolio") {
    return {
      title: `Portfolio | ${SITE_NAME}`,
      description:
        "Explore Blueprint Studio Works projects across simple sites, complex websites, custom web apps, and e-commerce builds.",
      canonicalPath: "/portfolio",
    }
  }

  if (pathname.startsWith("/portfolio/preview/")) {
    return {
      title: `Project Preview | ${SITE_NAME}`,
      description:
        "Preview a selected Blueprint Studio Works project in a dedicated portfolio viewer.",
      canonicalPath: pathname,
      robots: "noindex, follow",
    }
  }

  if (pathname.startsWith("/portfolio/")) {
    const category = pathname.split("/")[2] || "work"
    return {
      title: `${categoryTitle(category)} | ${SITE_NAME}`,
      description:
        "Browse selected Blueprint Studio Works projects in this portfolio category.",
      canonicalPath: `/portfolio/${category}`,
    }
  }

  if (pathname === "/pricing") {
    return {
      title: `Pricing | ${SITE_NAME}`,
      description:
        "View website, web app, e-commerce, hosting, and support packages from Blueprint Studio Works.",
      canonicalPath: "/pricing",
    }
  }

  if (pathname === "/contact") {
    return {
      title: `Contact | ${SITE_NAME}`,
      description:
        "Start a project with Blueprint Studio Works. Send a brief, choose a package, or contact the studio directly.",
      canonicalPath: "/contact",
    }
  }

  if (pathname === "/privacy") {
    return {
      title: `Privacy Policy | ${SITE_NAME}`,
      description:
        "Read the Blueprint Studio Works privacy policy, including personal data, cookies, analytics, retention, and GDPR rights.",
      canonicalPath: "/privacy",
    }
  }

  if (pathname === "/terms") {
    return {
      title: `Terms & Conditions | ${SITE_NAME}`,
      description:
        "Read the Blueprint Studio Works service terms, payment terms, project process, support policy, and electronic signature terms.",
      canonicalPath: "/terms",
    }
  }

  if (
    pathname === "/login" ||
    pathname === "/admin/login" ||
    pathname === "/accept-invite" ||
    pathname === "/forgot-password" ||
    pathname === "/reset-password" ||
    pathname === "/site-viewer" ||
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/admin")
  ) {
    return {
      title: `Portal | ${SITE_NAME}`,
      description:
        "Secure Blueprint Studio Works portal for clients and administrators.",
      canonicalPath: pathname,
      robots: "noindex, nofollow",
    }
  }

  return defaultMeta
}

function categoryTitle(category: string) {
  if (category === "simple") return "Simple Sites"
  if (category === "complex") return "Complex Sites"
  if (category === "webapps") return "Web Apps & E-commerce"
  return "Portfolio"
}

function absoluteUrl(path: string) {
  return `${SITE_ORIGIN}${path === "/" ? "/" : path}`
}

function setMeta(name: string, content: string) {
  let el = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)
  if (!el) {
    el = document.createElement("meta")
    el.setAttribute("name", name)
    document.head.appendChild(el)
  }
  el.setAttribute("content", content)
}

function setPropertyMeta(property: string, content: string) {
  let el = document.querySelector<HTMLMetaElement>(`meta[property="${property}"]`)
  if (!el) {
    el = document.createElement("meta")
    el.setAttribute("property", property)
    document.head.appendChild(el)
  }
  el.setAttribute("content", content)
}

function setCanonical(url: string) {
  let el = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')
  if (!el) {
    el = document.createElement("link")
    el.setAttribute("rel", "canonical")
    document.head.appendChild(el)
  }
  el.setAttribute("href", url)
}

export function SeoMeta() {
  const { pathname } = useLocation()
  const { language } = useLanguage()

  useEffect(() => {
    const meta = routeMeta(pathname)
    const canonical = absoluteUrl(meta.canonicalPath)

    document.documentElement.lang = language
    document.title = meta.title
    setMeta("title", meta.title)
    setMeta("description", meta.description)
    setMeta("robots", meta.robots ?? "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1")
    setMeta("language", language === "ro" ? "Romanian" : "English")
    setCanonical(canonical)

    setPropertyMeta("og:url", canonical)
    setPropertyMeta("og:title", meta.title)
    setPropertyMeta("og:description", meta.description)
    setPropertyMeta("og:locale", language === "ro" ? "ro_RO" : "en_US")
    setPropertyMeta("twitter:url", canonical)
    setPropertyMeta("twitter:title", meta.title)
    setPropertyMeta("twitter:description", meta.description)
  }, [language, pathname])

  return null
}
