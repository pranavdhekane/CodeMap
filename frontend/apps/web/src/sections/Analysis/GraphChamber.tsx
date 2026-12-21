import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import {
  ArrowLeft,
  Maximize2,
  Minimize2,
  RotateCcw,
  Scan,
  ZoomIn,
  ZoomOut,
} from "lucide-react"
import type { AnalysisRunDetails } from "@/api/projects"
import { pluralize } from "@/utils/format"
import { GraphCanvas, type GraphCanvasHandle } from "./GraphCanvas"
import { GraphInspector } from "./GraphInspector"
import {
  buildColoring,
  buildGraph,
  buildRelations,
  EXPAND_LIMIT,
  neighboursOf,
  RELATION_LABELS,
  shortName,
  startingNodes,
  type GraphMode,
  type RelationKind,
} from "./graphModel"
import type { RunIndex } from "./runIndex"

const GRAPH_MODES: {
  mode: GraphMode
  label: string
  unit: string
  help: string
  colors: string
}[] = [
  {
    mode: "import",
    label: "Modules",
    unit: "modules",
    help: "Each circle is a file. An arrow points from a file to one it imports.",
    colors: "Package",
  },
  {
    mode: "call",
    label: "Functions",
    unit: "functions",
    help: "Each circle is a function. An arrow points from the caller to the function it calls.",
    colors: "Module",
  },
  {
    mode: "class",
    label: "Classes",
    unit: "classes",
    help: "Each circle is a class. An arrow points from a class to the one it inherits from.",
    colors: "Module",
  },
]

interface GraphChamberProps {
  run: AnalysisRunDetails
  index: RunIndex
  graphMode: GraphMode
  onGraphModeChange: (mode: GraphMode) => void
  /** Show only this symbol and what it is connected to. */
  focusKey: string | null
  onFocusChange: (key: string | null) => void
  searchQuery: string
  onOpenSymbol: (key: string) => void
}

export function GraphChamber(props: GraphChamberProps) {
  const { run, graphMode, focusKey } = props
  // A new view starts over with its own nodes, positions and selection.
  return <GraphView key={`${run.run_id}|${graphMode}|${focusKey}`} {...props} />
}

function GraphView({
  run,
  index,
  graphMode,
  onGraphModeChange,
  focusKey,
  onFocusChange,
  searchQuery,
  onOpenSymbol,
}: GraphChamberProps) {
  const [addedKeys, setAddedKeys] = useState<string[]>([])
  const [selectedKey, setSelectedKey] = useState(focusKey)
  const [hiddenKinds, setHiddenKinds] = useState<ReadonlySet<RelationKind>>(
    new Set()
  )
  const [notice, setNotice] = useState("")
  const canvasRef = useRef<GraphCanvasHandle>(null)
  const { ref: chamberRef, isFullscreen, toggle } = useFullscreen()

  const relations = useMemo(() => buildRelations(run, index), [run, index])
  const start = useMemo(() => {
    if (!focusKey) return startingNodes(run, graphMode, relations)
    const all = neighboursOf(focusKey, relations)
    return {
      keys: [focusKey, ...all.slice(0, EXPAND_LIMIT)],
      total: all.length + 1,
      unconnected: [],
    }
  }, [run, graphMode, focusKey, relations])
  const colorOf = useMemo(
    () => buildColoring(graphMode, focusKey, start.keys, index),
    [graphMode, focusKey, start, index]
  )
  const graph = useMemo(
    () =>
      buildGraph(
        [...start.keys, ...addedKeys],
        relations,
        hiddenKinds,
        colorOf,
        index
      ),
    [start, addedKeys, relations, hiddenKinds, colorOf, index]
  )
  const visibleKeys = useMemo(
    () => new Set(graph.nodes.map((n) => n.id)),
    [graph.nodes]
  )

  const query = searchQuery.trim().toLowerCase()
  const matches = useMemo(
    () =>
      query
        ? new Set(
            graph.nodes
              .filter((n) => n.id.toLowerCase().includes(query))
              .map((n) => n.id)
          )
        : null,
    [graph.nodes, query]
  )

  const expand = (key: string) => {
    const hidden = neighboursOf(key, relations).filter(
      (k) => !visibleKeys.has(k)
    )
    const added = hidden.slice(0, EXPAND_LIMIT)
    setAddedKeys((keys) => [...keys, ...added])
    setSelectedKey(key)
    setNotice(
      hidden.length === 0
        ? `Everything connected to ${shortName(key)} is already shown.`
        : added.length < hidden.length
          ? `Added ${added.length} of ${hidden.length} hidden neighbours of ${shortName(key)}. Expand again for more.`
          : `Added ${pluralize(added.length, "neighbour")} of ${shortName(key)}.`
    )
  }

  /** Select a symbol, drawing it first if it is not in the graph yet. */
  const goTo = (key: string) => {
    if (!visibleKeys.has(key)) setAddedKeys((keys) => [...keys, key])
    setSelectedKey(key)
  }

  const hiddenUnconnected = start.unconnected.filter(
    (key) => !visibleKeys.has(key)
  )
  const mode = GRAPH_MODES.find((m) => m.mode === graphMode)!
  const selectedSymbol = selectedKey
    ? index.symbolByKey.get(selectedKey)
    : undefined
  const hasLoops = graph.edges.some((e) => e.inLoop)
  const hasDeferred = graph.edges.some((e) => e.isDeferred)

  return (
    <div
      ref={chamberRef}
      className="mt-6 flex flex-col overflow-hidden bg-canvas-bg text-sm text-canvas-ink"
    >
      <div className="space-y-2 border-b border-canvas-hairline bg-canvas-panel px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {focusKey ? (
            <button
              type="button"
              onClick={() => onFocusChange(null)}
              className="flex cursor-pointer items-center gap-2 text-canvas-muted hover:text-canvas-ink"
            >
              <ArrowLeft className="size-4" />
              Whole graph
            </button>
          ) : (
            <div role="group" aria-label="What to show" className="flex gap-2">
              {GRAPH_MODES.map(({ mode, label }) => (
                <Toggle
                  key={mode}
                  isOn={graphMode === mode}
                  onClick={() => onGraphModeChange(mode)}
                >
                  {label}
                </Toggle>
              ))}
            </div>
          )}
          <span className="text-canvas-muted tabular-nums">
            {matches && `${pluralize(matches.size, "match", "matches")} · `}
            {graphCount(graph.nodes.length, start, focusKey, mode.unit)}
            {" · "}
            {pluralize(graph.edges.length, "relationship")}
          </span>
        </div>
        <p className="text-canvas-muted">
          {focusKey ? (
            <>
              Everything connected to{" "}
              <span className="font-mono break-all text-canvas-ink">
                {focusKey}
              </span>
              .
            </>
          ) : (
            mode.help
          )}{" "}
          Click a circle for details, double-click to add its neighbours, drag
          to move it.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-canvas-hairline px-4 py-2.5 text-xs text-canvas-muted">
        <span>{focusKey ? "Type" : mode.colors}:</span>
        {graph.groups.map((g) => (
          <span key={g.name} className="flex items-center gap-1.5">
            <span
              className="size-3 shrink-0 rounded-full border"
              style={{ backgroundColor: g.color, borderColor: g.border }}
            />
            <span className="text-canvas-ink">{g.name}</span>
            <span className="tabular-nums">{g.count}</span>
          </span>
        ))}
        {hasLoops && (
          <span className="flex items-center gap-1.5">
            <span className="w-5 border-t-4 border-[#6b6b74]" /> called in a
            loop
          </span>
        )}
        {hasDeferred && (
          <span className="flex items-center gap-1.5">
            <span className="w-5 border-t-2 border-dashed border-[#6b6b74]" />{" "}
            not imported at load time
          </span>
        )}
        {hiddenUnconnected.length > 0 && (
          <Toggle
            isOn={false}
            onClick={() =>
              setAddedKeys((keys) => [...keys, ...hiddenUnconnected])
            }
          >
            Add {hiddenUnconnected.length} without connections
          </Toggle>
        )}
        {graph.relationCounts.size > 1 && (
          <div
            role="group"
            aria-label="Relationships to show"
            className="flex flex-wrap gap-2"
          >
            {[...graph.relationCounts].map(([kind, count]) => (
              <Toggle
                key={kind}
                isOn={!hiddenKinds.has(kind)}
                onClick={() =>
                  setHiddenKinds((hidden) => {
                    const next = new Set(hidden)
                    if (!next.delete(kind)) next.add(kind)
                    return next
                  })
                }
              >
                {RELATION_LABELS[kind]} {count}
              </Toggle>
            ))}
          </div>
        )}
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_270px]">
        <div
          className={`relative overflow-hidden ${isFullscreen ? "min-h-[50vh]" : "h-[440px] lg:h-[720px]"}`}
        >
          {graph.nodes.length === 0 ? (
            <p className="flex h-full items-center justify-center text-canvas-muted">
              This project has no {mode.unit}.
            </p>
          ) : (
            <GraphCanvas
              ref={canvasRef}
              nodes={graph.nodes}
              edges={graph.edges}
              selectedKey={selectedKey}
              matches={matches}
              wheelZooms={isFullscreen}
              onSelect={setSelectedKey}
              onExpand={expand}
            />
          )}
          <div className="absolute right-3 bottom-3 flex flex-col border border-canvas-hairline bg-canvas-panel">
            <Control
              label="Zoom in"
              onClick={() => canvasRef.current?.zoomBy(1.3)}
            >
              <ZoomIn />
            </Control>
            <Control
              label="Zoom out"
              onClick={() => canvasRef.current?.zoomBy(1 / 1.3)}
            >
              <ZoomOut />
            </Control>
            <Control
              label="Fit to view"
              onClick={() => canvasRef.current?.fit()}
            >
              <Scan />
            </Control>
            {addedKeys.length > 0 && (
              <Control
                label="Remove added nodes"
                onClick={() => {
                  setAddedKeys([])
                  setSelectedKey(focusKey)
                  setNotice("")
                }}
              >
                <RotateCcw />
              </Control>
            )}
            <Control
              label={isFullscreen ? "Leave full screen" : "Full screen"}
              onClick={toggle}
            >
              {isFullscreen ? <Minimize2 /> : <Maximize2 />}
            </Control>
          </div>
          <p
            role="status"
            className="pointer-events-none absolute bottom-3 left-4 max-w-[70%] text-xs text-canvas-muted"
          >
            {notice || (
              <span className="pointer-coarse:hidden">
                {isFullscreen ? "Scroll to zoom" : "Ctrl + scroll to zoom"}
              </span>
            )}
          </p>
        </div>

        <GraphInspector
          symbol={selectedSymbol}
          nodes={graph.nodes}
          matches={matches}
          index={index}
          focusKey={focusKey}
          hasExpandedLayout={isFullscreen}
          onSelect={setSelectedKey}
          onGoTo={goTo}
          onExpand={expand}
          onFocus={onFocusChange}
          onOpenSymbol={onOpenSymbol}
        />
      </div>
    </div>
  )
}

function graphCount(
  shown: number,
  start: { keys: string[]; total: number },
  focusKey: string | null,
  unit: string
): string {
  if (start.keys.length === start.total || shown > start.keys.length) {
    return focusKey || shown > start.keys.length
      ? pluralize(shown, "node")
      : `${shown} ${unit}`
  }
  return focusKey
    ? `Showing ${shown - 1} of ${start.total - 1} connected symbols`
    : `Showing the ${shown} most connected of ${start.total.toLocaleString()} ${unit}`
}

function useFullscreen() {
  const ref = useRef<HTMLDivElement>(null)
  const [isFullscreen, setIsFullscreen] = useState(false)
  useEffect(() => {
    const update = () =>
      setIsFullscreen(
        document.fullscreenElement !== null &&
          document.fullscreenElement === ref.current
      )
    document.addEventListener("fullscreenchange", update)
    return () => document.removeEventListener("fullscreenchange", update)
  }, [])
  const toggle = () => {
    const change = document.fullscreenElement
      ? document.exitFullscreen()
      : ref.current?.requestFullscreen()
    // Browsers may refuse (e.g. inside a frame); the graph still works in the page.
    change?.catch(() => undefined)
  }
  return { ref, isFullscreen, toggle }
}

function Toggle({
  isOn,
  onClick,
  children,
}: {
  isOn: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={isOn}
      onClick={onClick}
      className={`cursor-pointer border px-2.5 py-1 transition-colors ${
        isOn
          ? "border-canvas-accent/60 bg-canvas-accent/15 text-canvas-ink"
          : "border-canvas-hairline text-canvas-muted hover:text-canvas-ink"
      }`}
    >
      {children}
    </button>
  )
}

function Control({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="cursor-pointer p-2 text-canvas-muted transition-colors hover:text-canvas-ink [&_svg]:size-4"
    >
      {children}
    </button>
  )
}
