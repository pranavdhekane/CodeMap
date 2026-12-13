import { Plus } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import { dashboardContent } from "@/config/content/dashboard"

interface DashboardHeaderProps {
  onNewProject: () => void
}

export function DashboardHeader({ onNewProject }: DashboardHeaderProps) {
  return (
    <header className="flex flex-col justify-between gap-5 pb-8 sm:flex-row sm:items-center">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-ink">
          Your projects
        </h1>
        <p className="mt-2 max-w-xl text-sm text-muted-foreground">
          {dashboardContent.header.description}
        </p>
      </div>
      <Button onClick={onNewProject}>
        <Plus />
        New project
      </Button>
    </header>
  )
}
