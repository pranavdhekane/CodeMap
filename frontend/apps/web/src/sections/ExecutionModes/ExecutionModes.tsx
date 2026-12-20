import { Check, Cloud, Laptop } from "lucide-react"
import { landingContent } from "@/config/content/landing"
import { SectionHeader } from "@/components/SectionHeader"
import { Button } from "@workspace/ui/components/button"
import { isLocalMode } from "@/config/mode"

interface ExecutionModesProps {
  onNavigateLogin?: () => void
  onNavigateDashboard?: () => void
}

export function ExecutionModes({
  onNavigateLogin,
  onNavigateDashboard,
}: ExecutionModesProps) {
  const { executionModes } = landingContent
  const isLocal = isLocalMode()

  return (
    <section
      id="modes"
      className="mx-auto max-w-6xl px-5 py-16 md:px-8 md:py-20"
    >
      <SectionHeader
        indexLabel={`03 / ${executionModes.index}`}
        lightTitle={executionModes.titleLight}
        boldTitle={executionModes.titleBold}
      />
      <div className="grid divide-y divide-hairline border border-hairline bg-surface-white md:grid-cols-2 md:divide-x md:divide-y-0">
        {[executionModes.localMode, executionModes.cloudMode].map(
          (mode, index) => (
            <article key={mode.runtime} className="flex flex-col p-7 sm:p-9">
              <div className="mb-6 flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 font-mono text-xs text-ink">
                  {index === 0 ? (
                    <Laptop className="size-4 text-gold" strokeWidth={1.6} />
                  ) : (
                    <Cloud className="size-4 text-accent" strokeWidth={1.6} />
                  )}
                  {mode.runtime}
                </span>
                <span className="font-mono text-xs text-muted-foreground">
                  {mode.badge}
                </span>
              </div>
              <h3 className="font-sans text-xl font-semibold tracking-tight text-ink">
                {mode.title}
              </h3>
              <p className="mt-2.5 font-serif text-[16px] leading-[1.6] text-muted-foreground">
                {mode.desc}
              </p>
              <ul className="my-7 space-y-2.5 text-sm text-ink">
                {mode.points.map((point) => (
                  <li key={point} className="flex items-start gap-2.5">
                    <Check
                      className="mt-1 size-3.5 shrink-0 text-success"
                      strokeWidth={2}
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-auto border-t border-hairline pt-5">
                {index === 0 ? (
                  isLocal ? (
                    <Button variant="outline" onClick={onNavigateDashboard}>
                      Open local workspace
                    </Button>
                  ) : (
                    <a
                      href="#architecture"
                      className="border-b border-ink pb-0.5 text-sm font-medium text-ink transition-colors hover:border-accent hover:text-accent"
                    >
                      {mode.cta}
                    </a>
                  )
                ) : isLocal ? (
                  <p className="font-mono text-xs text-muted-foreground">
                    available when configured in cloud mode
                  </p>
                ) : (
                  <Button variant="outline" onClick={onNavigateLogin}>
                    {mode.cta}
                  </Button>
                )}
              </div>
            </article>
          )
        )}
      </div>
      <p className="mt-5 font-mono text-xs text-muted-foreground">
        <span className="text-ink">{executionModes.aiDisclosure.title}</span>{" "}
        {executionModes.aiDisclosure.desc}
      </p>
    </section>
  )
}
