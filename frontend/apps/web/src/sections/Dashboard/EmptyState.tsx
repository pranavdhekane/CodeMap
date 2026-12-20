import { Button } from "@workspace/ui/components/button"
import { ConstellationCompass } from "@/components/Illustrations"

interface EmptyStateProps {
  onNewProject: () => void
  onSeedDemo?: () => void
  isSeeding?: boolean
}

export function EmptyState({
  onNewProject,
  onSeedDemo,
  isSeeding,
}: EmptyStateProps) {
  return (
    <section className="flex w-full flex-col items-center justify-center py-16 text-center md:py-24">
      <ConstellationCompass className="mb-6 h-auto w-60 max-w-full" />

      <h2 className="font-sans text-3xl font-medium tracking-[-0.025em] text-ink">
        No <em className="font-accent font-normal text-accent">projects</em> yet
      </h2>

      <p className="mt-2.5 max-w-md text-sm leading-relaxed text-muted-foreground">
        Add a public Git URL or <span className="font-mono text-xs text-ink">user/repo</span>, a ZIP archive, or a local folder — or explore the sample project.
      </p>

      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Button size="lg" onClick={onNewProject}>
          Add project
        </Button>

        {onSeedDemo && (
          <Button
            variant="outline"
            size="lg"
            onClick={onSeedDemo}
            disabled={isSeeding}
          >
            {isSeeding ? "Loading…" : "Explore sample project"}
          </Button>
        )}
      </div>
    </section>
  )
}
