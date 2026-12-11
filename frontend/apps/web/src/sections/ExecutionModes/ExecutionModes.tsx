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
      className="mx-auto max-w-6xl px-5 py-14 md:px-8 md:py-16"
    >
      <SectionHeader
        indexLabel={executionModes.index}
        lightTitle={executionModes.titleLight}
        boldTitle={executionModes.titleBold}
      />
      <div className="grid gap-5 md:grid-cols-2">
        {[executionModes.localMode, executionModes.cloudMode].map(
          (mode, index) => (
            <article
              key={mode.runtime}
              className="flex flex-col rounded-xl border border-hairline bg-surface-white p-6 sm:p-7"
            >
              <div className="mb-5 flex items-center gap-2 text-sm font-medium text-accent">
                {index === 0 ? (
                  <Laptop className="size-5" />
                ) : (
                  <Cloud className="size-5" />
                )}
                {mode.runtime}
              </div>
              <h3 className="text-xl font-semibold">{mode.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {mode.desc}
              </p>
              <ul className="my-6 space-y-3 text-sm">
                {mode.points.map((point) => (
                  <li key={point} className="flex items-center gap-2">
                    <Check className="size-4 shrink-0 text-success" />
                    {point}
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
                      className="text-sm font-medium text-accent"
                    >
                      {mode.cta}
                    </a>
                  )
                ) : isLocal ? (
                  <p className="text-sm text-muted-foreground">
                    Available in cloud mode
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
      <p className="mt-5 text-sm text-muted-foreground">
        <span className="font-medium text-ink">
          {executionModes.aiDisclosure.title}
        </span>{" "}
        {executionModes.aiDisclosure.desc}
      </p>
    </section>
  )
}
