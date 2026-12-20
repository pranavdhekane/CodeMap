import { ArrowRight } from "lucide-react"
import { landingContent } from "@/config/content/landing"

interface FinalCtaProps {
  onAnalyze?: () => void
}

export function FinalCta({ onAnalyze }: FinalCtaProps) {
  const { finalCta } = landingContent
  return (
    <section id="analyze" className="mx-auto max-w-6xl px-5 pb-16 md:px-8">
      <div className="bg-canvas-grid flex flex-col justify-between gap-8 rounded-[3px] border border-canvas-hairline bg-canvas-bg p-8 text-canvas-ink sm:p-12 md:flex-row md:items-center">
        <div>
          <p className="mb-3 inline-flex items-center gap-2 font-mono text-xs text-canvas-muted">
            <span className="size-1.5 bg-canvas-gold" aria-hidden="true" />
            <span>{finalCta.badge}</span>
          </p>
          <h2 className="font-sans text-3xl leading-[1.12] tracking-[-0.025em] text-canvas-ink md:text-[38px]">
            <span className="font-light">{finalCta.titleLight}</span>
            <span className="font-semibold">{finalCta.titleBold}</span>
          </h2>
          <p className="mt-3 max-w-md font-serif text-[17px] text-canvas-muted">
            {finalCta.description}
          </p>
        </div>
        <button
          type="button"
          onClick={onAnalyze}
          className="group inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[2px] bg-canvas-ink px-6 font-sans text-sm font-medium text-canvas-bg transition-opacity duration-150 hover:opacity-90"
        >
          <span>{finalCta.primaryCta}</span>
          <ArrowRight className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" />
        </button>
      </div>
    </section>
  )
}
