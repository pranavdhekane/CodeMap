import { Plus } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import { isLocalMode } from "@/config/mode"

interface DashboardHeaderProps {
  showActions?: boolean
  onNewProject: () => void
}

export function DashboardHeader({
  showActions = true,
  onNewProject,
}: DashboardHeaderProps) {
  const isLocal = isLocalMode()

  return (
    <header className="flex flex-col justify-between gap-5 border-b border-hairline pb-7 sm:flex-row sm:items-end">
      <div>
        <h1 className="font-sans text-3xl font-medium tracking-[-0.03em] text-ink md:text-[38px]">
          Your <em className="font-accent font-normal text-accent">projects</em>
        </h1>
        {showActions && (
          <p className="mt-1.5 text-sm text-muted-foreground">
            Analyze a public Git URL or{" "}
            <span className="font-mono text-xs text-ink">owner/repo</span>, a
            ZIP archive, or {isLocal ? "a local folder" : "a folder upload"}.
          </p>
        )}
      </div>
      {showActions && (
        <Button variant="secondary" onClick={onNewProject}>
          <Plus />
          New project
        </Button>
      )}
    </header>
  )
}
