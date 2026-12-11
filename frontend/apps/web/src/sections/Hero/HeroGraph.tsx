import { FileCode, GitBranch, Network } from "lucide-react"
import { landingContent } from "@/config/content/landing"

export function HeroGraph() {
  const { graph } = landingContent.hero
  return (
    <div className="overflow-hidden rounded-xl border border-hairline bg-surface-white">
      <div className="flex items-center justify-between border-b border-hairline px-5 py-4">
        <span className="flex items-center gap-2 text-sm font-semibold">
          <Network className="size-4 text-accent" />
          {graph.headerTag}
        </span>
        <span className="rounded-full bg-surface-container px-2.5 py-1 text-xs text-muted-foreground">
          Example
        </span>
      </div>
      <div className="space-y-3 p-5">
        {graph.nodes.slice(0, 4).map((node, index) => (
          <div
            key={node.id}
            className="flex items-center gap-3 rounded-lg border border-hairline px-4 py-3"
          >
            <FileCode className="size-4 shrink-0 text-accent" />
            <code className="min-w-0 flex-1 truncate text-xs text-ink">
              {node.name}
            </code>
            <span className="text-xs text-muted-foreground">
              {index === 0 ? "Entry point" : "Module"}
            </span>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2 border-t border-hairline bg-surface-container-low px-5 py-3 text-xs text-muted-foreground">
        <GitBranch className="size-4" />
        {graph.modulesMeta}
      </div>
    </div>
  )
}
