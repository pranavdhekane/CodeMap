import { Trash2, Folder, GitBranch, ArrowRight, RefreshCw } from "lucide-react"
import type { UiProject } from "@/config/content/dashboard"
import { formatRepoDisplay } from "@/utils/format"

interface ProjectRowProps {
  project: UiProject
  isRefreshing?: boolean
  onClick?: (project: UiProject) => void
  onRefresh?: (project: UiProject) => void
  onDelete?: (project: UiProject) => void
}

export function ProjectRow({
  project,
  isRefreshing = false,
  onClick,
  onRefresh,
  onDelete,
}: ProjectRowProps) {
  const Icon = project.repoUrl ? GitBranch : Folder
  const branchLabel = project.defaultBranch || project.branches[0]

  return (
    <article
      onClick={() => onClick?.(project)}
      tabIndex={0}
      aria-label={`Open ${project.name}`}
      onKeyDown={(event) => {
        if (
          event.target === event.currentTarget &&
          (event.key === "Enter" || event.key === " ")
        ) {
          event.preventDefault()
          onClick?.(project)
        }
      }}
      className="group relative grid cursor-pointer grid-cols-1 items-center gap-2 px-2 py-5 text-left transition-colors duration-150 hover:bg-row-hover md:grid-cols-12 md:gap-4"
    >
      <div className="flex min-w-0 items-start gap-3 md:col-span-4 md:items-center">
        <Icon
          className="mt-0.5 size-4 shrink-0 text-ink md:mt-0"
          strokeWidth={1.5}
        />
        <div className="flex min-w-0 flex-col">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="truncate font-sans text-[15px] font-semibold tracking-tight text-ink transition-colors group-hover:text-accent">
              {project.name}
            </span>
            {project.runsCount > 1 && (
              <span className="shrink-0 border border-hairline bg-surface-container-low px-1.5 py-0.5 font-mono text-xs text-muted-foreground tabular-nums">
                {project.runsCount} runs
              </span>
            )}
            {project.hasFailedRefresh && (
              <span
                className="shrink-0 border border-destructive/30 bg-danger-soft px-1.5 py-0.5 font-mono text-xs text-destructive"
                title="Most recent refresh failed; showing latest successful run."
              >
                Latest refresh failed
              </span>
            )}
          </div>
          {project.repoUrl && (
            <span className="truncate font-mono text-xs text-muted-foreground">
              {formatRepoDisplay(project.repoUrl)}
              {branchLabel ? ` · ${branchLabel}` : ""}
              {project.branches.length > 1
                ? ` (+${project.branches.length - 1})`
                : ""}
            </span>
          )}
        </div>
      </div>

      <div className="font-mono text-xs text-muted-foreground md:col-span-2">
        <span className="md:hidden">Analyzed </span>
        {project.lastAnalyzed}
      </div>

      <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-ink tabular-nums md:col-span-4">
        <span>{project.modules} modules</span>
        <span className="text-hairline-strong">·</span>
        <span>{project.edges} edges</span>
        <span className="text-hairline-strong">·</span>

        {project.cycles > 0 ? (
          <span
            className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-accent"
            title={project.cycleNote || "Circular dependency flagged"}
          >
            <span
              className="size-1.5 rounded-full bg-accent"
              aria-hidden="true"
            />
            {project.cycles} cycle{project.cycles > 1 ? "s" : ""}
          </span>
        ) : (
          <span className="text-muted-foreground">0 cycles</span>
        )}
      </div>

      <div className="font-mono text-xs text-muted-foreground tabular-nums md:col-span-1 md:text-right">
        {project.symbols}
        <span className="md:hidden"> symbols</span>
      </div>

      <div className="flex items-center justify-end gap-1.5 md:col-span-1">
        {project.repoUrl && onRefresh && (
          <button
            type="button"
            disabled={isRefreshing}
            title={isRefreshing ? "Refreshing…" : "Refresh repository"}
            aria-label={`Refresh ${project.name}`}
            onClick={(e) => {
              e.stopPropagation()
              onRefresh(project)
            }}
            className="cursor-pointer p-1.5 text-muted-foreground transition-colors hover:text-accent disabled:cursor-wait disabled:opacity-60"
          >
            <RefreshCw
              className={`size-3.5 ${isRefreshing ? "animate-spin text-accent" : ""}`}
              strokeWidth={1.6}
            />
          </button>
        )}
        {onDelete && (
          <button
            type="button"
            title="Delete project"
            aria-label={`Delete ${project.name}`}
            onClick={(e) => {
              e.stopPropagation()
              onDelete(project)
            }}
            className="cursor-pointer p-1.5 text-muted-foreground transition-colors hover:text-destructive"
          >
            <Trash2 className="size-3.5" strokeWidth={1.6} />
          </button>
        )}
        <ArrowRight
          className="size-4 text-ink transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-accent"
          strokeWidth={1.6}
        />
      </div>
    </article>
  )
}
