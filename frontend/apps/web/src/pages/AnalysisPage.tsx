import { lazy, Suspense, useState, useEffect, useMemo } from "react"
import {
  ArrowLeft,
  Download,
  Search,
  Trash2,
  RefreshCw,
  GitBranch,
  KeyRound,
} from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import { PageShell } from "@/components/PageShell"
import { ConfirmModal } from "@/components/ConfirmModal"
import { ErrorBanner } from "@/components/ErrorBanner"
import { OverviewTab } from "@/sections/Analysis/OverviewTab"
import { FindingsTab } from "@/sections/Analysis/FindingsTab"
import { DocsTab } from "@/sections/Analysis/DocsTab"
import { SymbolsTab } from "@/sections/Analysis/SymbolsTab"
import { HeatmapTab } from "@/sections/Analysis/HeatmapTab"
import { ChangesTab } from "@/sections/Analysis/ChangesTab"
import { buildGuide } from "@/sections/Analysis/guideMarkdown"
import {
  CYCLES_FILTER,
  cyclesOf,
  type CycleChoice,
} from "@/sections/Analysis/cycles"
import type { GraphMode } from "@/sections/Analysis/graphModel"
import { buildRunIndex } from "@/sections/Analysis/runIndex"
import { isLocalMode } from "@/config/mode"
import {
  formatRepoDisplay,
  formatTriggerLabel,
  pluralize,
  sanitizeFilename,
} from "@/utils/format"
import {
  fetchProjects,
  fetchProject,
  fetchProjectRuns,
  fetchAnalysisRun,
  refreshProject,
  deleteProject,
  type ProjectItem,
  type ProjectRun,
  type AnalysisRunDetails,
  type RunFinding,
  formatRelativeTime,
} from "@/api/projects"

// The graph library is large, so it only loads with the Graph tab.
const GraphChamber = lazy(() =>
  import("@/sections/Analysis/GraphChamber").then((m) => ({
    default: m.GraphChamber,
  }))
)

interface AnalysisPageProps {
  projectId?: string | null
  onNavigateDashboard: () => void
  onNavigateLanding?: () => void
  onNavigateDocs?: () => void
  onNavigateIntegrations?: (projectId?: number) => void
  onSignOut?: () => void
}

type TabType =
  "overview" | "docs" | "graph" | "heatmap" | "findings" | "symbols" | "changes"

const SEARCH_LABELS: Partial<Record<TabType, string>> = {
  graph: "Find in graph",
  findings: "Filter findings",
  docs: "Search the docs",
  symbols: "Filter symbols",
  heatmap: "Filter heatmap",
}

function downloadFile(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement("a")
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export function AnalysisPage({
  projectId,
  onNavigateDashboard,
  onNavigateLanding,
  onNavigateDocs,
  onNavigateIntegrations,
  onSignOut,
}: AnalysisPageProps) {
  const isLocal = isLocalMode()
  const [project, setProject] = useState<ProjectItem | null>(null)
  const [runs, setRuns] = useState<ProjectRun[]>([])
  const [runsError, setRunsError] = useState(false)
  const [run, setRun] = useState<AnalysisRunDetails | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isLoadingRun, setIsLoadingRun] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [refreshBranch, setRefreshBranch] = useState("")
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const [isDeleting, setIsDeleting] = useState(false)
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<TabType>("overview")
  const [graphMode, setGraphMode] = useState<GraphMode>("import")
  const [searchQuery, setSearchQuery] = useState("")
  const [openSymbolKey, setOpenSymbolKey] = useState<string | null>(null)
  const [graphFocusKey, setGraphFocusKey] = useState<string | null>(null)
  const [cycleChoice, setCycleChoice] = useState<CycleChoice | null>(null)
  const [findingType, setFindingType] = useState("all")

  useEffect(() => {
    if (typeof document !== "undefined" && project?.name) {
      document.title = `${project.name} — CodeMap`
    }
  }, [project?.name])

  useEffect(() => {
    let isMounted = true

    const loadData = async () => {
      try {
        setIsLoading(true)
        setErrorMessage(null)
        setRunsError(false)

        let targetId = projectId ? parseInt(projectId, 10) : NaN
        let proj: ProjectItem | null = null

        if (isNaN(targetId)) {
          const allProjects = await fetchProjects()
          if (allProjects.length > 0) {
            proj = allProjects[0]
            targetId = proj.project_id
          } else {
            throw new Error("No analyzed projects found in workspace.")
          }
        } else {
          proj = await fetchProject(targetId)
        }

        if (!isMounted) return
        setProject(proj)
        setRefreshBranch(proj.default_branch ?? proj.latest_run?.branch ?? "")

        // The run history loads next to the run itself, not before it.
        void fetchProjectRuns(targetId)
          .then((runList) => {
            if (isMounted) setRuns(runList)
          })
          .catch(() => {
            if (!isMounted) return
            setRuns([])
            setRunsError(true)
          })

        const runId = proj.latest_run?.run_id
        if (!runId) {
          throw new Error("This project has no completed analysis runs yet.")
        }

        const runData = await fetchAnalysisRun(runId)
        if (!isMounted) return
        setRun(runData)
      } catch (err: unknown) {
        if (!isMounted) return
        setErrorMessage(
          err instanceof Error ? err.message : "Failed to load analysis details"
        )
      } finally {
        if (isMounted) setIsLoading(false)
      }
    }

    void loadData()
    return () => {
      isMounted = false
    }
  }, [projectId])

  const handleSelectRun = async (runId: number) => {
    if (isLoadingRun || run?.run_id === runId) return
    setIsLoadingRun(true)
    setErrorMessage(null)
    try {
      const selected = await fetchAnalysisRun(runId)
      setRun(selected)
      setGraphFocusKey(null)
      setOpenSymbolKey(null)
      setCycleChoice(null)
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to load selected run"
      )
    } finally {
      setIsLoadingRun(false)
    }
  }

  const handleRefresh = async () => {
    if (!project || !project.repo_url || isRefreshing) return
    setIsRefreshing(true)
    setErrorMessage(null)
    try {
      const updated = await refreshProject(project.project_id, {
        branch: refreshBranch.trim() || undefined,
      })
      setProject(updated)
      try {
        const updatedRuns = await fetchProjectRuns(project.project_id)
        setRuns(updatedRuns)
        setRunsError(false)
      } catch {
        setRunsError(true)
      }
      const nextRunId = updated.latest_run?.run_id
      if (nextRunId) {
        const nextRun = await fetchAnalysisRun(nextRunId)
        setRun(nextRun)
        setGraphFocusKey(null)
        setOpenSymbolKey(null)
        setCycleChoice(null)
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to refresh repository"
      )
    } finally {
      setIsRefreshing(false)
    }
  }

  const runIndex = useMemo(() => (run ? buildRunIndex(run) : null), [run])

  const openSymbol = (key: string) => {
    setOpenSymbolKey(key)
    setActiveTab("docs")
  }

  const showInGraph = (key: string) => {
    setGraphFocusKey(key)
    setSearchQuery("")
    setActiveTab("graph")
  }

  const openFindings = (type: string) => {
    setFindingType(type)
    setSearchQuery("")
    setActiveTab("findings")
  }

  const openDocs = () => {
    setOpenSymbolKey(null)
    setSearchQuery("")
    setActiveTab("docs")
  }

  const openGraph = () => {
    setGraphFocusKey(null)
    setCycleChoice(null)
    setGraphMode("import")
    setActiveTab("graph")
  }

  const showCycle = (finding: RunFinding) => {
    const cycle = run && cyclesOf(run).find((c) => c.id === finding.finding_id)
    if (!cycle) return
    setGraphFocusKey(null)
    setSearchQuery("")
    setGraphMode(cycle.graph)
    setCycleChoice(cycle.id)
    setActiveTab("graph")
  }

  const totalLoc = useMemo(() => {
    if (!run) return 0
    let lines = 0
    for (const sym of run.symbols) {
      if (sym.kind === "module" && sym.metrics?.lines) {
        lines += sym.metrics.lines
      }
    }
    return lines
  }, [run])

  const classCount = useMemo(
    () => run?.symbols.filter((s) => s.kind === "class").length ?? 0,
    [run]
  )

  const functionCount = useMemo(
    () =>
      run?.symbols.filter((s) => s.kind === "function" || s.kind === "method")
        .length ?? 0,
    [run]
  )

  const highSeverityCount = useMemo(
    () => run?.findings.filter((f) => f.severity === "high").length ?? 0,
    [run]
  )

  const cycleCount = useMemo(() => (run ? cyclesOf(run).length : 0), [run])

  const confirmDeleteProject = async () => {
    if (!project || isDeleting) return
    try {
      setIsDeleting(true)
      setDeleteError(null)
      await deleteProject(project.project_id)
      setShowDeleteModal(false)
      onNavigateDashboard()
    } catch (err: unknown) {
      setDeleteError(
        err instanceof Error ? err.message : "Failed to delete project"
      )
      setIsDeleting(false)
    }
  }

  const handleExportJson = () => {
    if (!run || !project) return
    downloadFile(
      `codemap-${sanitizeFilename(project.name)}-run-${run.run_id}.json`,
      JSON.stringify({ project, run }, null, 2),
      "application/json"
    )
  }

  const handleDownloadGuide = () => {
    if (!run?.summary || !project) return
    downloadFile(
      `codemap-${sanitizeFilename(project.name)}-guide.md`,
      buildGuide(project, run),
      "text/markdown"
    )
  }

  return (
    <PageShell
      isAuthenticated={!isLocal}
      activePage="analysis"
      mainClassName="mx-auto flex w-full max-w-6xl flex-grow flex-col px-5 py-6 md:px-8 md:py-10"
      onNavigateLanding={onNavigateLanding}
      onNavigateDashboard={onNavigateDashboard}
      onNavigateDocs={onNavigateDocs}
      onNavigateIntegrations={
        onNavigateIntegrations
          ? () => onNavigateIntegrations(project?.project_id)
          : undefined
      }
      onSignOut={onSignOut}
    >
      {/* Navigation & Safe Actions */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onNavigateDashboard}
          className="group flex cursor-pointer items-center gap-2 font-mono text-xs text-muted-foreground transition-colors hover:text-ink"
        >
          <ArrowLeft className="size-3.5 transition-transform duration-150 group-hover:-translate-x-0.5" />
          <span>Back to workspace</span>
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isLocal && onNavigateIntegrations && project && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onNavigateIntegrations(project.project_id)}
            >
              <KeyRound className="size-3.5" />
              <span>GitHub Actions</span>
            </Button>
          )}

          {run?.summary && (
            <Button
              variant="outline"
              size="sm"
              title="A readable summary of this project to keep or share"
              onClick={handleDownloadGuide}
            >
              <Download className="size-3.5" />
              <span>Download guide (.md)</span>
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            title="All results as data, for other tools"
            onClick={handleExportJson}
            disabled={!run}
          >
            <Download className="size-3.5" />
            <span>Export JSON</span>
          </Button>
        </div>
      </div>

      {errorMessage && (
        <ErrorBanner
          title={run ? undefined : "Failed to load analysis"}
          message={errorMessage}
          onDismiss={run ? () => setErrorMessage(null) : undefined}
          className="mb-6"
        />
      )}

      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-32 text-center">
          <div className="mb-4 size-7 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          <span className="font-mono text-xs text-muted-foreground">
            Loading project analysis…
          </span>
        </div>
      ) : run && runIndex && project ? (
        <>
          <header className="border-b border-hairline pb-8">
            <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
              <div className="space-y-1.5">
                <p className="text-xs text-muted-foreground">
                  Analyzed {formatRelativeTime(run.scanned_at)}
                </p>
                <h1 className="font-sans text-3xl font-medium tracking-[-0.03em] text-ink md:text-[38px]">
                  {project.name}
                </h1>
                {project.description && (
                  <p className="text-sm text-muted-foreground">
                    {project.description}
                  </p>
                )}
                {project.repo_url &&
                  project.repo_url.startsWith("https://") && (
                    <a
                      href={project.repo_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block border-b border-hairline-strong font-mono text-xs text-muted-foreground transition-colors hover:border-accent hover:text-accent"
                    >
                      {formatRepoDisplay(project.repo_url)} ↗
                    </a>
                  )}
              </div>

              {/* Run History & Branch Refresh Controls */}
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-muted-foreground">
                {runs.length > 1 ? (
                  <select
                    aria-label="Select analysis run"
                    value={String(run.run_id)}
                    disabled={isLoadingRun}
                    onChange={(e) =>
                      void handleSelectRun(parseInt(e.target.value, 10))
                    }
                    className="border border-hairline bg-surface-white px-2.5 py-1.5 font-mono text-xs text-ink"
                  >
                    {runs.map((r) => {
                      const br = r.branch || "HEAD"
                      const sha = r.commit_hash
                        ? r.commit_hash.slice(0, 7)
                        : "—"
                      const trig = formatTriggerLabel(r.trigger_source)
                      const statusNote =
                        r.status === "done" ? "" : ` [${r.status}]`
                      return (
                        <option
                          key={r.run_id}
                          value={String(r.run_id)}
                          disabled={r.status !== "done"}
                        >
                          #{r.run_id} · {br} · {sha} · {trig} ·{" "}
                          {formatRelativeTime(r.scanned_at)}
                          {statusNote}
                        </option>
                      )
                    })}
                  </select>
                ) : (
                  <>
                    {(run.branch || project.default_branch) && (
                      <span className="inline-flex items-center gap-1 border border-hairline bg-surface-container-low px-2 py-1 text-ink">
                        <GitBranch className="size-3" strokeWidth={1.6} />
                        {run.branch || project.default_branch}
                      </span>
                    )}
                    <span className="border border-hairline bg-surface-container-low px-2 py-1">
                      {formatTriggerLabel(run.trigger_source)}
                      {run.event_name ? ` (${run.event_name})` : ""}
                    </span>
                    {run.commit_hash && (
                      <span className="border border-hairline bg-surface-container-low px-2 py-1">
                        {run.commit_hash.slice(0, 7)}
                      </span>
                    )}
                  </>
                )}

                {project.repo_url && (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      list="codemap-branch-options"
                      value={refreshBranch}
                      onChange={(e) => setRefreshBranch(e.target.value)}
                      placeholder="branch"
                      aria-label="Branch to analyze"
                      className="min-h-8 w-28 border border-hairline bg-surface-white px-2 py-1 font-mono text-xs text-ink placeholder:text-muted-foreground"
                    />
                    <datalist id="codemap-branch-options">
                      {(project.branches ?? []).map((b) => (
                        <option key={b} value={b} />
                      ))}
                    </datalist>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void handleRefresh()}
                      disabled={isRefreshing}
                    >
                      <RefreshCw
                        className={`size-3.5 ${isRefreshing ? "animate-spin" : ""}`}
                      />
                      <span>{isRefreshing ? "Refreshing…" : "Refresh"}</span>
                    </Button>
                  </div>
                )}
              </div>
            </div>

            {(project.last_failed_run || runsError) && (
              <div className="mt-4 flex flex-wrap items-center gap-3 text-xs">
                {project.last_failed_run && (
                  <span className="border border-destructive/30 bg-danger-soft px-2.5 py-1 font-mono text-destructive">
                    Latest refresh failed (run #{project.last_failed_run.run_id}
                    {project.last_failed_run.branch
                      ? ` on ${project.last_failed_run.branch}`
                      : ""}
                    , {formatRelativeTime(project.last_failed_run.scanned_at)}).
                    Showing latest completed run.
                  </span>
                )}
                {runsError && (
                  <span className="font-mono text-muted-foreground">
                    Could not load full run history.
                  </span>
                )}
              </div>
            )}

            {/* 5-KPI Metric Bar */}
            <div className="mt-7 grid grid-cols-2 gap-6 border-t border-hairline pt-6 sm:grid-cols-3 lg:grid-cols-5">
              <div>
                <span className="text-sm text-muted-foreground">Files</span>
                <div className="mt-1.5 font-sans text-2xl font-bold text-ink tabular-nums">
                  {run.files.length}
                </div>
                <div className="text-xs text-muted-foreground">
                  {totalLoc.toLocaleString()} lines
                </div>
              </div>

              <div>
                <span className="text-sm text-muted-foreground">Symbols</span>
                <div className="mt-1.5 font-sans text-2xl font-bold text-ink tabular-nums">
                  {run.symbols.length}
                </div>
                <div className="text-xs text-muted-foreground">
                  {pluralize(functionCount, "function")},{" "}
                  {pluralize(classCount, "class", "classes")}
                </div>
              </div>

              <div>
                <span className="text-sm text-muted-foreground">
                  Connections
                </span>
                <div className="mt-1.5 font-sans text-2xl font-bold text-ink tabular-nums">
                  {run.edges.length}
                </div>
                {run.summary && (
                  <div className="text-xs text-muted-foreground">
                    {run.summary.resolution.percent}% of calls followed
                  </div>
                )}
              </div>

              <div>
                <span className="text-sm text-muted-foreground">Cycles</span>
                <div
                  className={`mt-1.5 font-sans text-2xl font-bold tabular-nums ${
                    cycleCount > 0 ? "text-accent" : "text-ink"
                  }`}
                >
                  {cycleCount}
                </div>
                <div className="text-xs text-muted-foreground">
                  code that depends on itself
                </div>
                {cycleCount > 0 && (
                  <button
                    type="button"
                    onClick={() => openFindings(CYCLES_FILTER)}
                    className="mt-1 cursor-pointer text-xs font-medium text-accent hover:underline"
                  >
                    Show cycles
                  </button>
                )}
              </div>

              <div className="col-span-2 sm:col-span-1">
                <span className="text-sm text-muted-foreground">Findings</span>
                <div className="mt-1.5 font-sans text-2xl font-bold text-ink tabular-nums">
                  {run.findings.length}
                </div>
                <div className="text-xs text-muted-foreground">
                  {highSeverityCount} high severity
                </div>
              </div>
            </div>
          </header>

          {/* Navigation Tabs & Search */}
          <div className="mt-6 flex flex-col justify-between gap-4 border-b border-hairline pb-2 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-5 font-sans text-sm font-medium">
              {(
                [
                  ["overview", "Overview"],
                  ["docs", "Code docs"],
                  ["graph", "Graph"],
                  ["heatmap", "Heatmap"],
                  ["findings", `Findings (${run.findings.length})`],
                  ["symbols", `Symbols (${run.symbols.length})`],
                  ["changes", "Changes"],
                ] as const
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab)
                    if (tab === "graph") {
                      setGraphFocusKey(null)
                      setCycleChoice(null)
                    }
                    if (tab === "findings") setFindingType("all")
                    if (tab === "docs") setOpenSymbolKey(null)
                  }}
                  className={`-mb-[9px] cursor-pointer pb-2.5 transition-colors ${
                    activeTab === tab
                      ? "border-b-2 border-accent text-ink"
                      : "text-muted-foreground hover:text-ink"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {SEARCH_LABELS[activeTab] && (
              <div className="relative flex min-w-[260px] items-center">
                <Search className="pointer-events-none absolute left-3 z-10 size-4 text-muted-foreground" />
                <input
                  type="search"
                  aria-label={SEARCH_LABELS[activeTab]}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`${SEARCH_LABELS[activeTab]}…`}
                  className="w-full py-1.5 pr-3 pl-9 font-sans text-sm text-ink placeholder:text-muted-foreground"
                />
              </div>
            )}
          </div>

          {activeTab === "overview" && (
            <OverviewTab
              run={run}
              index={runIndex}
              onOpenSymbol={openSymbol}
              onOpenFindings={openFindings}
              onOpenDocs={openDocs}
              onOpenGraph={openGraph}
            />
          )}

          {activeTab === "graph" && (
            <Suspense
              fallback={
                <p className="mt-6 bg-canvas-bg p-12 text-center text-sm text-canvas-muted">
                  Loading graph…
                </p>
              }
            >
              <GraphChamber
                run={run}
                index={runIndex}
                graphMode={graphMode}
                onGraphModeChange={(mode) => {
                  setGraphMode(mode)
                  setCycleChoice(null)
                }}
                focusKey={graphFocusKey}
                onFocusChange={setGraphFocusKey}
                cycleChoice={cycleChoice}
                onCycleChange={(graph, choice) => {
                  if (graph) setGraphMode(graph)
                  setCycleChoice(choice)
                }}
                searchQuery={searchQuery}
                onOpenSymbol={openSymbol}
              />
            </Suspense>
          )}

          {activeTab === "findings" && (
            <FindingsTab
              findings={run.findings}
              type={findingType}
              onTypeChange={setFindingType}
              searchQuery={searchQuery}
              onOpenSymbol={openSymbol}
              onShowCycle={showCycle}
            />
          )}

          {activeTab === "docs" && (
            <DocsTab
              files={run.files}
              index={runIndex}
              searchQuery={searchQuery}
              openKey={openSymbolKey}
              onOpenSymbol={openSymbol}
              onClose={() => setOpenSymbolKey(null)}
              onShowInGraph={showInGraph}
            />
          )}

          {activeTab === "symbols" && (
            <SymbolsTab
              symbols={run.symbols}
              searchQuery={searchQuery}
              onOpenSymbol={openSymbol}
            />
          )}

          {activeTab === "heatmap" && (
            <HeatmapTab
              symbols={run.symbols}
              searchQuery={searchQuery}
              onOpenSymbol={openSymbol}
            />
          )}

          {activeTab === "changes" && (
            <ChangesTab
              run={run}
              runs={runs}
              index={runIndex}
              onOpenSymbol={openSymbol}
            />
          )}

          {/* Separated Danger Action */}
          <div className="mt-12 flex items-center justify-end border-t border-hairline pt-6">
            <Button
              variant="destructive"
              size="sm"
              onClick={() => {
                setDeleteError(null)
                setShowDeleteModal(true)
              }}
              disabled={isDeleting}
            >
              <Trash2 className="size-3.5" />
              <span>{isDeleting ? "Deleting…" : "Delete project"}</span>
            </Button>
          </div>
        </>
      ) : null}

      <ConfirmModal
        isOpen={showDeleteModal && Boolean(project)}
        title="Delete project?"
        description={
          <>
            Delete{" "}
            <span className="font-mono font-medium text-ink">
              {project?.name}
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
            setShowDeleteModal(false)
            setDeleteError(null)
          }
        }}
        onConfirm={() => void confirmDeleteProject()}
      />
    </PageShell>
  )
}
