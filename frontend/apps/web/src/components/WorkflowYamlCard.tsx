import { Check, Copy } from "lucide-react"
import { useCopyFeedback } from "@/utils/clipboard"

interface WorkflowYamlCardProps {
  yaml: string
  filename?: string
  className?: string
}

export function WorkflowYamlCard({
  yaml,
  filename = ".github/workflows/codemap.yml",
  className = "",
}: WorkflowYamlCardProps) {
  const { copied, copyError, copy } = useCopyFeedback()

  return (
    <div className={`flex flex-col ${className}`}>
      <div className="flex items-center justify-between border border-b-0 border-canvas-hairline bg-canvas-panel px-3 py-2">
        <span className="font-mono text-xs text-canvas-muted">{filename}</span>
        <button
          type="button"
          onClick={() => void copy(yaml)}
          className="inline-flex cursor-pointer items-center gap-1.5 font-mono text-xs text-canvas-ink hover:text-canvas-accent"
        >
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          {copied ? "Copied" : "Copy YAML"}
        </button>
      </div>
      {copyError && (
        <p className="border border-b-0 border-canvas-hairline bg-canvas-panel px-3 py-1.5 text-xs text-warning">
          {copyError}
        </p>
      )}
      <pre className="flex-1 overflow-x-auto border border-canvas-hairline bg-canvas-bg p-4 font-mono text-xs leading-relaxed text-canvas-ink">
        {yaml}
      </pre>
    </div>
  )
}
