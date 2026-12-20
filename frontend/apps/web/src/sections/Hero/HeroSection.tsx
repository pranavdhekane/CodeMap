import { ArrowRight } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import { landingContent } from "@/config/content/landing"
import { HeroGraph } from "./HeroGraph"

interface HeroSectionProps {
  onAnalyze?: () => void
}

export function HeroSection({ onAnalyze }: HeroSectionProps) {
  const { hero } = landingContent
  return (
    <section
      id="hero"
      className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-16 md:px-8 md:py-24 lg:grid-cols-12 lg:gap-12"
    >
      <div className="lg:col-span-6">
        <p className="mb-6 inline-flex items-center gap-2 font-mono text-xs text-muted-foreground">
          <span className="size-1.5 bg-accent" aria-hidden="true" />
          <span>{hero.engineTag}</span>
        </p>
        <h1 className="font-sans text-[44px] leading-[1.06] tracking-[-0.035em] text-ink sm:text-[54px] lg:text-[60px]">
          <span className="block font-light">{hero.titleLight}</span>
          <span className="block font-semibold">{hero.titleBold}</span>
        </h1>
        <p className="mt-6 max-w-lg font-serif text-[18px] leading-[1.6] text-muted-foreground">
          {hero.description}
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-6">
          <Button size="lg" onClick={onAnalyze}>
            <span>{hero.primaryCta}</span>
            <ArrowRight className="size-4 transition-transform duration-150 group-hover/button:translate-x-0.5" />
          </Button>
          <a
            href="#architecture"
            className="border-b border-ink pb-0.5 font-sans text-sm font-medium text-ink transition-colors hover:border-accent hover:text-accent"
          >
            {hero.secondaryCta}
          </a>
        </div>
        <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-hairline pt-5 font-mono text-xs text-muted-foreground">
          {hero.metrics.map((metric) => (
            <span key={metric.label} className="inline-flex items-center gap-2">
              <span className="size-1 bg-gold" aria-hidden="true" />
              {metric.value}
            </span>
          ))}
        </div>
      </div>

      <div className="lg:col-span-6">
        <HeroGraph />
      </div>
    </section>
  )
}
