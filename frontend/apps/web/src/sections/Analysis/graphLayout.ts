import type { AnalysisRunDetails, RunSymbol } from "@/api/projects"

export interface GraphNode {
  id: string
  label: string
  fullKey: string
  x: number
  y: number
  textAnchor: "start" | "end"
  labelX: number
  kind: RunSymbol["kind"]
  data: RunSymbol
}

export interface GraphEdge {
  source: GraphNode
  target: GraphNode
  kind: "calls" | "imports" | "inherits"
}

export interface BuiltGraph {
  nodes: GraphNode[]
  edges: GraphEdge[]
  totalAvailable: number
  isCapped: boolean
}

export const CALL_GRAPH_LIMIT = 30
export const GRAPH_VIEWBOX_WIDTH = 880
export const GRAPH_VIEWBOX_HEIGHT = 540

export function truncateLabel(label: string, maxLen = 22): string {
  if (label.length <= maxLen) return label
  return `${label.slice(0, maxLen - 1)}…`
}

export function buildCircularGraph(
  run: AnalysisRunDetails | null,
  mode: "import" | "call"
): BuiltGraph {
  if (!run) {
    return { nodes: [], edges: [], totalAvailable: 0, isCapped: false }
  }

  const allSymbols =
    mode === "import"
      ? run.symbols.filter((s) => s.kind === "module")
      : run.symbols.filter((s) => s.kind === "function" || s.kind === "method")

  const totalAvailable = allSymbols.length
  const selectedSymbols =
    mode === "call" ? allSymbols.slice(0, CALL_GRAPH_LIMIT) : allSymbols
  const isCapped = selectedSymbols.length < totalAvailable

  const relevantKeys = new Set(selectedSymbols.map((s) => s.stable_key))
  const edgeKind = mode === "import" ? "imports" : "calls"

  const rawEdges = run.edges.filter(
    (e) =>
      e.kind === edgeKind &&
      e.target &&
      relevantKeys.has(e.target) &&
      relevantKeys.has(e.source)
  )

  const cx = GRAPH_VIEWBOX_WIDTH / 2
  const cy = GRAPH_VIEWBOX_HEIGHT / 2
  const radius = 195
  const n = selectedSymbols.length

  const nodes: GraphNode[] = selectedSymbols.map((sym, idx) => {
    const angle = n > 0 ? (2 * Math.PI * idx) / n : 0
    const cos = Math.cos(angle)
    const x = cx + radius * cos
    const y = cy + radius * Math.sin(angle)
    const onLeft = cos < -0.1
    return {
      id: sym.stable_key,
      label: truncateLabel(sym.name),
      fullKey: sym.stable_key,
      x,
      y,
      textAnchor: onLeft ? "end" : "start",
      labelX: onLeft ? -13 : 13,
      kind: sym.kind,
      data: sym,
    }
  })

  const nodeMap = new Map(nodes.map((node) => [node.id, node]))
  const edges: GraphEdge[] = []
  for (const edge of rawEdges) {
    const source = nodeMap.get(edge.source)
    const target = edge.target ? nodeMap.get(edge.target) : undefined
    if (source && target) {
      edges.push({ source, target, kind: edge.kind })
    }
  }

  return { nodes, edges, totalAvailable, isCapped }
}
