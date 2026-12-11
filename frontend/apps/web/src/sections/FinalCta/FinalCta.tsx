import { Button } from "@workspace/ui/components/button"
import { landingContent } from "@/config/content/landing"

interface FinalCtaProps {
  onAnalyze?: () => void
}
export function FinalCta({ onAnalyze }: FinalCtaProps) {
  const { finalCta } = landingContent
  return (
    <section id="analyze" className="mx-auto max-w-6xl px-5 pb-14 md:px-8">
      <div className="flex flex-col justify-between gap-6 rounded-xl border border-hairline bg-accent-soft p-6 sm:p-8 md:flex-row md:items-center">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">
            {finalCta.titleLight}
            {finalCta.titleBold}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {finalCta.description}
          </p>
        </div>
        <Button size="lg" onClick={onAnalyze}>
          {finalCta.primaryCta}
        </Button>
      </div>
    </section>
  )
}
