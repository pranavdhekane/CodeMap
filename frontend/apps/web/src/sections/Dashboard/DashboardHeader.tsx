import { Plus } from "lucide-react"
import { Button } from "@workspace/ui/components/button"

interface DashboardHeaderProps {
  onNewProject: () => void
}

export function DashboardHeader({ onNewProject }: DashboardHeaderProps) {
  return (
    <header className="flex flex-col justify-between gap-5 border-b border-hairline pb-7 sm:flex-row sm:items-end">
      <div>
        <p className="mb-1.5 inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
          Workspace
        </p>
        <h1 className="font-sans text-3xl font-medium tracking-[-0.03em] text-ink md:text-[38px]">
          Your <em className="font-accent font-normal text-accent">projects</em>
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Analyze a public Git URL or <span className="font-mono text-xs text-ink">user/repo</span>, a ZIP archive, or a local folder.
        </p>
      </div>
      <Button onClick={onNewProject}>
        <Plus />
        New project
      </Button>
    </header>
  )
}
