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
  onSignOut?: () => void
}

type TabType = "graph" | "findings" | "modules" | "symbols"

export function AnalysisPage({
  projectId,
  onNavigateDashboard,
  onNavigateLanding,
  onSignOut,
}: AnalysisPageProps) {
  const [project, setProject] = useState<ProjectItem | null>(null)
  const [run, setRun] = useState<AnalysisRunDetails | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const [isDeleting, setIsDeleting] = useState(false)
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

  // Delete Project handler
  const handleDeleteProject = async () => {
    if (!project) return
    const confirmed = window.confirm(
      `Are you sure you want to remove "${project.name}" from your CodeMap history? This will delete all its analysis data.`
    )
    if (!confirmed) return

    try {
      setIsDeleting(true)
      await deleteProject(project.project_id)
      onNavigateDashboard()
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to remove project"
      alert(msg)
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
        onSignOut={onSignOut || onNavigateLanding}
      />

      <main className="mx-auto flex w-full max-w-6xl flex-grow flex-col px-5 py-6 md:px-8 md:py-10">
        {/* Navigation & Breadcrumbs */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={onNavigateDashboard}
            className="group flex cursor-pointer items-center gap-2 font-sans text-xs font-bold tracking-normal text-ink hover:text-accent"
          >
            <ArrowLeft className="size-3.5 transition-transform" />
            <span>Back to Workspace</span>
          </button>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={handleDeleteProject}
              disabled={!project || isDeleting}
              className="cursor-pointer gap-2 border border-destructive/25 bg-surface-white px-3 py-1.5 font-sans text-xs font-bold text-destructive hover:border-destructive/25 hover:bg-danger-soft"
            >
              <Trash2 className="size-3.5 text-destructive" />
              <span>{isDeleting ? "Removing..." : "Remove Project"}</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={handleExportJson}
              disabled={!run}
              className="cursor-pointer gap-2 border border-hairline bg-surface-white px-3 py-1.5 font-sans text-xs font-bold text-ink hover:bg-row-hover"
            >
              <Download className="size-3.5" />
              <span>Export JSON</span>
            </Button>
          </div>
        </div>

        {/* Error Notification */}
        {errorMessage && (
          <div className="mb-8 flex items-start gap-3 border border-destructive/25 bg-danger-soft p-4 text-destructive">
            <AlertCircle className="size-5 shrink-0 text-destructive" />
            <div>
              <h4 className="font-sans text-sm font-bold">
                Failed to load analysis
              </h4>
              <p className="mt-1 font-sans text-xs">{errorMessage}</p>
            </div>
          </div>
        )}

        {/* Loading Spinner */}
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-32 text-center">
            <div className="mb-4 size-8 animate-spin rounded-full border-2 border-ink border-t-transparent" />
            <span className="font-sans text-xs tracking-normal text-muted-foreground">
              Loading project analysis…
            </span>
          </div>
        ) : run && project ? (
          <>
            {/* Header Strip */}
            <header className="border-b border-hairline pb-8">
              <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 font-sans text-sm font-bold tracking-normal text-muted-foreground">
                    <span className="size-1.5 bg-success" />
                    <span>Project analysis</span>
                    <span>·</span>
                    <span>Python</span>
                    <span>·</span>
                    <span>{formatRelativeTime(run.scanned_at)}</span>
                  </div>
                  <h1 className="font-sans text-3xl font-bold tracking-tight text-ink md:text-4xl">
                    {project.name}
                  </h1>
                  <p className="font-sans text-sm text-muted-foreground">
                    {project.description ||
                      "Explore the files, symbols, and dependencies in your Python project."}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 font-sans text-sm text-muted-foreground">
                  <span>Commit: {run.commit_hash || "HEAD"}</span>
                </div>
              </div>

              {/* 5-KPI Metric Bar */}
              <div className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-hairline bg-hairline sm:grid-cols-3 lg:grid-cols-5">
                {/* Metric 1: Scale */}
                <div className="bg-surface-white p-4">
                  <span className="font-sans text-xs font-bold tracking-normal text-muted-foreground">
                    Files & LOC
                  </span>
                  <div className="mt-2 font-sans text-2xl font-bold text-ink">
                    {run.files.length}{" "}
                    <span className="font-sans text-sm font-normal text-muted-foreground">
                      / {totalLoc.toLocaleString()} lines
                    </span>
                  </div>
                  <div className="mt-1 font-sans text-xs text-muted-foreground">
                    {run.files.length} python modules
                  </div>
                </div>

                {/* Metric 2: Symbols */}
                <div className="bg-surface-white p-4">
                  <span className="font-sans text-xs font-bold tracking-normal text-muted-foreground">
                    Symbols
                  </span>
                  <div className="mt-2 font-sans text-2xl font-bold text-ink">
                    {run.symbols.length}{" "}
                    <span className="font-sans text-sm font-normal text-muted-foreground">
                      total
                    </span>
                  </div>
                  <div className="mt-1 font-sans text-xs text-muted-foreground">
                    {functionCount} funcs · {classCount} classes
                  </div>
                </div>

                {/* Metric 3: Edges */}
                <div className="bg-surface-white p-4">
                  <span className="font-sans text-xs font-bold tracking-normal text-muted-foreground">
                    Dependency Edges
                  </span>
                  <div className="mt-2 font-sans text-2xl font-bold text-ink">
                    {run.edges.length}
                  </div>
                  <div className="mt-1 font-sans text-xs text-muted-foreground">
                    calls, imports & inheritance
                  </div>
                </div>

                {/* Metric 4: Cycles */}
                <div className="bg-surface-white p-4">
                  <span className="font-sans text-xs font-bold tracking-normal text-muted-foreground">
                    Cycles Flagged
                  </span>
                  <div
                    className={`mt-2 font-sans text-2xl font-bold ${
                      cycleCount > 0 ? "text-destructive" : "text-ink"
                    }`}
                  >
                    {cycleCount}
                  </div>
                  <div className="mt-1 font-sans text-xs text-muted-foreground">
                    {cycleCount > 0
                      ? "Circular import/call paths"
                      : "No cycles detected"}
                  </div>
                </div>

                {/* Metric 5: Findings */}
                <div className="col-span-2 bg-surface-white p-4 sm:col-span-1">
                  <span className="font-sans text-xs font-bold tracking-normal text-muted-foreground">
                    Quality Findings
                  </span>
                  <div className="mt-2 font-sans text-2xl font-bold text-accent">
                    {run.findings.length}
                  </div>
                  <div className="mt-1 font-sans text-xs text-muted-foreground">
                    dead code, unused, missing
                  </div>
                </div>
              </div>
            </header>

            {/* Navigation Tabs & Search Controls */}
            <div className="mt-6 flex flex-col justify-between gap-4 border-b border-hairline pb-2 sm:flex-row sm:items-center">
              <div className="flex flex-wrap items-center gap-4 font-sans text-sm font-medium">
                <button
                  onClick={() => {
                    setActiveTab("graph")
                    setSelectedNodeKey(null)
                  }}
                  className={`cursor-pointer pb-2.5 transition-colors ${
                    activeTab === "graph"
                      ? "border-b-2 border-accent text-accent"
                      : "text-muted-foreground hover:text-ink"
                  }`}
                >
                  Overview & Graph
                </button>
                <button
                  onClick={() => setActiveTab("findings")}
                  className={`cursor-pointer pb-2.5 transition-colors ${
                    activeTab === "findings"
                      ? "border-b-2 border-accent text-accent"
                      : "text-muted-foreground hover:text-ink"
                  }`}
                >
                  Findings ({run.findings.length})
                </button>
                <button
                  onClick={() => setActiveTab("modules")}
                  className={`cursor-pointer pb-2.5 transition-colors ${
                    activeTab === "modules"
                      ? "border-b-2 border-accent text-accent"
                      : "text-muted-foreground hover:text-ink"
                  }`}
                >
                  Modules ({run.files.length})
                </button>
                <button
                  onClick={() => setActiveTab("symbols")}
                  className={`cursor-pointer pb-2.5 transition-colors ${
                    activeTab === "symbols"
                      ? "border-b-2 border-accent text-accent"
                      : "text-muted-foreground hover:text-ink"
                  }`}
                >
                  Symbols ({run.symbols.length})
                </button>
              </div>

              {/* Search Bar */}
              <div className="relative flex min-w-[240px] items-center">
                <Search className="absolute left-3 z-10 size-4 text-muted-foreground" />
                <input
                  type="search"
                  aria-label="Filter analysis results"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter symbols, files, issues..."
                  className="w-full py-2 pr-3 pl-10 font-sans text-xs text-ink placeholder:text-muted-foreground focus:border-accent"
                />
              </div>
            </div>

            {/* Tab 1: Overview & Graph Chamber */}
            {activeTab === "graph" && (
              <div className="mt-6 flex flex-col overflow-hidden rounded-xl border border-hairline bg-surface-white text-ink">
                {/* Chamber Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-4 py-2.5 font-sans text-xs">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-xs text-muted-foreground">View:</span>
                    <button
                      onClick={() => {
                        setGraphMode("import")
                        setSelectedNodeKey(null)
                      }}
                      className={`cursor-pointer px-2.5 py-1 ${
                        graphMode === "import"
                          ? "bg-accent-soft font-bold text-ink"
                          : "text-muted-foreground hover:text-ink"
                      }`}
                    >
                      Import Graph
                    </button>
                    <button
                      onClick={() => {
                        setGraphMode("call")
                        setSelectedNodeKey(null)
                      }}
                      className={`cursor-pointer px-2.5 py-1 ${
                        graphMode === "call"
                          ? "bg-accent-soft font-bold text-ink"
                          : "text-muted-foreground hover:text-ink"
                      }`}
                    >
                      Call Graph
                    </button>
                  </div>

                  <div className="flex items-center gap-3 text-muted-foreground">
                    <span>
                      {graphNodesAndEdges.nodes.length} nodes ·{" "}
                      {graphNodesAndEdges.edges.length} edges
                    </span>

                    <span className="text-xs text-success">
                      Static analysis
                    </span>
                  </div>
                </div>

                {/* Graph View & Inspector Split */}
                <div className="grid min-h-[520px] grid-cols-1 lg:grid-cols-12">
                  {/* Interactive SVG Canvas */}
                  <div className="relative flex items-center justify-center overflow-hidden bg-surface-white p-4 lg:col-span-8">
                    {graphNodesAndEdges.nodes.length === 0 ? (
                      <div className="z-10 font-sans text-xs text-muted-foreground">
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
                              fill="var(--editorial-accent)"
                              opacity="0.6"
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
                                  ? "var(--editorial-accent)"
                                  : "var(--editorial-hairline)"
                              }
                              strokeWidth={isConnected ? 2 : 1.2}
                              strokeDasharray={
                                e.kind === "inherits" ? "4 3" : undefined
                              }
                              markerEnd="url(#arrow)"
                              opacity={isConnected ? 1 : 0.85}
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
                              className="cursor-pointer transition-transform duration-150"
                            >
                              <circle
                                r={isSelected ? 10 : 7}
                                fill={
                                  isSelected
                                    ? "var(--editorial-accent)"
                                    : "var(--muted-foreground)"
                                }
                                stroke={
                                  isSelected
                                    ? "var(--editorial-ink)"
                                    : "var(--surface)"
                                }
                                strokeWidth={2}
                              />
                              <text
                                x={12}
                                y={4}
                                fill={
                                  isSelected
                                    ? "var(--editorial-ink)"
                                    : "var(--muted-foreground)"
                                }
                                fontSize="12"
                                fontFamily="var(--font-sans)"
                                fontWeight={isSelected ? "bold" : "normal"}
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
                  <div className="flex flex-col border-t border-hairline bg-surface-container-low p-5 font-sans text-xs lg:col-span-4 lg:border-t-0 lg:border-l">
                    <div className="mb-4 flex items-center justify-between border-b border-hairline pb-2">
                      <span className="text-xs font-bold tracking-normal text-muted-foreground">
                        Node details
                      </span>
                      {selectedNodeKey && (
                        <button
                          onClick={() => setSelectedNodeKey(null)}
                          className="cursor-pointer text-xs text-muted-foreground hover:text-ink"
                        >
                          Clear
                        </button>
                      )}
                    </div>

                    {selectedNodeSymbol ? (
                      <div className="space-y-4">
                        <div>
                          <span className="text-xs text-muted-foreground">
                            Identifier
                          </span>
                          <h4 className="text-sm font-bold break-all text-ink">
                            {selectedNodeSymbol.name}
                          </h4>
                          <p className="mt-0.5 text-xs break-all text-muted-foreground">
                            {selectedNodeSymbol.stable_key}
                          </p>
                        </div>

                        <div>
                          <span className="text-xs text-muted-foreground">
                            Kind and file
                          </span>
                          <div className="mt-1 flex items-center gap-2">
                            <span className="border border-hairline bg-surface-container px-1.5 py-0.5 text-xs font-bold text-success">
                              {selectedNodeSymbol.kind}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {selectedNodeSymbol.file || "—"}
                            </span>
                          </div>
                        </div>

                        {selectedNodeSymbol.metrics &&
                          Object.keys(selectedNodeSymbol.metrics).length >
                            0 && (
                            <div>
                              <span className="text-xs text-muted-foreground">
                                Metrics
                              </span>
                              <div className="mt-1 grid grid-cols-2 gap-2 text-xs">
                                {Object.entries(selectedNodeSymbol.metrics).map(
                                  ([k, v]) => (
                                    <div
                                      key={k}
                                      className="border border-hairline bg-surface-container p-1.5"
                                    >
                                      <span className="text-xs text-muted-foreground">
                                        {k}:
                                      </span>{" "}
                                      <span className="font-bold text-ink">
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
                              <span className="text-xs text-muted-foreground">
                                Signature
                              </span>
                              <div className="mt-1 space-y-1">
                                {selectedNodeSymbol.signature.map(
                                  (item, idx) => (
                                    <div
                                      key={idx}
                                      className="flex items-center justify-between border-b border-hairline py-0.5 text-xs"
                                    >
                                      <span className="text-muted-foreground">
                                        {item.role === "return"
                                          ? "returns"
                                          : item.name}
                                        :
                                      </span>
                                      <span className="text-accent">
                                        {item.type || "Any"}
                                      </span>
                                    </div>
                                  )
                                )}
                              </div>
                            </div>
                          )}

                        <div>
                          <span className="text-xs text-muted-foreground">
                            Connections
                          </span>
                          <div className="mt-1 max-h-40 space-y-1 overflow-y-auto text-xs text-muted-foreground">
                            {run.edges
                              .filter(
                                (e) =>
                                  e.source === selectedNodeSymbol.stable_key ||
                                  e.target === selectedNodeSymbol.stable_key
                              )
                              .map((e, idx) => (
                                <div
                                  key={idx}
                                  className="flex items-center justify-between border border-hairline bg-surface-container p-1.5"
                                >
                                  <span className="truncate">
                                    {e.source === selectedNodeSymbol.stable_key
                                      ? "→ calls"
                                      : "← called by"}{" "}
                                    {e.target ||
                                      e.target_reference ||
                                      "unresolved"}
                                  </span>
                                  <span className="text-xs text-muted-foreground">
                                    {e.kind}
                                  </span>
                                </div>
                              ))}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center py-16 text-center text-muted-foreground">
                        <Info className="mb-2 size-5" />
                        <p className="text-xs">
                          Click on any node in the graph to inspect its AST
                          metrics and references.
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
                <div className="flex flex-wrap items-center gap-2 font-sans text-sm">
                  <span className="text-xs font-bold text-muted-foreground">
                    Severity:
                  </span>
                  {["all", "high", "medium", "low"].map((sev) => (
                    <button
                      key={sev}
                      onClick={() => setSeverityFilter(sev)}
                      className={`cursor-pointer px-2.5 py-1 text-xs ${
                        severityFilter === sev
                          ? "rounded-md border border-accent/25 bg-accent-soft font-medium text-accent"
                          : "border border-hairline bg-surface-white text-ink hover:bg-row-hover"
                      }`}
                    >
                      {sev}
                    </button>
                  ))}
                </div>

                {filteredFindings.length === 0 ? (
                  <div className="border border-hairline bg-surface-white p-12 text-center">
                    <p className="font-sans text-muted-foreground">
                      No quality findings matching the current filters.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-hairline border border-hairline bg-surface-white">
                    {filteredFindings.map((finding) => (
                      <div
                        key={finding.finding_id}
                        className="p-4 hover:bg-row-hover"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`px-1.5 py-0.5 font-sans text-xs font-bold ${
                                finding.severity === "high"
                                  ? "border border-destructive/25 bg-danger-soft text-destructive"
                                  : finding.severity === "medium"
                                    ? "border border-warning/25 bg-warning-soft text-warning"
                                    : "border border-hairline bg-surface-container text-muted-foreground"
                              }`}
                            >
                              {finding.severity}
                            </span>
                            <span className="border border-hairline bg-surface-container-low px-1.5 py-0.5 font-sans text-xs font-bold text-ink">
                              {finding.type}
                            </span>
                            <span className="font-sans text-xs text-muted-foreground">
                              certainty: {finding.certainty}
                            </span>
                          </div>
                        </div>

                        <p className="mt-2 font-sans text-sm font-medium text-ink">
                          {finding.description}
                        </p>

                        {finding.symbols.length > 0 && (
                          <div className="mt-2 flex flex-wrap items-center gap-1.5 pt-1">
                            <span className="font-sans text-xs text-muted-foreground">
                              Impacted:
                            </span>
                            {finding.symbols.map((symKey) => (
                              <span
                                key={symKey}
                                className="max-w-full rounded-md border border-hairline bg-paper px-1.5 py-0.5 font-mono text-xs break-all text-ink"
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
              <div className="mt-6 overflow-x-auto rounded-xl border border-hairline bg-surface-white">
                <div className="grid min-w-[640px] grid-cols-12 gap-4 border-b border-hairline bg-surface-container-low/40 px-4 py-2.5 font-sans text-xs font-bold tracking-normal text-muted-foreground">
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
                      <div className="col-span-2 font-sans text-xs text-muted-foreground">
                        {file.language}
                      </div>
                      <div className="col-span-4 truncate text-right font-sans text-xs text-muted-foreground">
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
                <div className="flex flex-wrap items-center gap-2 font-sans text-sm">
                  <span className="text-xs font-bold text-muted-foreground">
                    Kind:
                  </span>
                  {["all", "function", "class", "method", "module"].map((k) => (
                    <button
                      key={k}
                      onClick={() => setSymbolKindFilter(k)}
                      className={`cursor-pointer px-2.5 py-1 text-xs ${
                        symbolKindFilter === k
                          ? "rounded-md border border-accent/25 bg-accent-soft font-medium text-accent"
                          : "border border-hairline bg-surface-white text-ink hover:bg-row-hover"
                      }`}
                    >
                      {k}
                    </button>
                  ))}
                </div>

                <div className="overflow-x-auto rounded-xl border border-hairline bg-surface-white">
                  <div className="grid min-w-[640px] grid-cols-12 gap-4 border-b border-hairline bg-surface-container-low/40 px-4 py-2.5 font-sans text-xs font-bold tracking-normal text-muted-foreground">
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
                          <span className="font-sans text-xs break-all text-muted-foreground">
                            {sym.stable_key}
                          </span>
                        </div>
                        <div className="col-span-2">
                          <span className="border border-hairline bg-surface-container-low px-1.5 py-0.5 font-sans text-xs font-bold text-ink">
                            {sym.kind}
                          </span>
                        </div>
                        <div className="col-span-3 truncate font-sans text-xs text-muted-foreground">
                          {sym.parent_key || "—"}
                        </div>
                        <div className="col-span-2 text-right font-sans text-xs text-muted-foreground">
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

      <Footer />
    </div>
  )
}
