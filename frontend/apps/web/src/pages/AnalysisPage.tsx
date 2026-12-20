import { useState, useEffect, useMemo } from "react"
import {
  ArrowLeft,
  Download,
  AlertCircle,
  Search,
  FileCode,
  Info,
  Trash2,
} from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import { Navbar } from "@/sections/Navbar/Navbar"
import { Footer } from "@/sections/Footer/Footer"
import { DeleteProjectModal } from "@/components/DeleteProjectModal"
import {
  fetchProjects,
  fetchProject,
  fetchAnalysisRun,
  deleteProject,
  type ProjectItem,
  type AnalysisRunDetails,
  type RunSymbol,
  formatRelativeTime,
} from "@/api/projects"

interface AnalysisPageProps {
  projectId?: string | null
  onNavigateDashboard: () => void
  onNavigateLanding?: () => void
  onNavigateDocs?: () => void
  onSignOut?: () => void
}

type TabType = "graph" | "findings" | "modules" | "symbols"

export function AnalysisPage({
  projectId,
  onNavigateDashboard,
  onNavigateLanding,
  onNavigateDocs,
  onSignOut,
}: AnalysisPageProps) {
  const [project, setProject] = useState<ProjectItem | null>(null)
  const [run, setRun] = useState<AnalysisRunDetails | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const [isDeleting, setIsDeleting] = useState(false)
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<TabType>("graph")
  const [graphMode, setGraphMode] = useState<"import" | "call">("import")
  const [searchQuery, setSearchQuery] = useState("")
  const [severityFilter, setSeverityFilter] = useState<string>("all")
  const [symbolKindFilter, setSymbolKindFilter] = useState<string>("all")
  const [selectedNodeKey, setSelectedNodeKey] = useState<string | null>(null)

  // Load project & run details
  useEffect(() => {
    let isMounted = true

    const loadData = async () => {
      try {
        setIsLoading(true)
        setErrorMessage(null)

        let targetId = projectId ? parseInt(projectId, 10) : NaN
        let proj: ProjectItem | null = null

        if (isNaN(targetId)) {
          // If no specific project ID was passed, grab the latest project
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

        const runId = proj.latest_run?.run_id
        if (!runId) {
          throw new Error("This project has no completed analysis runs yet.")
        }

        const runData = await fetchAnalysisRun(runId)
        if (!isMounted) return
        setRun(runData)
      } catch (err: unknown) {
        if (!isMounted) return
        const msg =
          err instanceof Error ? err.message : "Failed to load analysis details"
        setErrorMessage(msg)
      } finally {
        if (isMounted) setIsLoading(false)
      }
    }

    void loadData()
    return () => {
      isMounted = false
    }
  }, [projectId])

  // Computed metrics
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

  const classCount = useMemo(() => {
    return run?.symbols.filter((s) => s.kind === "class").length ?? 0
  }, [run])

  const functionCount = useMemo(() => {
    return (
      run?.symbols.filter((s) => s.kind === "function" || s.kind === "method")
        .length ?? 0
    )
  }, [run])

  const cycleCount = useMemo(() => {
    return run?.findings.filter((f) => f.type.includes("cycle")).length ?? 0
  }, [run])

  // Filtered Findings
  const filteredFindings = useMemo(() => {
    if (!run) return []
    return run.findings.filter((f) => {
      if (severityFilter !== "all" && f.severity !== severityFilter)
        return false
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim()
        const matchDesc = f.description.toLowerCase().includes(q)
        const matchType = f.type.toLowerCase().includes(q)
        const matchSym = f.symbols.some((s) => s.toLowerCase().includes(q))
        return matchDesc || matchType || matchSym
      }
      return true
    })
  }, [run, severityFilter, searchQuery])

  // Filtered Symbols
  const filteredSymbols = useMemo(() => {
    if (!run) return []
    return run.symbols.filter((s) => {
      if (symbolKindFilter !== "all" && s.kind !== symbolKindFilter)
        return false
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim()
        return (
          s.name.toLowerCase().includes(q) ||
          s.stable_key.toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [run, symbolKindFilter, searchQuery])

  // Filtered Files
  const filteredFiles = useMemo(() => {
    if (!run) return []
    if (!searchQuery.trim()) return run.files
    const q = searchQuery.toLowerCase().trim()
    return run.files.filter((f) => f.path.toLowerCase().includes(q))
  }, [run, searchQuery])

  // Delete Project handlers
  const handleDeleteProject = () => {
    if (!project) return
    setDeleteError(null)
    setShowDeleteModal(true)
  }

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
        err instanceof Error ? err.message : "Failed to remove project"
      )
      setIsDeleting(false)
    }
  }

  // Export JSON handler
  const handleExportJson = () => {
    if (!run || !project) return
    const blob = new Blob([JSON.stringify({ project, run }, null, 2)], {
      type: "application/json",
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `codemap-analysis-${project.name.toLowerCase().replace(/\s+/g, "-")}.json`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  // Graph Layout generation
  const graphNodesAndEdges = useMemo(() => {
    if (!run) return { nodes: [], edges: [] }

    if (graphMode === "import") {
      const moduleSymbols = run.symbols.filter((s) => s.kind === "module")
      const relevantKeys = new Set(moduleSymbols.map((m) => m.stable_key))

      const rawEdges = run.edges.filter(
        (e) =>
          e.kind === "imports" &&
          e.target &&
          relevantKeys.has(e.target) &&
          relevantKeys.has(e.source)
      )

      // Layout in a circle
      const radius = 240
      const cx = 380
      const cy = 250
      const n = moduleSymbols.length
      const nodes = moduleSymbols.map((mod, idx) => {
        const angle = n > 0 ? (2 * Math.PI * idx) / n : 0
        const x = cx + radius * Math.cos(angle)
        const y = cy + radius * Math.sin(angle)
        return {
          id: mod.stable_key,
          label: mod.name,
          fullKey: mod.stable_key,
          x,
          y,
          kind: "module",
          data: mod,
        }
      })

      const nodeMap = new Map(nodes.map((n) => [n.id, n]))
      const edges = rawEdges
        .map((e) => {
          const s = nodeMap.get(e.source)
          const t = e.target ? nodeMap.get(e.target) : null
          if (!s || !t) return null
          return { source: s, target: t, kind: e.kind }
        })
        .filter(Boolean)

      return { nodes, edges }
    } else {
      // Call graph
      const funcSymbols = run.symbols
        .filter((s) => s.kind === "function" || s.kind === "method")
        .slice(0, 30)
      const relevantKeys = new Set(funcSymbols.map((f) => f.stable_key))

      const rawEdges = run.edges.filter(
        (e) =>
          e.kind === "calls" &&
          e.target &&
          relevantKeys.has(e.target) &&
          relevantKeys.has(e.source)
      )

      const radius = 240
      const cx = 380
      const cy = 250
      const n = funcSymbols.length
      const nodes = funcSymbols.map((fn, idx) => {
        const angle = n > 0 ? (2 * Math.PI * idx) / n : 0
        const x = cx + radius * Math.cos(angle)
        const y = cy + radius * Math.sin(angle)
        return {
          id: fn.stable_key,
          label: fn.name,
          fullKey: fn.stable_key,
          x,
          y,
          kind: fn.kind,
          data: fn,
        }
      })

      const nodeMap = new Map(nodes.map((n) => [n.id, n]))
      const edges = rawEdges
        .map((e) => {
          const s = nodeMap.get(e.source)
          const t = e.target ? nodeMap.get(e.target) : null
          if (!s || !t) return null
          return { source: s, target: t, kind: e.kind }
        })
        .filter(Boolean)

      return { nodes, edges }
    }
  }, [run, graphMode])

  // Selected node details
  const selectedNodeSymbol = useMemo<RunSymbol | null>(() => {
    if (!run || !selectedNodeKey) return null
    return run.symbols.find((s) => s.stable_key === selectedNodeKey) || null
  }, [run, selectedNodeKey])

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-paper font-sans text-ink antialiased">
      <Navbar
        isAuthenticated={true}
        onNavigateLanding={onNavigateLanding}
        onNavigateDashboard={onNavigateDashboard}
        onNavigateDocs={onNavigateDocs}
        onSignOut={onSignOut || onNavigateLanding}
      />

      <main className="mx-auto flex w-full max-w-6xl flex-grow flex-col px-5 py-6 md:px-8 md:py-10">
        {/* Navigation & Breadcrumbs */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={onNavigateDashboard}
            className="group flex cursor-pointer items-center gap-2 font-mono text-xs text-muted-foreground transition-colors hover:text-ink"
          >
            <ArrowLeft className="size-3.5 transition-transform duration-150 group-hover:-translate-x-0.5" />
            <span>Back to workspace</span>
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="outline"
              size="sm"
              onClick={handleDeleteProject}
              disabled={!project || isDeleting}
              className="border-destructive/30 text-destructive hover:border-destructive hover:bg-danger-soft"
            >
              <Trash2 className="size-3.5" />
              <span>{isDeleting ? "Removing…" : "Remove project"}</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={handleExportJson}
              disabled={!run}
            >
              <Download className="size-3.5" />
              <span>Export JSON</span>
            </Button>
          </div>
        </div>

        {/* Error Notification */}
        {errorMessage && (
          <div className="mb-8 flex items-start gap-3 rounded-[2px] border border-destructive/30 bg-danger-soft p-4 text-destructive">
            <AlertCircle className="size-5 shrink-0" strokeWidth={1.6} />
            <div>
              <h4 className="font-sans text-sm font-semibold">
                Failed to load analysis
              </h4>
              <p className="mt-1 font-mono text-xs">{errorMessage}</p>
            </div>
          </div>
        )}

        {/* Loading Spinner */}
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-32 text-center">
            <div className="mb-4 size-7 animate-spin rounded-full border-2 border-accent border-t-transparent" />
            <span className="font-mono text-xs text-muted-foreground">
              Loading project analysis…
            </span>
          </div>
        ) : run && project ? (
          <>
            {/* Header Strip */}
            <header className="border-b border-hairline pb-8">
              <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
                    <span>Analysis</span>
                    <span>·</span>
                    <span>Python</span>
                    <span>·</span>
                    <span>{formatRelativeTime(run.scanned_at)}</span>
                  </div>
                  <h1 className="font-serif text-3xl font-medium tracking-[-0.02em] text-ink md:text-[38px]">
                    {project.name}
                  </h1>
                  <p className="text-sm text-muted-foreground">
                    {project.description ||
                      "Files, symbols, findings, and dependencies."}
                  </p>
                  {project.repo_url &&
                    project.repo_url.startsWith("https://") && (
                      <a
                        href={project.repo_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-block border-b border-hairline-strong font-mono text-xs text-muted-foreground transition-colors hover:border-accent hover:text-accent"
                      >
                        {project.repo_url.replace(/^https?:\/\//i, "")} ↗
                      </a>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-muted-foreground">
                  <span className="rounded-[2px] border border-hairline bg-surface-container-low px-2 py-1">
                    commit: {run.commit_hash ? run.commit_hash.slice(0, 7) : "local"}
                  </span>
                </div>
              </div>

              {/* 5-KPI Metric Bar */}
              <div className="mt-7 grid grid-cols-2 gap-6 border-t border-hairline pt-6 sm:grid-cols-3 lg:grid-cols-5">
                <div>
                  <span className="font-mono text-[11px] tracking-[0.08em] text-muted-foreground uppercase">
                    Files & LOC
                  </span>
                  <div className="mt-1.5 font-sans text-2xl font-bold text-ink tabular-nums">
                    {run.files.length}{" "}
                    <span className="font-mono text-xs font-normal text-muted-foreground">
                      / {totalLoc.toLocaleString()}
                    </span>
                  </div>
                </div>

                <div>
                  <span className="font-mono text-[11px] tracking-[0.08em] text-muted-foreground uppercase">
                    Symbols
                  </span>
                  <div className="mt-1.5 font-sans text-2xl font-bold text-ink tabular-nums">
                    {run.symbols.length}
                  </div>
                  <div className="font-mono text-[11px] text-muted-foreground">
                    {functionCount} fn · {classCount} cls
                  </div>
                </div>

                <div>
                  <span className="font-mono text-[11px] tracking-[0.08em] text-muted-foreground uppercase">
                    Edges
                  </span>
                  <div className="mt-1.5 font-sans text-2xl font-bold text-ink tabular-nums">
                    {run.edges.length}
                  </div>
                </div>

                <div>
                  <span className="font-mono text-[11px] tracking-[0.08em] text-muted-foreground uppercase">
                    Cycles
                  </span>
                  <div
                    className={`mt-1.5 font-sans text-2xl font-bold tabular-nums ${
                      cycleCount > 0 ? "text-accent" : "text-ink"
                    }`}
                  >
                    {cycleCount}
                  </div>
                </div>

                <div className="col-span-2 sm:col-span-1">
                  <span className="font-mono text-[11px] tracking-[0.08em] text-muted-foreground uppercase">
                    Findings
                  </span>
                  <div className="mt-1.5 font-sans text-2xl font-bold text-ink tabular-nums">
                    {run.findings.length}
                  </div>
                </div>
              </div>
            </header>

            {/* Navigation Tabs & Search Controls */}
            <div className="mt-6 flex flex-col justify-between gap-4 border-b border-hairline pb-2 sm:flex-row sm:items-center">
              <div className="flex flex-wrap items-center gap-5 font-sans text-sm font-medium">
                <button
                  onClick={() => {
                    setActiveTab("graph")
                    setSelectedNodeKey(null)
                  }}
                  className={`-mb-[9px] cursor-pointer pb-2.5 transition-colors ${
                    activeTab === "graph"
                      ? "border-b-2 border-accent text-ink"
                      : "text-muted-foreground hover:text-ink"
                  }`}
                >
                  Overview & Graph
                </button>
                <button
                  onClick={() => setActiveTab("findings")}
                  className={`-mb-[9px] cursor-pointer pb-2.5 transition-colors ${
                    activeTab === "findings"
                      ? "border-b-2 border-accent text-ink"
                      : "text-muted-foreground hover:text-ink"
                  }`}
                >
                  Findings ({run.findings.length})
                </button>
                <button
                  onClick={() => setActiveTab("modules")}
                  className={`-mb-[9px] cursor-pointer pb-2.5 transition-colors ${
                    activeTab === "modules"
                      ? "border-b-2 border-accent text-ink"
                      : "text-muted-foreground hover:text-ink"
                  }`}
                >
                  Modules ({run.files.length})
                </button>
                <button
                  onClick={() => setActiveTab("symbols")}
                  className={`-mb-[9px] cursor-pointer pb-2.5 transition-colors ${
                    activeTab === "symbols"
                      ? "border-b-2 border-accent text-ink"
                      : "text-muted-foreground hover:text-ink"
                  }`}
                >
                  Symbols ({run.symbols.length})
                </button>
              </div>

              {/* Search Bar */}
              <div className="relative flex min-w-[240px] items-center">
                <Search className="pointer-events-none absolute left-3 z-10 size-4 text-muted-foreground" />
                <input
                  type="search"
                  aria-label="Filter analysis results"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter symbols, files, issues…"
                  className="w-full py-1.5 pr-3 pl-9 font-sans text-xs text-ink placeholder:text-muted-foreground"
                />
              </div>
            </div>

            {/* Tab 1: Overview & Inverted Technical Graph Chamber */}
            {activeTab === "graph" && (
              <div className="mt-6 flex flex-col overflow-hidden bg-canvas-bg text-canvas-ink">
                {/* Chamber Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-canvas-hairline bg-canvas-panel px-4 py-2.5 font-mono text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-canvas-muted">view:</span>
                    <button
                      onClick={() => {
                        setGraphMode("import")
                        setSelectedNodeKey(null)
                      }}
                      className={`cursor-pointer rounded-[2px] border px-2.5 py-1 transition-colors ${
                        graphMode === "import"
                          ? "border-canvas-accent/60 bg-canvas-accent/15 text-canvas-ink"
                          : "border-transparent text-canvas-muted hover:text-canvas-ink"
                      }`}
                    >
                      Import graph
                    </button>
                    <button
                      onClick={() => {
                        setGraphMode("call")
                        setSelectedNodeKey(null)
                      }}
                      className={`cursor-pointer rounded-[2px] border px-2.5 py-1 transition-colors ${
                        graphMode === "call"
                          ? "border-canvas-accent/60 bg-canvas-accent/15 text-canvas-ink"
                          : "border-transparent text-canvas-muted hover:text-canvas-ink"
                      }`}
                    >
                      Call graph
                    </button>
                  </div>

                  <div className="flex items-center gap-4 text-canvas-muted tabular-nums">
                    <span>
                      {graphNodesAndEdges.nodes.length} nodes ·{" "}
                      {graphNodesAndEdges.edges.length} edges
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-canvas-gold">
                      <span className="size-1.5 bg-canvas-gold" />
                      static AST
                    </span>
                  </div>
                </div>

                {/* Graph View & Inspector Split */}
                <div className="grid min-h-[520px] grid-cols-1 lg:grid-cols-12">
                  {/* Interactive SVG Canvas */}
                  <div className="bg-canvas-grid relative flex items-center justify-center overflow-hidden bg-canvas-bg p-4 lg:col-span-8">
                    {graphNodesAndEdges.nodes.length === 0 ? (
                      <div className="z-10 font-mono text-xs text-canvas-muted">
                        No graph nodes available for this view.
                      </div>
                    ) : (
                      <svg
                        viewBox="0 0 760 500"
                        className="h-full max-h-[500px] w-full"
                      >
                        <defs>
                          <marker
                            id="arrow"
                            viewBox="0 0 10 10"
                            refX="18"
                            refY="5"
                            markerWidth="6"
                            markerHeight="6"
                            orient="auto-start-reverse"
                          >
                            <path
                              d="M 0 0 L 10 5 L 0 10 z"
                              fill="var(--canvas-accent)"
                              opacity="0.75"
                            />
                          </marker>
                        </defs>

                        {/* Edges */}
                        {graphNodesAndEdges.edges.map((e, idx) => {
                          if (!e) return null
                          const isConnected =
                            selectedNodeKey &&
                            (e.source.id === selectedNodeKey ||
                              e.target.id === selectedNodeKey)
                          return (
                            <line
                              key={idx}
                              x1={e.source.x}
                              y1={e.source.y}
                              x2={e.target.x}
                              y2={e.target.y}
                              stroke={
                                isConnected
                                  ? "var(--canvas-accent)"
                                  : "var(--canvas-hairline)"
                              }
                              strokeWidth={isConnected ? 2 : 1.25}
                              strokeDasharray={
                                e.kind === "inherits" ? "4 3" : undefined
                              }
                              markerEnd="url(#arrow)"
                              opacity={
                                selectedNodeKey ? (isConnected ? 1 : 0.25) : 0.85
                              }
                            />
                          )
                        })}

                        {/* Nodes */}
                        {graphNodesAndEdges.nodes.map((node) => {
                          const isSelected = selectedNodeKey === node.id
                          return (
                            <g
                              key={node.id}
                              role="button"
                              tabIndex={0}
                              aria-label={`Inspect ${node.label}`}
                              aria-pressed={isSelected}
                              onKeyDown={(event) => {
                                if (
                                  event.key === "Enter" ||
                                  event.key === " "
                                ) {
                                  event.preventDefault()
                                  setSelectedNodeKey(node.id)
                                }
                              }}
                              transform={`translate(${node.x}, ${node.y})`}
                              onClick={() => setSelectedNodeKey(node.id)}
                              className="cursor-pointer outline-none"
                            >
                              <circle
                                r={isSelected ? 9 : 6}
                                fill={
                                  isSelected
                                    ? "var(--canvas-accent)"
                                    : "var(--canvas-gold)"
                                }
                                stroke={
                                  isSelected
                                    ? "var(--canvas-ink)"
                                    : "var(--canvas-bg)"
                                }
                                strokeWidth={2}
                              />
                              <text
                                x={12}
                                y={4}
                                fill={
                                  isSelected
                                    ? "var(--canvas-ink)"
                                    : "var(--canvas-muted)"
                                }
                                fontSize="12"
                                fontFamily="var(--font-mono)"
                                fontWeight={isSelected ? "500" : "400"}
                              >
                                {node.label}
                              </text>
                            </g>
                          )
                        })}
                      </svg>
                    )}
                  </div>

                  {/* Inspector Sidebar */}
                  <div className="flex flex-col border-t border-canvas-hairline bg-canvas-panel p-5 font-sans text-xs text-canvas-ink lg:col-span-4 lg:border-t-0 lg:border-l">
                    <div className="mb-4 flex items-center justify-between border-b border-canvas-hairline pb-2.5">
                      <span className="font-mono text-xs text-canvas-muted">
                        node inspector
                      </span>
                      {selectedNodeKey && (
                        <button
                          onClick={() => setSelectedNodeKey(null)}
                          className="cursor-pointer font-mono text-xs text-canvas-muted hover:text-canvas-ink"
                        >
                          Clear
                        </button>
                      )}
                    </div>

                    {selectedNodeSymbol ? (
                      <div className="space-y-4">
                        <div>
                          <span className="font-mono text-xs text-canvas-muted">
                            identifier
                          </span>
                          <h4 className="mt-0.5 font-mono text-sm font-medium break-all text-canvas-ink">
                            {selectedNodeSymbol.name}
                          </h4>
                          <p className="mt-0.5 font-mono text-xs break-all text-canvas-muted">
                            {selectedNodeSymbol.stable_key}
                          </p>
                        </div>

                        <div>
                          <span className="font-mono text-xs text-canvas-muted">
                            kind & file
                          </span>
                          <div className="mt-1.5 flex flex-wrap items-center gap-2">
                            <span className="rounded-[2px] border border-canvas-gold/40 bg-canvas-gold/10 px-1.5 py-0.5 font-mono text-xs text-canvas-gold">
                              {selectedNodeSymbol.kind}
                            </span>
                            <span className="font-mono text-xs break-all text-canvas-muted">
                              {selectedNodeSymbol.file || "—"}
                            </span>
                          </div>
                        </div>

                        {selectedNodeSymbol.metrics &&
                          Object.keys(selectedNodeSymbol.metrics).length >
                            0 && (
                            <div>
                              <span className="font-mono text-xs text-canvas-muted">
                                metrics
                              </span>
                              <div className="mt-1.5 grid grid-cols-2 gap-2 text-xs">
                                {Object.entries(selectedNodeSymbol.metrics).map(
                                  ([k, v]) => (
                                    <div
                                      key={k}
                                      className="rounded-[2px] border border-canvas-hairline bg-canvas-bg p-2 font-mono"
                                    >
                                      <span className="text-canvas-muted">
                                        {k}:
                                      </span>{" "}
                                      <span className="font-medium text-canvas-ink tabular-nums">
                                        {v}
                                      </span>
                                    </div>
                                  )
                                )}
                              </div>
                            </div>
                          )}

                        {selectedNodeSymbol.signature &&
                          selectedNodeSymbol.signature.length > 0 && (
                            <div>
                              <span className="font-mono text-xs text-canvas-muted">
                                signature
                              </span>
                              <div className="mt-1.5 space-y-1 font-mono">
                                {selectedNodeSymbol.signature.map(
                                  (item, idx) => (
                                    <div
                                      key={idx}
                                      className="flex items-center justify-between border-b border-canvas-hairline py-1 text-xs"
                                    >
                                      <span className="text-canvas-muted">
                                        {item.role === "return"
                                          ? "returns"
                                          : item.name}
                                        :
                                      </span>
                                      <span className="text-canvas-accent">
                                        {item.type || "Any"}
                                      </span>
                                    </div>
                                  )
                                )}
                              </div>
                            </div>
                          )}

                        <div>
                          <span className="font-mono text-xs text-canvas-muted">
                            connections
                          </span>
                          <div className="mt-1.5 max-h-40 space-y-1 overflow-y-auto font-mono text-xs text-canvas-muted">
                            {run.edges
                              .filter(
                                (e) =>
                                  e.source === selectedNodeSymbol.stable_key ||
                                  e.target === selectedNodeSymbol.stable_key
                              )
                              .map((e, idx) => (
                                <div
                                  key={idx}
                                  className="flex items-center justify-between gap-2 rounded-[2px] border border-canvas-hairline bg-canvas-bg p-1.5"
                                >
                                  <span className="truncate">
                                    {e.source === selectedNodeSymbol.stable_key
                                      ? "→"
                                      : "←"}{" "}
                                    {e.target ||
                                      e.target_reference ||
                                      "unresolved"}
                                  </span>
                                  <span className="shrink-0 text-canvas-accent">
                                    {e.kind}
                                  </span>
                                </div>
                              ))}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-1 flex-col items-center justify-center py-16 text-center text-canvas-muted">
                        <Info className="mb-2.5 size-5" strokeWidth={1.5} />
                        <p className="max-w-[200px] font-serif text-sm leading-relaxed">
                          Select any node in the graph to inspect its metrics
                          and connections.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Tab 2: Findings View */}
            {activeTab === "findings" && (
              <div className="mt-6 space-y-4">
                {/* Findings Filter Bar */}
                <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                  <span className="text-muted-foreground">severity:</span>
                  {["all", "high", "medium", "low"].map((sev) => (
                    <button
                      key={sev}
                      onClick={() => setSeverityFilter(sev)}
                      className={`cursor-pointer rounded-[2px] border px-2.5 py-1 text-xs transition-colors ${
                        severityFilter === sev
                          ? "border-accent/40 bg-accent-soft font-medium text-accent"
                          : "border-hairline bg-surface-white text-ink hover:border-ink hover:bg-row-hover"
                      }`}
                    >
                      {sev}
                    </button>
                  ))}
                </div>

                {filteredFindings.length === 0 ? (
                  <div className="border-t border-hairline p-12 text-center">
                    <p className="font-mono text-xs text-muted-foreground">
                      No quality findings match the current filters.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-hairline border-t border-ink">
                    {filteredFindings.map((finding) => (
                      <div
                        key={finding.finding_id}
                        className="p-4 transition-colors hover:bg-row-hover"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-[2px] border px-1.5 py-0.5 font-mono text-xs font-medium ${
                                finding.severity === "high"
                                  ? "border-destructive/30 bg-danger-soft text-destructive"
                                  : finding.severity === "medium"
                                    ? "border-warning/30 bg-warning-soft text-warning"
                                    : "border-hairline bg-surface-container text-muted-foreground"
                              }`}
                            >
                              {finding.severity}
                            </span>
                            <span className="rounded-[2px] border border-hairline bg-surface-container-low px-1.5 py-0.5 font-mono text-xs text-ink">
                              {finding.type}
                            </span>
                            <span className="font-mono text-xs text-muted-foreground">
                              certainty: {finding.certainty}
                            </span>
                          </div>
                        </div>

                        <p className="mt-2.5 font-sans text-sm font-medium text-ink">
                          {finding.description}
                        </p>

                        {finding.symbols.length > 0 && (
                          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 pt-0.5">
                            <span className="font-mono text-xs text-muted-foreground">
                              impacted:
                            </span>
                            {finding.symbols.map((symKey) => (
                              <span
                                key={symKey}
                                className="max-w-full rounded-[2px] border border-hairline bg-paper px-1.5 py-0.5 font-mono text-xs break-all text-ink"
                              >
                                {symKey}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Tab 3: Modules View */}
            {activeTab === "modules" && (
              <div className="mt-6 overflow-x-auto">
                <div className="grid min-w-[640px] grid-cols-12 gap-4 border-b border-ink px-2 py-2.5 font-mono text-[11px] tracking-[0.08em] text-muted-foreground uppercase">
                  <div className="col-span-6">File Path</div>
                  <div className="col-span-2">Language</div>
                  <div className="col-span-4 text-right">
                    Content Hash (SHA-256)
                  </div>
                </div>

                <div className="divide-y divide-hairline">
                  {filteredFiles.map((file) => (
                    <div
                      key={file.file_id}
                      className="grid min-w-[640px] grid-cols-12 items-center gap-4 px-4 py-3 text-xs hover:bg-row-hover"
                    >
                      <div className="col-span-6 flex min-w-0 items-center gap-2">
                        <FileCode className="size-4 shrink-0 text-muted-foreground" />
                        <span className="min-w-0 font-mono text-xs break-all text-ink">
                          {file.path}
                        </span>
                      </div>
                      <div className="col-span-2 font-mono text-xs text-muted-foreground">
                        {file.language}
                      </div>
                      <div className="col-span-4 truncate text-right font-mono text-xs text-muted-foreground">
                        {file.content_hash || "—"}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Tab 4: Symbols View */}
            {activeTab === "symbols" && (
              <div className="mt-6 space-y-4">
                {/* Kind filters */}
                <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                  <span className="text-muted-foreground">kind:</span>
                  {["all", "function", "class", "method", "module"].map((k) => (
                    <button
                      key={k}
                      onClick={() => setSymbolKindFilter(k)}
                      className={`cursor-pointer rounded-[2px] border px-2.5 py-1 text-xs transition-colors ${
                        symbolKindFilter === k
                          ? "border-accent/40 bg-accent-soft font-medium text-accent"
                          : "border-hairline bg-surface-white text-ink hover:border-ink hover:bg-row-hover"
                      }`}
                    >
                      {k}
                    </button>
                  ))}
                </div>

                <div className="overflow-x-auto">
                  <div className="grid min-w-[640px] grid-cols-12 gap-4 border-b border-ink px-2 py-2.5 font-mono text-[11px] tracking-[0.08em] text-muted-foreground uppercase">
                    <div className="col-span-5">Symbol Name & Key</div>
                    <div className="col-span-2">Kind</div>
                    <div className="col-span-3">Parent Key</div>
                    <div className="col-span-2 text-right">Metrics</div>
                  </div>

                  <div className="divide-y divide-hairline">
                    {filteredSymbols.slice(0, 100).map((sym) => (
                      <div
                        key={sym.stable_key}
                        className="grid min-w-[640px] grid-cols-12 items-center gap-4 px-4 py-3 text-xs hover:bg-row-hover"
                      >
                        <div className="col-span-5 flex min-w-0 flex-col">
                          <span className="font-mono text-xs font-medium break-all text-ink">
                            {sym.name}
                          </span>
                          <span className="font-mono text-xs break-all text-muted-foreground">
                            {sym.stable_key}
                          </span>
                        </div>
                        <div className="col-span-2">
                          <span className="rounded-[2px] border border-hairline bg-surface-container-low px-1.5 py-0.5 font-mono text-xs text-ink">
                            {sym.kind}
                          </span>
                        </div>
                        <div className="col-span-3 truncate font-mono text-xs text-muted-foreground">
                          {sym.parent_key || "—"}
                        </div>
                        <div className="col-span-2 text-right font-mono text-xs text-muted-foreground tabular-nums">
                          {sym.metrics ? (
                            <span>
                              {Object.entries(sym.metrics)
                                .map(([k, v]) => `${k}:${v}`)
                                .join(", ")}
                            </span>
                          ) : (
                            "—"
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </>
        ) : null}
      </main>

      <DeleteProjectModal
        projectName={showDeleteModal ? (project?.name ?? null) : null}
        isDeleting={isDeleting}
        errorMessage={deleteError}
        onCancel={() => {
          if (!isDeleting) {
            setShowDeleteModal(false)
            setDeleteError(null)
          }
        }}
        onConfirm={() => void confirmDeleteProject()}
      />

      <Footer />
    </div>
  )
}
