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
  buildFolderGraph,
  folderIdOf,
  folderName,
  foldersOf,
  isFolderId,
} from "./folderGraph"
import {
  buildColoring,
  buildGraph,
  buildRelations,
  belongsToMode,
  EXPAND_LIMIT,
  MODE_RELATION,
  neighboursOf,
  RELATION_LABELS,
  cycleNodes,
  startingNodes,
  type GraphMode,
  type RelationKind,
} from "./graphModel"
import {
  cyclesOf,
  type Cycle,
  type CycleChoice,
  type CycleGraph,
} from "./cycles"
import { shortName } from "./names"
import type { RunIndex } from "./runIndex"

const GRAPH_MODES: {
  mode: GraphMode
  label: string
  unit: string
  one: string
  help: string
  colors: string
}[] = [
  {
    mode: "import",
    label: "Modules",
    unit: "modules",
    one: "module",
    help: "Each circle is a file. An arrow points from a file to one it imports.",
    colors: "Package",
  },
  {
    mode: "call",
    label: "Functions",
    unit: "functions",
    one: "function",
    help: "Each circle is a function. An arrow points from the caller to the function it calls.",
    colors: "Module",
  },
  {
    mode: "class",
    label: "Classes",
    unit: "classes",
    one: "class",
    help: "Each circle is a class. An arrow points from a class to the one it inherits from.",
    colors: "Module",
  },
]

const MODE_VERBS: Record<GraphMode, string> = {
  import: "imports",
  call: "calls",
  class: "inherits from",
}

interface GraphChamberProps {
  run: AnalysisRunDetails
  index: RunIndex
  graphMode: GraphMode
  onGraphModeChange: (mode: GraphMode) => void
  /** Show only this symbol and what it is connected to. */
  focusKey: string | null
  onFocusChange: (key: string | null) => void
  /** Show only cycles; null shows the whole graph. */
  cycleChoice: CycleChoice | null
  onCycleChange: (graph: CycleGraph | null, choice: CycleChoice | null) => void
  searchQuery: string
  onOpenSymbol: (key: string) => void
}

export function GraphChamber(props: GraphChamberProps) {
  const { run, graphMode, focusKey, cycleChoice } = props
  const [isGrouped, setIsGrouped] = useState(false)
  // A new view starts over with its own nodes, positions and selection.
  return (
    <GraphView
      key={`${run.run_id}|${graphMode}|${focusKey}|${cycleChoice}|${isGrouped}`}
      {...props}
      isGrouped={isGrouped && !focusKey && cycleChoice === null}
      onGroupedChange={setIsGrouped}
    />
  )
}

function GraphView({
  run,
  index,
  graphMode,
  onGraphModeChange,
  focusKey,
  onFocusChange,
  cycleChoice,
  onCycleChange,
  searchQuery,
  onOpenSymbol,
  isGrouped,
  onGroupedChange,
}: GraphChamberProps & {
  /** One box per folder, opened and closed with a double-click. */
  isGrouped: boolean
  onGroupedChange: (isGrouped: boolean) => void
}) {
  const mode = GRAPH_MODES.find((m) => m.mode === graphMode)!
  const [addedKeys, setAddedKeys] = useState<string[]>([])
  const [selectedKey, setSelectedKey] = useState(focusKey)
  const [hiddenKinds, setHiddenKinds] = useState<ReadonlySet<RelationKind>>(
    new Set()
  )
  const [openFolders, setOpenFolders] = useState<ReadonlySet<string>>(new Set())
  const [notice, setNotice] = useState("")
  const canvasRef = useRef<GraphCanvasHandle>(null)
  const { ref: chamberRef, isFullscreen, toggle } = useFullscreen()

  const cycles = useMemo(() => cyclesOf(run), [run])
  const relations = useMemo(
    () => buildRelations(run, index, cycles),
    [run, index, cycles]
  )
  const start = useMemo(() => {
    if (!focusKey && cycleChoice !== null) {
      return cycleNodes(
        cycles.filter(
          (c) =>
            c.graph === graphMode &&
            (cycleChoice === "all" || c.id === cycleChoice)
        )
      )
    }
    if (!focusKey) return startingNodes(run, graphMode, relations)
    const all = neighboursOf(focusKey, relations)
    return {
      keys: [focusKey, ...all.slice(0, EXPAND_LIMIT)],
      total: all.length + 1,
      unconnected: [],
    }
  }, [run, graphMode, focusKey, cycleChoice, cycles, relations])
  const colorOf = useMemo(
    () => buildColoring(graphMode, focusKey, start.keys, index),
    [graphMode, focusKey, start, index]
  )
  const folders = useMemo(
    () => foldersOf(run, graphMode, relations),
    [run, graphMode, relations]
  )
  const graph = useMemo(
    () =>
      isGrouped
        ? {
            ...buildFolderGraph({
              folders,
              openIds: openFolders,
              addedKeys,
              mode: graphMode,
              unit: [mode.one, mode.unit],
              relations,
              colorOf,
              symbolByKey: index.symbolByKey,
            }),
            relationCounts: new Map<RelationKind, number>(),
          }
        : {
            ...buildGraph(
              [...start.keys, ...addedKeys],
              relations,
              hiddenKinds,
              colorOf,
              index
            ),
            hiddenFolders: 0,
          },
    [
      isGrouped,
      folders,
      openFolders,
      graphMode,
      mode,
      start,
      addedKeys,
      relations,
      hiddenKinds,
      colorOf,
      index,
    ]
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
              .filter((n) =>
                // A closed folder stands for everything in it.
                [
                  n.name,
                  ...(n.folder?.isOpen ? [] : (n.folder?.members ?? [])),
                ].some((name) => name.toLowerCase().includes(query))
              )
              .map((n) => n.id)
          )
        : null,
    [graph.nodes, query]
  )

  const toggleFolder = (id: string) => {
    const isOpen = openFolders.has(id)
    setOpenFolders((open) => {
      const next = new Set(open)
      if (!next.delete(id)) next.add(id)
      return next
    })
    setSelectedKey(id)
    setNotice(`${isOpen ? "Closed" : "Opened"} ${folderName(id)}.`)
  }

  const expand = (key: string) => {
    if (isFolderId(key)) return toggleFolder(key)
    if (isGrouped) return openFoldersAround(key)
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

  /** In the grouped graph: open the folders of everything a symbol is linked to. */
  const openFoldersAround = (key: string) => {
    const near = neighboursOf(
      key,
      relations.filter((r) => r.kind === MODE_RELATION[graphMode])
    ).slice(0, EXPAND_LIMIT)
    const ids = near.map((k) => folderIdOf(index.symbolByKey.get(k)!))
    const closed = new Set(ids.filter((id) => !openFolders.has(id)))
    setOpenFolders((open) => new Set([...open, ...closed]))
    setAddedKeys((keys) => [...keys, ...near])
    setSelectedKey(key)
    setNotice(
      closed.size > 0
        ? `Opened ${pluralize(closed.size, "folder")} linked to ${shortName(key)}.`
        : `Everything connected to ${shortName(key)} is already shown.`
    )
  }

  /** Select a symbol, drawing it first if it is not in the graph yet. */
  const goTo = (key: string) => {
    const symbol = index.symbolByKey.get(key)
    if (isGrouped && symbol) {
      // Links can lead to other kinds of symbols, which this view does not draw.
      if (!belongsToMode(symbol, graphMode)) return onFocusChange(key)
      setOpenFolders((open) => new Set([...open, folderIdOf(symbol)]))
    }
    if (!visibleKeys.has(key)) setAddedKeys((keys) => [...keys, key])
    setSelectedKey(key)
  }

  const hiddenUnconnected = isGrouped
    ? []
    : start.unconnected.filter((key) => !visibleKeys.has(key))
  const selectedSymbol = selectedKey
    ? index.symbolByKey.get(selectedKey)
    : undefined
  const hasLoops = graph.edges.some((e) => e.inLoop)
  const hasCycle = graph.edges.some((e) => e.inCycle)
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
            <div
              role="group"
              aria-label="What to show"
              className="flex flex-wrap gap-2"
            >
              {GRAPH_MODES.map(({ mode, label }) => (
                <Toggle
                  key={mode}
                  isOn={graphMode === mode}
                  onClick={() => onGraphModeChange(mode)}
                >
                  {label}
                </Toggle>
              ))}
              {folders.length > 1 && cycleChoice === null && (
                <Toggle
                  isOn={isGrouped}
                  onClick={() => onGroupedChange(!isGrouped)}
                >
                  Group by folder
                </Toggle>
              )}
              {cycles.length > 0 && (
                <CycleSelect
                  cycles={cycles}
                  graphMode={graphMode}
                  choice={cycleChoice}
                  onChange={onCycleChange}
                />
              )}
            </div>
          )}
          <span className="text-canvas-muted tabular-nums">
            {matches && `${pluralize(matches.size, "match", "matches")} · `}
            {isGrouped
              ? `${graph.hiddenFolders > 0 ? `Showing the ${folders.length - graph.hiddenFolders} largest of ` : ""}${pluralize(folders.length, "folder")}, ${openFolders.size} open`
              : graphCount(
                  graph.nodes.length,
                  start,
                  focusKey,
                  mode.unit,
                  cycleChoice !== null
                )}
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
          ) : cycleChoice !== null ? (
            `Only the ${mode.unit} in ${cycleChoice === "all" ? "a cycle" : "this cycle"}. Follow the orange arrows and you come back to where you started.`
          ) : isGrouped ? (
            `Each box is a folder. An arrow means something in one folder ${MODE_VERBS[graphMode]} something in the other.`
          ) : (
            mode.help
          )}{" "}
          {isGrouped
            ? "Double-click a box to open or close it. Click for details, drag to move."
            : "Click a circle for details, double-click to add its neighbours, drag to move it."}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-canvas-hairline px-4 py-2.5 text-xs text-canvas-muted">
        {isGrouped && (
          <span className="flex items-center gap-1.5">
            <span className="size-3 shrink-0 border border-dashed border-[#9a9aa3]" />
            <span className="text-canvas-ink">Folder</span>
          </span>
        )}
        {isGrouped && openFolders.size < folders.length && (
          <Toggle
            isOn={false}
            onClick={() => {
              const next = folders
                .filter((f) => !openFolders.has(f.id))
                .slice(0, OPEN_ALL_LIMIT)
              setOpenFolders(
                (open) => new Set([...open, ...next.map((f) => f.id)])
              )
              setSelectedKey(null)
            }}
          >
            {folders.length - openFolders.size > OPEN_ALL_LIMIT
              ? `Open ${OPEN_ALL_LIMIT} largest`
              : "Open all"}
          </Toggle>
        )}
        {openFolders.size > 0 && (
          <Toggle isOn={false} onClick={() => setOpenFolders(new Set())}>
            Close all
          </Toggle>
        )}
        {graph.groups.length > 0 && (
          <span>{focusKey ? "Type" : mode.colors}:</span>
        )}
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
        {hasCycle && (
          <span className="flex items-center gap-1.5">
            <span className="w-5 border-t-[3px] border-canvas-accent" /> part of
            a cycle
          </span>
        )}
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

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_270px] min-[1600px]:grid-cols-[minmax(0,1fr)_320px] min-[1920px]:grid-cols-[minmax(0,1fr)_360px]">
        <div
          className={`relative overflow-hidden ${isFullscreen ? "min-h-[50vh]" : "h-[440px] lg:h-[720px] min-[1600px]:h-[clamp(720px,74vh,980px)]"}`}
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
                  setOpenFolders(new Set())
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
          folder={graph.nodes.find((n) => n.folder && n.id === selectedKey)}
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

/** More folders opened at once are too small to read. */
const OPEN_ALL_LIMIT = 5

function graphCount(
  shown: number,
  start: { keys: string[]; total: number },
  focusKey: string | null,
  unit: string,
  isCycles: boolean
): string {
  if (start.keys.length === start.total || shown > start.keys.length) {
    return focusKey || shown > start.keys.length
      ? pluralize(shown, "node")
      : `${shown} ${unit}`
  }
  if (isCycles) {
    return `Showing ${shown} of ${start.total.toLocaleString()} ${unit} in cycles`
  }
  return focusKey
    ? `Showing ${shown - 1} of ${start.total - 1} connected symbols`
    : `Showing the ${shown} most connected of ${start.total.toLocaleString()} ${unit}`
}

const CYCLE_GROUPS: { graph: CycleGraph; label: string }[] = [
  { graph: "import", label: "Files that import each other" },
  { graph: "call", label: "Functions that call each other" },
]

/** Narrows the graph to all cycles of a kind, or to one. */
function CycleSelect({
  cycles,
  graphMode,
  choice,
  onChange,
}: {
  cycles: Cycle[]
  graphMode: GraphMode
  choice: CycleChoice | null
  onChange: (graph: CycleGraph | null, choice: CycleChoice | null) => void
}) {
  const value = choice === "all" ? `all-${graphMode}` : String(choice ?? "")
  return (
    <select
      aria-label="Show cycles"
      value={value}
      onChange={(e) => {
        const picked = e.target.value
        const group = CYCLE_GROUPS.find((g) => picked === `all-${g.graph}`)
        const cycle = cycles.find((c) => String(c.id) === picked)
        if (group) onChange(group.graph, "all")
        else if (cycle) onChange(cycle.graph, cycle.id)
        else onChange(null, null)
      }}
      className={`max-w-64 cursor-pointer border bg-canvas-panel px-2.5 py-1 text-sm ${
        choice === null
          ? "border-canvas-hairline text-canvas-muted hover:text-canvas-ink"
          : "border-canvas-accent/60 text-canvas-ink"
      }`}
    >
      <option value="">
        {choice === null
          ? `Show only cycles (${cycles.length})`
          : "Show the whole graph"}
      </option>
      {CYCLE_GROUPS.map(({ graph, label }) => {
        const inGroup = cycles.filter((c) => c.graph === graph)
        if (inGroup.length === 0) return null
        return (
          <optgroup key={graph} label={label}>
            <option value={`all-${graph}`}>
              All {pluralize(inGroup.length, "cycle")}
            </option>
            {inGroup.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </optgroup>
        )
      })}
    </select>
  )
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
