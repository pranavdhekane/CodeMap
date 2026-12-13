import { Trash2, Folder } from "lucide-react"
import type { DummyProject } from "@/config/content/dashboard"

interface ProjectRowProps {
  project: DummyProject
  onClick?: (project: DummyProject) => void
  onDelete?: (project: DummyProject) => void
}

export function ProjectRow({ project, onClick, onDelete }: ProjectRowProps) {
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
      className="group relative grid cursor-pointer grid-cols-1 items-center gap-2 px-3 py-4 text-left transition-colors duration-150 hover:bg-row-hover md:grid-cols-12 md:gap-4 md:px-4"
    >
      {/* Project name */}
      <div className="flex items-center gap-3 md:col-span-4">
        <Folder className="size-5 shrink-0 text-accent" strokeWidth={1.75} />
        <div className="flex flex-col">
          <span className="font-sans text-[17px] font-semibold text-ink transition-colors group-hover:text-accent">
            {project.name}
          </span>
          {project.subtitle && (
            <span className="font-sans text-sm text-muted-foreground md:hidden">
              {project.subtitle}
            </span>
          )}
        </div>
      </div>

      {/* Col 2: Timestamp */}
      <div className="font-sans text-xs text-muted-foreground md:col-span-2">
        {project.uploadedAt}
      </div>

      {/* Col 3: Graph Metrics */}
      <div className="flex flex-wrap items-center gap-1.5 font-sans text-xs text-ink md:col-span-4">
        <span>{project.modules} modules</span>
        <span className="text-neutral-300">·</span>
        <span>{project.edges} edges</span>
        <span className="text-neutral-300">·</span>

        {project.cycles > 0 ? (
          <span
            className="inline-flex items-center gap-1 border border-destructive/25 bg-danger-soft px-1.5 py-0.5 font-sans text-xs font-semibold text-destructive"
            title={project.cycleNote || "Circular dependency flagged"}
          >
            <span className="size-1 bg-destructive" />
            {project.cycles} cycle{project.cycles > 1 ? "s" : ""}
          </span>
        ) : (
          <span className="text-muted-foreground">0 cycles</span>
        )}
      </div>

      {/* Col 4: Size */}
      <div className="font-sans text-xs text-muted-foreground md:col-span-1 md:text-right">
        {project.size}
      </div>

      {/* Col 5: Actions */}
      <div className="flex items-center justify-end gap-2 font-sans md:col-span-1">
        {onDelete && (
          <button
            type="button"
            title="Remove project from history"
            onClick={(e) => {
              e.stopPropagation()
              onDelete(project)
            }}
            className="rounded p-1 text-muted-foreground opacity-100 transition-colors hover:bg-danger-soft hover:text-destructive"
          >
            <Trash2 className="size-4" />
          </button>
        )}
        <span className="text-lg text-ink transition-transform duration-150 group-hover:text-accent">
          →
        </span>
      </div>
    </article>
  )
}
