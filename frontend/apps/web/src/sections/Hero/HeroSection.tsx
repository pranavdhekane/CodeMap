import { ArrowRight, Check } from "lucide-react"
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
      className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-14 md:px-8 md:py-20 lg:grid-cols-2 lg:gap-16"
    >
      <div>
        <p className="mb-4 text-sm font-medium text-accent">{hero.engineTag}</p>
        <h1 className="max-w-lg text-4xl leading-tight font-semibold tracking-tight text-ink lg:text-5xl">
          {hero.titleLight} {hero.titleBold}
        </h1>
        <p className="mt-5 max-w-lg text-base leading-relaxed text-muted-foreground">
          {hero.description}
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-4">
          <Button size="lg" onClick={onAnalyze}>
            {hero.primaryCta}
            <ArrowRight />
          </Button>
          <a
            href="#architecture"
            className="text-sm font-medium text-muted-foreground hover:text-accent"
          >
            {hero.secondaryCta}
          </a>
        </div>
        <div className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
          {hero.metrics.map((metric) => (
            <span
              key={metric.label}
              className="inline-flex items-center gap-1.5"
            >
              <Check className="size-3.5 text-success" />
              {metric.value}
            </span>
          ))}
        </div>
      </div>
      <HeroGraph />
    </section>
  )
}
