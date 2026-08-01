import { Header } from "./header"
import { Footer } from "./footer"
import { BackgroundEffects } from "@/components/ui/background-effects"
import { PageTransitionOutlet } from "@/components/navigation/page-transition-outlet"
import { cn } from "@/lib/utils"

interface LayoutProps {
  backgroundVariant?: "hero" | "edge" | "minimal"
  bare?: boolean
}

function LayoutMain({ bare }: { bare: boolean }) {
  return (
    <main className={cn("relative z-[20] flex-1", !bare && "pt-24 md:pt-28")}>
      <PageTransitionOutlet />
    </main>
  )
}

export function Layout({ backgroundVariant = "minimal", bare = false }: LayoutProps) {
  return (
    <div className="min-h-screen flex flex-col">
      <BackgroundEffects variant={backgroundVariant} />
      {!bare && <Header />}
      <LayoutMain bare={bare} />
      {!bare && <Footer />}
    </div>
  )
}
