import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from "react"
import cytoscape, { type Core, type StylesheetJson } from "cytoscape"
import fcose from "cytoscape-fcose"
import { pluralize } from "@/utils/format"
import type { GraphEdge, GraphNode } from "./graphModel"
import { symbolLocation } from "./runIndex"

cytoscape.use(fcose)

export interface GraphCanvasHandle {
  zoomBy: (factor: number) => void
  fit: () => void
}

interface GraphCanvasProps {
  ref: Ref<GraphCanvasHandle>
  nodes: GraphNode[]
  edges: GraphEdge[]
  selectedKey: string | null
  /** Nodes to keep bright while searching; null when not searching. */
  matches: Set<string> | null
  /** Plain scrolling zooms. Otherwise it scrolls the page and Ctrl + scroll zooms. */
  wheelZooms: boolean
  onSelect: (key: string | null) => void
  onExpand: (key: string) => void
}

const FIT_PADDING = 16
const MAX_FIT_ZOOM = 1.1

function canvasStyle(): StylesheetJson {
  const css = getComputedStyle(document.documentElement)
  const token = (name: string) => css.getPropertyValue(name).trim()
  const font = "Space Grotesk Variable, sans-serif"
  return [
    {
      selector: "node",
      style: {
        width: "data(size)",
        height: "data(size)",
        "background-color": "data(color)",
        "border-width": 2,
        "border-color": "data(border)",
        label: "data(label)",
        color: "data(ink)",
        "font-family": font,
        "font-size": 16,
        "font-weight": 500,
        "line-height": 1.05,
        "text-wrap": "wrap",
        "text-max-width": "200px",
        "text-valign": "center",
        "text-halign": "center",
        "overlay-opacity": 0,
      },
    },
    {
      selector: "edge",
      style: {
        width: 1.5,
        "line-color": "#6b6b74",
        "target-arrow-color": "#6b6b74",
        "target-arrow-shape": "triangle",
        "arrow-scale": 1.1,
        "curve-style": "bezier",
        "control-point-step-size": 50,
        label: "data(label)",
        color: token("--canvas-muted"),
        "font-family": font,
        "font-size": 12,
        // Too small to read is only clutter: shown when zoomed in or on hover.
        "min-zoomed-font-size": 10,
        "text-rotation": "autorotate",
        "text-background-color": token("--canvas-bg"),
        "text-background-opacity": 1,
        "text-background-padding": "2px",
        "overlay-opacity": 0,
      },
    },
    { selector: "edge[?inLoop]", style: { width: 4 } },
    { selector: "edge[?isDeferred]", style: { "line-style": "dashed" } },
    { selector: ".faded", style: { opacity: 0.15 } },
    {
      selector: "edge.near",
      style: {
        "line-color": token("--canvas-ink"),
        "target-arrow-color": token("--canvas-ink"),
        color: token("--canvas-ink"),
        "font-size": 14,
        "min-zoomed-font-size": 0,
        "z-index": 10,
      },
    },
    {
      // After `.near`, so a cycle keeps its colour while one of its nodes is selected.
      selector: "edge[?inCycle]",
      style: {
        width: 3,
        "line-color": token("--canvas-accent"),
        "target-arrow-color": token("--canvas-accent"),
        "z-index": 5,
      },
    },
    {
      selector: "node.selected",
      // A ring with a gap, so it shows around nodes of any colour.
      style: {
        "outline-width": 3,
        "outline-offset": 4,
        "outline-color": token("--canvas-ink"),
      },
    },
  ]
}

/**
 * Draw every element as shapes and text, straight at the current zoom. Cytoscape normally
 * stretches pictures of the elements to the zoom level, which leaves the names blurry at most
 * levels. That saves time on graphs of thousands of nodes; these have a few dozen.
 */
function drawSharp(cy: Core) {
  type Draw = (context: unknown, elements: Iterable<unknown>) => void
  type IsReadable = (element: cytoscape.SingularElementArgument) => boolean
  const renderer = (
    cy as unknown as {
      renderer: () => {
        drawElement?: (
          context: unknown,
          element: unknown,
          offset: null,
          showLabel: null
        ) => void
        drawLayeredElements?: Draw
        drawCachedElements?: Draw
        eleTextBiggerThanMin?: IsReadable
      }
    }
  ).renderer()
  // Not public API: without it, the normal drawing stays.
  if (!renderer.drawElement) return
  const draw: Draw = (context, elements) => {
    // `showLabel: null` leaves out labels below their `min-zoomed-font-size`.
    for (const element of elements) {
      renderer.drawElement!(context, element, null, null)
    }
  }
  renderer.drawLayeredElements = draw
  renderer.drawCachedElements = draw
  // The original rounds the zoom to the size of those pictures, so it hides labels too late.
  renderer.eleTextBiggerThanMin = (element) =>
    parseFloat(element.style("font-size")) * cy.zoom() >=
    parseFloat(element.style("min-zoomed-font-size"))
}

/** Run `layout` with repeatable random numbers, so the same graph always looks the same. */
function withFixedRandom(layout: () => void) {
  const original = Math.random
  let state = 1
  // fcose has no seed option. The layout is synchronous, so nothing else sees this.
  Math.random = () => (state = (state * 16807) % 2147483647) / 2147483647
  try {
    layout()
  } finally {
    Math.random = original
  }
}

/** Arrange the nodes, and slide them to their new places when `animate` is set. */
function runLayout(cy: Core, animate: boolean) {
  const before = new Map(cy.nodes().map((n) => [n.id(), { ...n.position() }]))
  const options = {
    name: "fcose",
    // When expanding, start from the current picture instead of a new one.
    randomize: !animate,
    quality: "proof",
    animate: false,
    fit: false,
    idealEdgeLength: 90,
    nodeRepulsion: 9000,
    gravity: 0.6,
  } as cytoscape.LayoutOptions
  withFixedRandom(() => cy.layout(options).run())
  separateNodes(cy)
  gatherComponents(cy)
  fitGraph(cy)

  if (!animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return
  cy.nodes().forEach((node) => {
    const position = { ...node.position() }
    node.position(before.get(node.id())!)
    node.animate({ position }, { duration: 300 })
  })
}

const NODE_GAP = 46

/** The force layout can leave circles overlapping: push those pairs apart. */
function separateNodes(cy: Core) {
  const circles = cy.nodes().map((node) => ({
    node,
    ...node.position(),
    radius: node.width() / 2,
  }))
  for (let round = 0; round < 200; round++) {
    let hasMoved = false
    circles.forEach((a, i) => {
      for (const b of circles.slice(i + 1)) {
        const dx = b.x - a.x || 0.1
        const dy = b.y - a.y
        const distance = Math.hypot(dx, dy)
        const overlap = a.radius + b.radius + NODE_GAP - distance
        if (overlap <= 0.5) continue
        const shift = overlap / 2 / distance
        a.x -= dx * shift
        a.y -= dy * shift
        b.x += dx * shift
        b.y += dy * shift
        hasMoved = true
      }
    })
    if (!hasMoved) break
  }
  for (const { node, x, y } of circles) node.position({ x, y })
}

/** Unlinked parts of the graph drift apart, which shrinks everything: move them closer. */
function gatherComponents(cy: Core) {
  const gap = NODE_GAP * 1.25
  const boxes = cy
    .elements()
    .components()
    .map((part) => ({
      nodes: part.nodes(),
      ...part.nodes().boundingBox({ includeLabels: false }),
    }))
    .sort((a, b) => b.nodes.length - a.nodes.length)
  const [largest, ...others] = boxes
  const placed = [largest]
  for (const box of others) {
    // Toward the middle of the largest part, one axis at a time, until something is in the way.
    for (let step = 0; step < 400; step++) {
      let hasMoved = false
      for (const [low, high] of [
        ["x1", "x2"],
        ["y1", "y2"],
      ] as const) {
        const distance =
          (largest[low] + largest[high] - box[low] - box[high]) / 2
        const move = Math.sign(distance) * Math.min(10, Math.abs(distance))
        box[low] += move
        box[high] += move
        const isBlocked = placed.some(
          (other) =>
            box.x1 < other.x2 + gap &&
            box.x2 > other.x1 - gap &&
            box.y1 < other.y2 + gap &&
            box.y2 > other.y1 - gap
        )
        if (isBlocked) {
          box[low] -= move
          box[high] -= move
        } else if (Math.abs(move) > 1) {
          box.nodes.shift(low === "x1" ? "x" : "y", move)
          hasMoved = true
        }
      }
      if (!hasMoved) break
    }
    placed.push(box)
  }
}

function fitGraph(cy: Core) {
  if (cy.destroyed() || cy.nodes().empty()) return
  cy.fit(undefined, FIT_PADDING)
  if (cy.zoom() > MAX_FIT_ZOOM) {
    cy.zoom(MAX_FIT_ZOOM)
    cy.center()
  }
}

/** Start new nodes beside a neighbour that is already drawn. */
function placeNewNodes(cy: Core, added: string[]) {
  added.forEach((id, i) => {
    const node = cy.getElementById(id)
    // A spiral, so they do not start on top of each other.
    const angle = i * 2.4
    const radius = 90 * Math.sqrt(i + 1)
    const near = node
      .neighborhood()
      .nodes()
      .filter((n) => !added.includes(n.id()))
    const origin = near.nonempty() ? near[0].position() : { x: 0, y: 0 }
    node.position({
      x: origin.x + radius * Math.cos(angle),
      y: origin.y + radius * Math.sin(angle),
    })
  })
}

export function GraphCanvas({
  ref,
  nodes,
  edges,
  selectedKey,
  matches,
  wheelZooms,
  onSelect,
  onExpand,
}: GraphCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const cyRef = useRef<Core | null>(null)
  const handlers = useRef({ onSelect, onExpand })
  const [hoveredKey, setHoveredKey] = useState<string | null>(null)

  useEffect(() => {
    handlers.current = { onSelect, onExpand }
  })

  useEffect(() => {
    const container = containerRef.current!
    const cy = cytoscape({
      container,
      style: canvasStyle(),
      minZoom: 0.15,
      maxZoom: 3,
      autounselectify: true,
      boxSelectionEnabled: false,
    })
    cyRef.current = cy
    drawSharp(cy)
    // The first drawing can happen before the font has loaded.
    void document.fonts.ready.then(() => {
      if (!cy.destroyed()) cy.style(canvasStyle())
    })
    cy.on("tap", (e) => {
      handlers.current.onSelect(e.target === cy ? null : idOfNode(e.target))
    })
    cy.on("dbltap", "node", (e) => {
      handlers.current.onExpand(e.target.id())
    })
    cy.on("mouseover", "node", (e) => {
      setHoveredKey(e.target.id())
      container.style.cursor = "pointer"
    })
    cy.on("mouseout", "node", () => {
      setHoveredKey(null)
      container.style.cursor = ""
    })

    const resizeObserver = new ResizeObserver(() => {
      cy.resize()
      fitGraph(cy)
    })
    resizeObserver.observe(container)
    return () => {
      resizeObserver.disconnect()
      cy.destroy()
      cyRef.current = null
    }
  }, [])

  // Update the drawing in place, so expanding keeps the nodes where they are.
  useEffect(() => {
    const cy = cyRef.current!
    const wanted = new Set([...nodes, ...edges].map((e) => e.id))
    const isFirstDraw = cy.nodes().empty()
    const added: string[] = []
    cy.batch(() => {
      cy.elements()
        .filter((el) => !wanted.has(el.id()))
        .remove()
      for (const node of nodes) {
        const data = {
          id: node.id,
          label: node.label,
          color: node.color,
          ink: node.ink,
          border: node.border,
          size: Math.min(132, 98 + 6 * Math.sqrt(node.degree)),
        }
        const existing = cy.getElementById(node.id)
        if (existing.nonempty()) existing.data(data)
        else {
          cy.add({ group: "nodes", data })
          added.push(node.id)
        }
      }
      for (const edge of edges) {
        if (cy.getElementById(edge.id).empty()) {
          cy.add({ group: "edges", data: { ...edge } })
        }
      }
    })
    if (added.length > 0) {
      if (!isFirstDraw) placeNewNodes(cy, added)
      runLayout(cy, !isFirstDraw)
    }
  }, [nodes, edges])

  // Bring one node and its relationships forward, or the search matches.
  const activeKey = hoveredKey ?? selectedKey
  useEffect(() => {
    const cy = cyRef.current!
    cy.batch(() => {
      cy.elements().removeClass("faded near selected")
      if (selectedKey) cy.getElementById(selectedKey).addClass("selected")
      const active = activeKey ? cy.getElementById(activeKey) : cy.collection()
      if (active.nonempty()) {
        const near = active.closedNeighborhood()
        cy.elements().not(near).addClass("faded")
        near.edges().addClass("near")
      } else if (matches) {
        cy.nodes()
          .filter((n) => !matches.has(n.id()))
          .addClass("faded")
        cy.edges().addClass("faded")
      }
    })
  }, [activeKey, selectedKey, matches, nodes, edges])

  useImperativeHandle(ref, () => ({
    zoomBy: (factor) => {
      const cy = cyRef.current
      cy?.zoom({
        level: cy.zoom() * factor,
        renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 },
      })
    },
    fit: () => {
      if (cyRef.current) fitGraph(cyRef.current)
    },
  }))

  const hovered = nodes.find((n) => n.id === hoveredKey)
  return (
    <div
      className="absolute inset-0"
      onWheelCapture={(e) => {
        // Keeps the event from Cytoscape, so the page scrolls as usual.
        if (!wheelZooms && !e.ctrlKey && !e.metaKey) e.stopPropagation()
      }}
    >
      <div
        ref={containerRef}
        role="img"
        aria-label={`Graph of ${pluralize(nodes.length, "node")} and ${pluralize(edges.length, "relationship")}. The node list beside it has the same content.`}
        className="size-full"
      />
      {hovered && (
        <div className="pointer-events-none absolute top-3 left-3 max-w-72 border border-canvas-hairline bg-canvas-panel px-3 py-2 text-xs text-canvas-muted">
          <p className="font-mono break-all text-canvas-ink">{hovered.id}</p>
          <p className="font-mono break-all">
            {hovered.symbol.kind} · {symbolLocation(hovered.symbol)}
          </p>
          <p>
            {pluralize(hovered.degree, "relationship")} shown · double-click to
            expand
          </p>
        </div>
      )}
    </div>
  )
}

function idOfNode(target: cytoscape.SingularElementReturnValue): string | null {
  return target.isNode() ? target.id() : null
}
