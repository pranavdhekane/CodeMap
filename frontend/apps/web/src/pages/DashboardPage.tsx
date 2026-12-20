import { useState, useMemo, useEffect } from "react"
import { Navbar } from "@/sections/Navbar/Navbar"
import { Footer } from "@/sections/Footer/Footer"
import { DashboardHeader } from "@/sections/Dashboard/DashboardHeader"
import {
  FilterBar,
  type ScopeFilter,
  type SortCriteria,
} from "@/sections/Dashboard/FilterBar"
import { ProjectList } from "@/sections/Dashboard/ProjectList"
import { EmptyState } from "@/sections/Dashboard/EmptyState"
import { UploadModal } from "@/sections/Dashboard/UploadModal"
import { DeleteProjectModal } from "@/components/DeleteProjectModal"
import { type DummyProject } from "@/config/content/dashboard"
import {
  fetchProjects,
  seedDemoProject,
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
  onSignOut?: () => void
}

export function DashboardPage({
  pendingImport,
  onClearPendingImport,
  onNavigateLanding,
  onNavigateAnalysis,
  onNavigateDocs,
  onSignOut,
}: DashboardPageProps) {
  const [projects, setProjects] = useState<DummyProject[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSeeding, setIsSeeding] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [activeScope, setActiveScope] = useState<ScopeFilter>("ALL")
  const [activeSort, setActiveSort] = useState<SortCriteria>("RECENT")
  const [isModalOpen, setIsModalOpen] = useState(() => Boolean(pendingImport))
  const [modalInitialTab, setModalInitialTab] = useState<
    "ZIP" | "GIT" | "LOCAL"
  >(() => pendingImport?.tab ?? "ZIP")
  const [modalInitialGit, setModalInitialGit] = useState(
    () => pendingImport?.repo ?? ""
  )
  const [reloadToken, setReloadToken] = useState(0)
  const [projectToDelete, setProjectToDelete] = useState<DummyProject | null>(
    null
  )
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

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
        const msg = err instanceof Error ? err.message : "Failed to load projects"
        setErrorMessage(msg)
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
      const msg =
        err instanceof Error
          ? err.message
          : "Failed to load pre-analyzed demo project"
      setErrorMessage(msg)
    } finally {
      setIsSeeding(false)
    }
  }

  const filteredAndSortedProjects = useMemo(() => {
    let list = [...projects]

    // Search filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.subtitle?.toLowerCase().includes(q) ||
          p.cycleNote?.toLowerCase().includes(q)
      )
    }

    // Sort
    list.sort((a, b) => {
      if (activeSort === "RECENT") return a.order - b.order
      if (activeSort === "NAME_ASC") return a.name.localeCompare(b.name)
      if (activeSort === "CYCLES") return b.cycles - a.cycles
      if (activeSort === "SIZE") return b.sizeBytes - a.sizeBytes
      return 0
    })

    return list
  }, [projects, searchQuery, activeSort])

  const handleProjectCreated = (newProject: DummyProject) => {
    setProjects((prev) => [newProject, ...prev])
    onNavigateAnalysis?.(newProject.id)
  }

  const handleDeleteProject = (project: DummyProject) => {
    setDeleteError(null)
    setProjectToDelete(project)
  }

  const confirmDeleteProject = async () => {
    if (!projectToDelete || isDeleting) return
    try {
      setIsDeleting(true)
      setDeleteError(null)
      await deleteProject(parseInt(projectToDelete.id, 10))
      setProjects((prev) => prev.filter((p) => p.id !== projectToDelete.id))
      setProjectToDelete(null)
    } catch (err: unknown) {
      setDeleteError(
        err instanceof Error ? err.message : "Failed to remove project"
      )
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-paper font-sans text-ink antialiased">
      <Navbar
        isAuthenticated={true}
        onNavigateLanding={onNavigateLanding}
        onNavigateDocs={onNavigateDocs}
        onNavigateDashboard={() => {
          setSearchQuery("")
          setActiveScope("ALL")
          setActiveSort("RECENT")
        }}
        onSignOut={onSignOut || onNavigateLanding}
      />

      <main className="mx-auto flex w-full max-w-6xl flex-grow flex-col px-5 py-8 md:px-8 md:py-12">
        <DashboardHeader
          onNewProject={() => {
            setModalInitialTab("GIT")
            setModalInitialGit("")
            setIsModalOpen(true)
          }}
        />

        {errorMessage && (
          <div className="mb-6 flex items-center justify-between rounded-[2px] border border-destructive/30 bg-danger-soft px-4 py-3 text-destructive">
            <span className="font-mono text-xs">{errorMessage}</span>
            <button
              onClick={() => void loadProjects()}
              className="cursor-pointer rounded-[2px] border border-destructive/30 bg-surface-white px-2.5 py-1 font-sans text-xs font-medium text-destructive hover:bg-danger-soft"
            >
              Retry
            </button>
          </div>
        )}

        <FilterBar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          activeScope={activeScope}
          onScopeChange={setActiveScope}
          activeSort={activeSort}
          onSortChange={setActiveSort}
          countAll={filteredAndSortedProjects.length}
          countMine={filteredAndSortedProjects.length}
        />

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
            onProjectClick={(proj) => onNavigateAnalysis?.(proj.id)}
            onProjectDelete={handleDeleteProject}
          />
        ) : errorMessage ? null : (
          <EmptyState
            onNewProject={() => {
              setModalInitialTab("GIT")
              setModalInitialGit("")
              setIsModalOpen(true)
            }}
            onSeedDemo={handleSeedDemo}
            isSeeding={isSeeding}
          />
        )}
      </main>

      {isModalOpen && (
        <UploadModal
          isOpen={isModalOpen}
          initialTab={modalInitialTab}
          initialGitInput={modalInitialGit}
          onClose={() => setIsModalOpen(false)}
          onProjectCreated={handleProjectCreated}
        />
      )}

      <DeleteProjectModal
        projectName={projectToDelete?.name ?? null}
        isDeleting={isDeleting}
        errorMessage={deleteError}
        onCancel={() => {
          if (!isDeleting) {
            setProjectToDelete(null)
            setDeleteError(null)
          }
        }}
        onConfirm={() => void confirmDeleteProject()}
      />

      <Footer />
    </div>
  )
}
