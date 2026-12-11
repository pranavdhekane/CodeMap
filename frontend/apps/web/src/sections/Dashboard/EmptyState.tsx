import { FolderOpen } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import { dashboardContent } from "@/config/content/dashboard"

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
  const { emptyState } = dashboardContent

  return (
    <section className="flex w-full flex-col items-center justify-center py-20 text-center md:py-28">
      {/* 32px Folder icon in framed square box */}
      <div className="mb-6 flex size-14 items-center justify-center rounded-xl border border-hairline bg-surface-container-low text-ink">
        <FolderOpen className="size-8 text-ink" strokeWidth={1.5} />
      </div>

      <h2 className="mb-2 font-sans text-2xl font-bold tracking-tight text-ink md:text-3xl">
        {emptyState.title}
      </h2>

      <p className="mb-8 max-w-md font-sans text-base text-muted-foreground md:text-lg">
        {emptyState.description}
      </p>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button size="lg" onClick={onNewProject} className="gap-2">
          <span>{emptyState.cta}</span>
          <span className="transition-transform duration-150">→</span>
        </Button>

        {onSeedDemo && (
          <Button
            variant="outline"
            size="lg"
            onClick={onSeedDemo}
            disabled={isSeeding}
            className="gap-2"
          >
            <span>
              {isSeeding ? "Loading demo…" : "Explore a sample project"}
            </span>
          </Button>
        )}
      </div>

      <div className="mt-8 flex items-center gap-2 font-sans text-xs text-muted-foreground">
        <span>{emptyState.privacyBadge}</span>
      </div>
    </section>
  )
}
