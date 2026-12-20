import { useState } from "react"
import { landingContent } from "@/config/content/landing"

interface GraphNode {
  id: string
  label: string
  role: string
  x: number
  y: number
  entry?: boolean
}

interface GraphEdge {
  from: string
  to: string
  label: string
  cycle?: boolean
}

const NODES: GraphNode[] = [
  { id: "router", label: "api/router.py", role: "entry", x: 112, y: 84, entry: true },
  { id: "auth", label: "services/auth.py", role: "service", x: 356, y: 120 },
  { id: "user", label: "models/user.py", role: "model", x: 132, y: 248 },
  { id: "db", label: "database.py", role: "storage", x: 356, y: 280 },
]

const EDGES: GraphEdge[] = [
  { from: "router", to: "auth", label: "imports" },
  { from: "router", to: "user", label: "imports" },
  { from: "auth", to: "user", label: "calls", cycle: true },
  { from: "user", to: "auth", label: "cycle", cycle: true },
  { from: "auth", to: "db", label: "imports" },
  { from: "user", to: "db", label: "imports" },
]

function pathBetween(a: GraphNode, b: GraphNode, curveOffset = 0): string {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy) || 1
  const nx = -dy / len
  const ny = dx / len
  const cx = (a.x + b.x) / 2 + nx * curveOffset
  const cy = (a.y + b.y) / 2 + ny * curveOffset
  return `M ${a.x} ${a.y} Q ${cx} ${cy} ${b.x} ${b.y}`
}

export function HeroGraph() {
  const { graph } = landingContent.hero
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const nodeMap = new Map(NODES.map((n) => [n.id, n]))

  return (
    <figure className="overflow-hidden rounded-[3px] border border-hairline bg-surface-white">
      <div className="flex items-center justify-between border-b border-hairline px-4 py-3">
        <span className="inline-flex items-center gap-2 font-mono text-xs text-ink">
          <span className="size-1.5 bg-gold" aria-hidden="true" />
          {graph.headerTag}
        </span>
        <span className="font-mono text-xs text-muted-foreground">
          dependency preview
        </span>
      </div>

      <div className="bg-paper-grid relative px-2 py-4">
        <svg
          viewBox="0 0 468 352"
          className="h-auto w-full"
          role="img"
          aria-label="Example Python module dependency graph showing a circular dependency between services/auth.py and models/user.py"
        >
          <defs>
            <marker
              id="hero-arrow"
              viewBox="0 0 10 10"
              refX="22"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path
                d="M 0 1.5 L 8 5 L 0 8.5 z"
                fill="var(--editorial-hairline-strong)"
              />
            </marker>
            <marker
              id="hero-arrow-accent"
              viewBox="0 0 10 10"
              refX="22"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path
                d="M 0 1.5 L 8 5 L 0 8.5 z"
                fill="var(--editorial-accent)"
              />
            </marker>
          </defs>

          {EDGES.map((edge) => {
            const from = nodeMap.get(edge.from)
            const to = nodeMap.get(edge.to)
            if (!from || !to) return null
            const isConnected =
              hoveredId !== null &&
              (edge.from === hoveredId || edge.to === hoveredId)
            const isHighlighted = edge.cycle || isConnected
            const isDimmed = hoveredId !== null && !isConnected
            const curve = edge.cycle ? (edge.from === "auth" ? -26 : 26) : 0
            return (
              <path
                key={`${edge.from}-${edge.to}`}
                d={pathBetween(from, to, curve)}
                fill="none"
                stroke={
                  isHighlighted
                    ? "var(--editorial-accent)"
                    : "var(--editorial-hairline-strong)"
                }
                strokeWidth={isHighlighted ? 1.7 : 1.25}
                strokeDasharray={edge.cycle ? "5 4" : undefined}
                opacity={isDimmed ? 0.25 : 1}
                markerEnd={
                  isHighlighted
                    ? "url(#hero-arrow-accent)"
                    : "url(#hero-arrow)"
                }
                className="transition-opacity duration-150"
              />
            )
          })}

          {NODES.map((node) => {
            const isActive = hoveredId === node.id
            const isNeighbor =
              hoveredId !== null &&
              EDGES.some(
                (e) =>
                  (e.from === hoveredId && e.to === node.id) ||
                  (e.to === hoveredId && e.from === node.id)
              )
            const isDimmed = hoveredId !== null && !isActive && !isNeighbor
            const boxWidth = node.label.length * 7.6 + 24

            return (
              <g
                key={node.id}
                transform={`translate(${node.x}, ${node.y})`}
                onMouseEnter={() => setHoveredId(node.id)}
                onMouseLeave={() => setHoveredId(null)}
                onFocus={() => setHoveredId(node.id)}
                onBlur={() => setHoveredId(null)}
                tabIndex={0}
                role="button"
                aria-label={`${node.label} (${node.role})`}
                opacity={isDimmed ? 0.35 : 1}
                className="cursor-pointer transition-opacity duration-150 outline-none"
              >
                <rect
                  x={-boxWidth / 2}
                  y={-20}
                  width={boxWidth}
                  height={40}
                  rx={2}
                  fill="var(--surface)"
                  stroke={
                    isActive
                      ? "var(--editorial-accent)"
                      : node.entry
                        ? "var(--editorial-gold)"
                        : "var(--editorial-hairline-strong)"
                  }
                  strokeWidth={isActive ? 1.75 : 1.2}
                />
                <rect
                  x={-boxWidth / 2 + 10}
                  y={-3}
                  width={6}
                  height={6}
                  fill={
                    node.entry
                      ? "var(--editorial-gold)"
                      : isActive
                        ? "var(--editorial-accent)"
                        : "var(--editorial-ink)"
                  }
                />
                <text
                  x={-boxWidth / 2 + 23}
                  y={4}
                  fill="var(--editorial-ink)"
                  fontSize="11.5"
                  fontFamily="var(--font-mono)"
                >
                  {node.label}
                </text>
              </g>
            )
          })}
        </svg>
      </div>

      <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline bg-surface-container-low px-4 py-2.5 font-mono text-xs text-muted-foreground">
        <span>{graph.modulesMeta}</span>
        <span className="inline-flex items-center gap-1.5 text-accent">
          <span className="size-1.5 bg-accent" aria-hidden="true" />1 cycle
          highlighted
        </span>
      </figcaption>
    </figure>
  )
}
