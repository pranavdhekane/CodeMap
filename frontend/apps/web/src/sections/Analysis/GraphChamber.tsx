import { useMemo } from "react"
import { Info } from "lucide-react"
import type { AnalysisRunDetails, RunSymbol } from "@/api/projects"
import {
  buildCircularGraph,
  GRAPH_VIEWBOX_HEIGHT,
  GRAPH_VIEWBOX_WIDTH,
} from "./graphLayout"

interface GraphChamberProps {
  run: AnalysisRunDetails
  graphMode: "import" | "call"
  onGraphModeChange: (mode: "import" | "call") => void
  searchQuery: string
  selectedNodeKey: string | null
  onSelectNode: (key: string | null) => void
}

export function GraphChamber({
  run,
  graphMode,
  onGraphModeChange,
  searchQuery,
  selectedNodeKey,
  onSelectNode,
}: GraphChamberProps) {
  const graph = useMemo(
    () => buildCircularGraph(run, graphMode),
    [run, graphMode]
  )

  const symbolByKey = useMemo(() => {
    return new Map<string, RunSymbol>(run.symbols.map((s) => [s.stable_key, s]))
  }, [run.symbols])

  const selectedNodeSymbol = selectedNodeKey
    ? (symbolByKey.get(selectedNodeKey) ?? null)
    : null

  const selectedConnections = useMemo(() => {
    if (!selectedNodeSymbol) return []
    return run.edges.filter(
      (e) =>
        e.source === selectedNodeSymbol.stable_key ||
        e.target === selectedNodeSymbol.stable_key
    )
  }, [run.edges, selectedNodeSymbol])

  const normalizedQuery = searchQuery.trim().toLowerCase()
  const matchingNodeIds = useMemo(() => {
    if (!normalizedQuery) return null
    const matches = new Set<string>()
    for (const node of graph.nodes) {
      if (
        node.data.name.toLowerCase().includes(normalizedQuery) ||
        node.fullKey.toLowerCase().includes(normalizedQuery)
      ) {
        matches.add(node.id)
      }
    }
    return matches
  }, [graph.nodes, normalizedQuery])

  return (
    <div className="mt-6 flex flex-col overflow-hidden bg-canvas-bg text-canvas-ink">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-canvas-hairline bg-canvas-panel px-4 py-2.5 font-mono text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onGraphModeChange("import")
              onSelectNode(null)
            }}
            className={`cursor-pointer border px-2.5 py-1 transition-colors ${
              graphMode === "import"
                ? "border-canvas-accent/60 bg-canvas-accent/15 text-canvas-ink"
                : "border-transparent text-canvas-muted hover:text-canvas-ink"
            }`}
          >
            Import graph
          </button>
          <button
            type="button"
            onClick={() => {
              onGraphModeChange("call")
              onSelectNode(null)
            }}
            className={`cursor-pointer border px-2.5 py-1 transition-colors ${
              graphMode === "call"
                ? "border-canvas-accent/60 bg-canvas-accent/15 text-canvas-ink"
                : "border-transparent text-canvas-muted hover:text-canvas-ink"
            }`}
          >
            Call graph
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-canvas-muted tabular-nums">
          {matchingNodeIds !== null && (
            <span className="text-canvas-accent">
              {matchingNodeIds.size} match{matchingNodeIds.size === 1 ? "" : "es"}
            </span>
          )}
          <span>
            {graph.isCapped
              ? `Showing ${graph.nodes.length} of ${graph.totalAvailable} functions`
              : `${graph.nodes.length} nodes`}{" "}
            · {graph.edges.length} edges
          </span>
        </div>
      </div>

      {/* Canvas & Inspector */}
      <div className="grid min-h-[520px] grid-cols-1 lg:grid-cols-12">
        <div className="bg-canvas-grid relative flex items-center justify-center overflow-hidden bg-canvas-bg p-4 lg:col-span-8">
          {graph.nodes.length === 0 ? (
            <div className="z-10 font-mono text-xs text-canvas-muted">
              No graph nodes available for this view.
            </div>
          ) : (
            <svg
              viewBox={`0 0 ${GRAPH_VIEWBOX_WIDTH} ${GRAPH_VIEWBOX_HEIGHT}`}
              className="h-full max-h-[540px] w-full"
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

              {graph.edges.map((edge, idx) => {
                const isConnected =
                  selectedNodeKey &&
                  (edge.source.id === selectedNodeKey ||
                    edge.target.id === selectedNodeKey)
                const dimmedBySearch =
                  matchingNodeIds !== null &&
                  !matchingNodeIds.has(edge.source.id) &&
                  !matchingNodeIds.has(edge.target.id)
                const opacity = selectedNodeKey
                  ? isConnected
                    ? 1
                    : 0.2
                  : dimmedBySearch
                    ? 0.15
                    : 0.85

                return (
                  <line
                    key={idx}
                    x1={edge.source.x}
                    y1={edge.source.y}
                    x2={edge.target.x}
                    y2={edge.target.y}
                    stroke={
                      isConnected
                        ? "var(--canvas-accent)"
                        : "var(--canvas-hairline)"
                    }
                    strokeWidth={isConnected ? 2 : 1.25}
                    strokeDasharray={
                      edge.kind === "inherits" ? "4 3" : undefined
                    }
                    markerEnd="url(#arrow)"
                    opacity={opacity}
                  />
                )
              })}

              {graph.nodes.map((node) => {
                const isSelected = selectedNodeKey === node.id
                const matchesSearch =
                  matchingNodeIds === null || matchingNodeIds.has(node.id)
                return (
                  <g
                    key={node.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`Inspect ${node.fullKey}`}
                    aria-pressed={isSelected}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault()
                        onSelectNode(node.id)
                      }
                    }}
                    transform={`translate(${node.x}, ${node.y})`}
                    onClick={() => onSelectNode(node.id)}
                    opacity={isSelected || matchesSearch ? 1 : 0.28}
                    className="cursor-pointer outline-none"
                  >
                    <title>{node.fullKey}</title>
                    <circle
                      r={isSelected ? 9 : 6}
                      fill={
                        isSelected || (matchingNodeIds !== null && matchesSearch)
                          ? "var(--canvas-accent)"
                          : "var(--canvas-gold)"
                      }
                      stroke={
                        isSelected ? "var(--canvas-ink)" : "var(--canvas-bg)"
                      }
                      strokeWidth={2}
                    />
                    <text
                      x={node.labelX}
                      y={4}
                      textAnchor={node.textAnchor}
                      fill={
                        isSelected || (matchingNodeIds !== null && matchesSearch)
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
        <aside className="flex flex-col border-t border-canvas-hairline bg-canvas-panel p-5 font-sans text-xs text-canvas-ink lg:col-span-4 lg:border-t-0 lg:border-l">
          <div className="mb-4 flex items-center justify-between border-b border-canvas-hairline pb-2.5">
            <span className="text-xs font-medium text-canvas-muted">
              Node inspector
            </span>
            {selectedNodeKey && (
              <button
                type="button"
                onClick={() => onSelectNode(null)}
                className="cursor-pointer font-mono text-xs text-canvas-muted hover:text-canvas-ink"
              >
                Clear
              </button>
            )}
          </div>

          {selectedNodeSymbol ? (
            <div className="space-y-4">
              <div>
                <span className="text-xs text-canvas-muted">Identifier</span>
                <h4 className="mt-0.5 font-mono text-sm font-medium break-all text-canvas-ink">
                  {selectedNodeSymbol.name}
                </h4>
                <p className="mt-0.5 font-mono text-xs break-all text-canvas-muted">
                  {selectedNodeSymbol.stable_key}
                </p>
              </div>

              <div>
                <span className="text-xs text-canvas-muted">Kind &amp; file</span>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <span className="border border-canvas-gold/40 bg-canvas-gold/10 px-1.5 py-0.5 font-mono text-xs text-canvas-gold">
                    {selectedNodeSymbol.kind}
                  </span>
                  <span className="font-mono text-xs break-all text-canvas-muted">
                    {selectedNodeSymbol.file || "—"}
                  </span>
                </div>
              </div>

              {selectedNodeSymbol.metrics &&
                Object.keys(selectedNodeSymbol.metrics).length > 0 && (
                  <div>
                    <span className="text-xs text-canvas-muted">Metrics</span>
                    <div className="mt-1.5 grid grid-cols-2 gap-2 text-xs">
                      {Object.entries(selectedNodeSymbol.metrics).map(
                        ([k, v]) => (
                          <div
                            key={k}
                            className="border border-canvas-hairline bg-canvas-bg p-2 font-mono"
                          >
                            <span className="text-canvas-muted">{k}:</span>{" "}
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
                    <span className="text-xs text-canvas-muted">Signature</span>
                    <div className="mt-1.5 space-y-1 font-mono">
                      {selectedNodeSymbol.signature.map((item, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between border-b border-canvas-hairline py-1 text-xs"
                        >
                          <span className="text-canvas-muted">
                            {item.role === "return" ? "returns" : item.name}:
                          </span>
                          <span className="text-canvas-accent">
                            {item.type || "Any"}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              <div>
                <span className="text-xs text-canvas-muted">
                  Connections ({selectedConnections.length})
                </span>
                <div className="mt-1.5 max-h-44 space-y-1 overflow-y-auto font-mono text-xs text-canvas-muted">
                  {selectedConnections.length === 0 ? (
                    <p className="py-1 text-canvas-muted">None recorded.</p>
                  ) : (
                    selectedConnections.map((edge, idx) => {
                      const isOutgoing =
                        edge.source === selectedNodeSymbol.stable_key
                      const otherKey = isOutgoing ? edge.target : edge.source
                      const label =
                        otherKey || edge.target_reference || "unresolved"
                      const canJump = Boolean(otherKey && symbolByKey.has(otherKey))
                      const arrowLabel = isOutgoing ? "Outgoing" : "Incoming"
                      return (
                        <div
                          key={idx}
                          className="flex items-center justify-between gap-2 border border-canvas-hairline bg-canvas-bg p-1.5"
                        >
                          {canJump ? (
                            <button
                              type="button"
                              onClick={() => onSelectNode(otherKey!)}
                              title={`${arrowLabel}: jump to ${otherKey}`}
                              className="cursor-pointer truncate text-left text-canvas-ink hover:text-canvas-accent"
                            >
                              {isOutgoing ? "→" : "←"} {label}
                            </button>
                          ) : (
                            <span
                              title={arrowLabel}
                              className="truncate text-canvas-muted"
                            >
                              {isOutgoing ? "→" : "←"} {label}
                            </span>
                          )}
                          <span className="shrink-0 text-canvas-accent">
                            {edge.kind}
                          </span>
                        </div>
                      )
                    })
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center py-16 text-center text-canvas-muted">
              <Info className="mb-2.5 size-5" strokeWidth={1.5} />
              <p className="max-w-[210px] font-serif text-sm leading-relaxed">
                Select any node in the graph to inspect its metrics and
                connections.
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
