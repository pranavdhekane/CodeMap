import { Trash2, Folder, GitBranch, ArrowRight } from "lucide-react"
import type { DummyProject } from "@/config/content/dashboard"

interface ProjectRowProps {
  project: DummyProject
  onClick?: (project: DummyProject) => void
  onDelete?: (project: DummyProject) => void
}

export function ProjectRow({ project, onClick, onDelete }: ProjectRowProps) {
  const Icon = project.repoUrl ? GitBranch : Folder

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
          <span className="truncate font-sans text-[15px] font-semibold tracking-tight text-ink transition-colors group-hover:text-accent">
            {project.name}
          </span>
          {project.repoUrl ? (
            <span className="truncate font-mono text-[11px] text-muted-foreground">
              {project.repoUrl.replace(/^https?:\/\//i, "")}
            </span>
          ) : null}
        </div>
      </div>

      <div className="font-mono text-xs text-muted-foreground md:col-span-2">
        {project.uploadedAt}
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
            <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
            {project.cycles} cycle{project.cycles > 1 ? "s" : ""}
          </span>
        ) : (
          <span className="text-muted-foreground">0 cycles</span>
        )}
      </div>

      <div className="font-mono text-xs text-muted-foreground tabular-nums md:col-span-1 md:text-right">
        {project.size}
      </div>

      <div className="flex items-center justify-end gap-2 md:col-span-1">
        {onDelete && (
          <button
            type="button"
            title="Remove project from history"
            aria-label={`Remove ${project.name}`}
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
