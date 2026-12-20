import { FolderUp, Network, ListChecks } from "lucide-react"
import { landingContent } from "@/config/content/landing"
import { SectionHeader } from "@/components/SectionHeader"

const icons = [FolderUp, Network, ListChecks]

export function ArchitecturePipeline() {
  const { architecture } = landingContent
  return (
    <section
      id="architecture"
      className="mx-auto max-w-6xl px-5 py-16 md:px-8 md:py-20"
    >
      <SectionHeader
        indexLabel={`01 / ${architecture.index}`}
        lightTitle={architecture.titleLight}
        boldTitle={architecture.titleBold}
      />
      <div className="grid divide-y divide-hairline border border-hairline bg-surface-white md:grid-cols-3 md:divide-x md:divide-y-0">
        {architecture.stages.map((stage, index) => {
          const Icon = icons[index]
          return (
            <article key={stage.stage} className="flex flex-col p-6 md:p-7">
              <div className="mb-8 flex items-center justify-between">
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  {stage.stage}
                </span>
                {Icon && (
                  <Icon className="size-5 text-accent" strokeWidth={1.5} />
                )}
              </div>
              <h3 className="font-sans text-lg font-semibold tracking-tight text-ink">
                {stage.title}
              </h3>
              <p className="mt-2.5 flex-1 font-serif text-[16px] leading-[1.6] text-muted-foreground">
                {stage.desc}
              </p>
              <p className="mt-6 border-t border-hairline pt-3.5 font-mono text-xs text-muted-foreground">
                {stage.meta}
              </p>
            </article>
          )
        })}
      </div>
    </section>
  )
}
