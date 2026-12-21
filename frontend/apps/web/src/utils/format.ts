export function formatBytes(bytes: number | null): string | null {
  if (!bytes || bytes <= 0) return null
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

export function formatRepoDisplay(url: string): string {
  return url.replace(/^https?:\/\//i, "").replace(/\/+$/, "")
}

export function sanitizeFilename(name: string): string {
  const cleaned = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
  return cleaned || "project"
}

export function formatRelativeTime(isoString?: string | null): string {
  if (!isoString) return "recently"
  try {
    const date = new Date(isoString)
    const now = new Date()
    const diffSecs = Math.max(
      0,
      Math.floor((now.getTime() - date.getTime()) / 1000)
    )
    if (diffSecs < 60) return "just now"
    if (diffSecs < 3600) {
      const mins = Math.floor(diffSecs / 60)
      return `${mins} min${mins > 1 ? "s" : ""} ago`
    }
    if (diffSecs < 86400) {
      const hours = Math.floor(diffSecs / 3600)
      return `${hours} hour${hours > 1 ? "s" : ""} ago`
    }
    const days = Math.floor(diffSecs / 86400)
    return days === 1 ? "yesterday" : `${days} days ago`
  } catch {
    return "recently"
  }
}

export function formatTriggerLabel(trigger?: string | null): string {
  if (trigger === "github_actions") return "GitHub Actions"
  if (trigger === "refresh") return "Refresh"
  return "Manual"
}

const FINDING_TYPE_LABELS: Record<string, string> = {
  import_cycle: "Import cycle",
  call_cycle: "Call cycle",
  recursion: "Direct recursion",
  indirect_recursion: "Indirect recursion",
  dead_code: "Dead code",
  unused_import: "Unused import",
  missing_import: "Missing import",
  long_file: "Long file",
  parse_error: "Parse error",
  nested_loop: "Nested loop",
  call_in_loop: "Call in loop",
  high_complexity: "High complexity",
}

export function pluralize(
  count: number,
  word: string,
  plural = `${word}s`
): string {
  return `${count.toLocaleString()} ${count === 1 ? word : plural}`
}

export function formatFindingType(type: string): string {
  if (FINDING_TYPE_LABELS[type]) {
    return FINDING_TYPE_LABELS[type]
  }
  const spaced = type.replace(/[_-]+/g, " ").trim()
  return spaced ? spaced[0].toUpperCase() + spaced.slice(1) : type
}
