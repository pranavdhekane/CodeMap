import { ProjectRow } from "./ProjectRow"
import { dashboardContent, type UiProject } from "@/config/content/dashboard"

interface ProjectListProps {
  projects: UiProject[]
  refreshingId?: number | null
  onProjectClick?: (project: UiProject) => void
  onProjectRefresh?: (project: UiProject) => void
  onProjectDelete?: (project: UiProject) => void
}

export function ProjectList({
  projects,
  refreshingId = null,
  onProjectClick,
  onProjectRefresh,
  onProjectDelete,
}: ProjectListProps) {
  const { tableHeader } = dashboardContent

  const totalModules = projects.reduce((acc, p) => acc + p.modules, 0)
  const totalCycles = projects.reduce((acc, p) => acc + p.cycles, 0)

  return (
    <div className="mt-2 w-full">
      <div className="hidden grid-cols-12 gap-4 border-b border-ink px-2 py-3 text-left text-xs font-medium text-muted-foreground md:grid">
        <div className="col-span-4">{tableHeader.repository}</div>
        <div className="col-span-2">{tableHeader.timestamp}</div>
        <div className="col-span-4">{tableHeader.metrics}</div>
        <div className="col-span-1 text-right">{tableHeader.symbols}</div>
        <div className="col-span-1 text-right">{tableHeader.action}</div>
      </div>

      <div className="divide-y divide-hairline">
        {projects.map((project) => (
          <ProjectRow
            key={project.id}
            project={project}
            isRefreshing={refreshingId === project.id}
            onClick={onProjectClick}
            onRefresh={onProjectRefresh}
            onDelete={onProjectDelete}
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline px-2 py-4 font-mono text-xs text-muted-foreground tabular-nums">
        <span>
          {projects.length} project{projects.length === 1 ? "" : "s"}
        </span>
        <span>
          {totalModules} modules · {totalCycles} cycle
          {totalCycles === 1 ? "" : "s"}
        </span>
      </div>
    </div>
  )
}
