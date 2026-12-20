import { useState, useMemo, useEffect } from "react"
import { PageShell } from "@/components/PageShell"
import { DashboardHeader } from "@/sections/Dashboard/DashboardHeader"
import {
  FilterBar,
  type SortCriteria,
} from "@/sections/Dashboard/FilterBar"
import { ProjectList } from "@/sections/Dashboard/ProjectList"
import { EmptyState } from "@/sections/Dashboard/EmptyState"
import { UploadModal } from "@/sections/Dashboard/UploadModal"
import { ConfirmModal } from "@/components/ConfirmModal"
import { ErrorBanner } from "@/components/ErrorBanner"
import { Button } from "@workspace/ui/components/button"
import { type UiProject } from "@/config/content/dashboard"
import { isLocalMode } from "@/config/mode"
import {
  fetchProjects,
  seedDemoProject,
  refreshProject,
  deleteProject,
  projectItemToUi,
} from "@/api/projects"
import type { PendingImport } from "@/App"

interface DashboardPageProps {
  pendingImport?: PendingImport | null
  onClearPendingImport?: () => void
  onNavigateLanding?: () => void
  onNavigateAnalysis?: (projectId: string) => void
  onNavigateDocs?: () => void
  onNavigateIntegrations?: () => void
  onSignOut?: () => void
}

export function DashboardPage({
  pendingImport,
  onClearPendingImport,
  onNavigateLanding,
  onNavigateAnalysis,
  onNavigateDocs,
  onNavigateIntegrations,
  onSignOut,
}: DashboardPageProps) {
  const isLocal = isLocalMode()
  const [projects, setProjects] = useState<UiProject[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSeeding, setIsSeeding] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [activeSort, setActiveSort] = useState<SortCriteria>("RECENT")
  const [isModalOpen, setIsModalOpen] = useState(() => Boolean(pendingImport))
  const [modalInitialTab, setModalInitialTab] = useState<
    "ZIP" | "GIT" | "LOCAL"
  >(() => pendingImport?.tab ?? "GIT")
  const [modalInitialGit, setModalInitialGit] = useState(
    () => pendingImport?.repo ?? ""
  )
  const [reloadToken, setReloadToken] = useState(0)
  const [projectToDelete, setProjectToDelete] = useState<UiProject | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [refreshingId, setRefreshingId] = useState<number | null>(null)

  useEffect(() => {
    if (!pendingImport) return
    onClearPendingImport?.()
  }, [pendingImport, onClearPendingImport])

  const loadProjects = () => {
    setIsLoading(true)
    setErrorMessage(null)
    setReloadToken((count) => count + 1)
  }

  useEffect(() => {
    let active = true
    void fetchProjects()
      .then((items) => {
        if (!active) return
        setProjects(items.map((item, idx) => projectItemToUi(item, idx)))
        setErrorMessage(null)
      })
      .catch((err: unknown) => {
        if (!active) return
        setErrorMessage(
          err instanceof Error ? err.message : "Failed to load projects"
        )
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [reloadToken])

  const handleSeedDemo = async () => {
    try {
      setIsSeeding(true)
      setErrorMessage(null)
      const seeded = await seedDemoProject()
      const uiProject = projectItemToUi(seeded, 0)
      setProjects((prev) => [uiProject, ...prev])
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Failed to load sample project"
      )
    } finally {
      setIsSeeding(false)
    }
  }

  const filteredAndSortedProjects = useMemo(() => {
    let list = [...projects]

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.subtitle?.toLowerCase().includes(q) ||
          p.cycleNote?.toLowerCase().includes(q)
      )
    }

    list.sort((a, b) => {
      if (activeSort === "RECENT") return a.order - b.order
      if (activeSort === "NAME_ASC") return a.name.localeCompare(b.name)
      if (activeSort === "CYCLES") return b.cycles - a.cycles
      if (activeSort === "SYMBOLS") return b.symbols - a.symbols
      return 0
    })

    return list
  }, [projects, searchQuery, activeSort])

  const openNewProjectModal = () => {
    setModalInitialTab("GIT")
    setModalInitialGit("")
    setIsModalOpen(true)
  }

  const handleProjectCreated = (newProject: UiProject) => {
    setProjects((prev) => [newProject, ...prev])
    onNavigateAnalysis?.(String(newProject.id))
  }

  const handleRefreshProject = async (project: UiProject) => {
    if (refreshingId !== null) return
    try {
      setRefreshingId(project.id)
      setErrorMessage(null)
      const updated = await refreshProject(project.id)
      setProjects((prev) =>
        prev.map((p) =>
          p.id === project.id ? projectItemToUi(updated, p.order) : p
        )
      )
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to refresh repository"
      )
      window.scrollTo({ top: 0, behavior: "smooth" })
    } finally {
      setRefreshingId(null)
    }
  }

  const handleDeleteProject = (project: UiProject) => {
    setDeleteError(null)
    setProjectToDelete(project)
  }

  const confirmDeleteProject = async () => {
    if (!projectToDelete || isDeleting) return
    try {
      setIsDeleting(true)
      setDeleteError(null)
      await deleteProject(projectToDelete.id)
      setProjects((prev) => prev.filter((p) => p.id !== projectToDelete.id))
      setProjectToDelete(null)
    } catch (err: unknown) {
      setDeleteError(
        err instanceof Error ? err.message : "Failed to delete project"
      )
    } finally {
      setIsDeleting(false)
    }
  }

  const hasProjects = projects.length > 0

  return (
    <PageShell
      isAuthenticated={!isLocal}
      activePage="dashboard"
      mainClassName="mx-auto flex w-full max-w-6xl flex-grow flex-col px-5 py-8 md:px-8 md:py-12"
      onNavigateLanding={onNavigateLanding}
      onNavigateDocs={onNavigateDocs}
      onNavigateIntegrations={onNavigateIntegrations}
      onNavigateDashboard={() => {
        setSearchQuery("")
        setActiveSort("RECENT")
      }}
      onSignOut={onSignOut}
    >
      <DashboardHeader
        showActions={!isLoading && hasProjects}
        onNewProject={openNewProjectModal}
      />

      {errorMessage && (
        <ErrorBanner
          message={errorMessage}
          onRetry={loadProjects}
          onDismiss={() => setErrorMessage(null)}
          className="mt-6"
        />
      )}

      {!isLoading && hasProjects && (
        <FilterBar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          activeSort={activeSort}
          onSortChange={setActiveSort}
        />
      )}

      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <div className="mb-4 size-6 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          <span className="font-mono text-xs text-muted-foreground">
            Loading projects…
          </span>
        </div>
      ) : filteredAndSortedProjects.length > 0 ? (
        <ProjectList
          projects={filteredAndSortedProjects}
          refreshingId={refreshingId}
          onProjectClick={(proj) => onNavigateAnalysis?.(String(proj.id))}
          onProjectRefresh={(proj) => void handleRefreshProject(proj)}
          onProjectDelete={handleDeleteProject}
        />
      ) : hasProjects ? (
        <div className="flex flex-col items-center justify-center gap-4 py-20 text-center">
          <p className="font-mono text-xs text-muted-foreground">
            No projects match &ldquo;{searchQuery.trim()}&rdquo;.
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSearchQuery("")}
          >
            Clear search
          </Button>
        </div>
      ) : errorMessage ? null : (
        <EmptyState
          onNewProject={openNewProjectModal}
          onSeedDemo={handleSeedDemo}
          isSeeding={isSeeding}
        />
      )}

      {isModalOpen && (
        <UploadModal
          isOpen={isModalOpen}
          initialTab={modalInitialTab}
          initialGitInput={modalInitialGit}
          onClose={() => setIsModalOpen(false)}
          onProjectCreated={handleProjectCreated}
        />
      )}

      <ConfirmModal
        isOpen={Boolean(projectToDelete)}
        title="Delete project?"
        description={
          <>
            Delete{" "}
            <span className="font-mono font-medium text-ink">
              {projectToDelete?.name}
            </span>{" "}
            and all of its saved analysis runs? This action cannot be undone.
          </>
        }
        confirmLabel="Delete project"
        confirmingLabel="Deleting…"
        isBusy={isDeleting}
        errorMessage={deleteError}
        onCancel={() => {
          if (!isDeleting) {
            setProjectToDelete(null)
            setDeleteError(null)
          }
        }}
        onConfirm={() => void confirmDeleteProject()}
      />
    </PageShell>
  )
}
