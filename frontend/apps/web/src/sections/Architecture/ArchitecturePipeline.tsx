import { FolderUp, Network, ListChecks } from "lucide-react"
import { landingContent } from "@/config/content/landing"
import { SectionHeader } from "@/components/SectionHeader"

const icons = [FolderUp, Network, ListChecks]
export function ArchitecturePipeline() {
  const { architecture } = landingContent
  return (
    <section
      id="architecture"
      className="mx-auto max-w-6xl px-5 py-14 md:px-8 md:py-16"
    >
      <SectionHeader
        indexLabel={architecture.index}
        lightTitle={architecture.titleLight}
        boldTitle={architecture.titleBold}
      />
      <div className="grid gap-4 md:grid-cols-3">
        {architecture.stages.map((stage, index) => {
          const Icon = icons[index]
          return (
            <article
              key={stage.stage}
              className="rounded-xl border border-hairline bg-surface-white p-6"
            >
              <div className="mb-5 flex items-center justify-between">
                <span className="flex size-10 items-center justify-center rounded-lg bg-accent-soft text-accent">
                  {Icon && <Icon className="size-5" strokeWidth={1.75} />}
                </span>
                <span className="text-sm text-muted-foreground">
                  {stage.stage}
                </span>
              </div>
              <h3 className="text-base font-semibold">{stage.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {stage.desc}
              </p>
            </article>
          )
        })}
      </div>
    </section>
  )
}
