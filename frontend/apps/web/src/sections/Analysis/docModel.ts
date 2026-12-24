import type { RunSymbol } from "@/api/projects"

/** Reading the documentation of a symbol. Shared by the app and the downloadable guide. */

/** First paragraph of a docstring, on one line. */
export function firstParagraph(docstring?: string | null): string {
  const text = (docstring ?? "")
    .trim()
    .split(/\n\s*\n/)[0]
    .replace(/\s+/g, " ")
  return text.length > 200 ? `${text.slice(0, 199).trimEnd()}…` : text
}

/** One line on what a symbol does. Empty on runs made before basic_algo_3 without a docstring. */
export function summaryOf(symbol?: RunSymbol): string {
  return symbol?.details?.doc?.summary ?? firstParagraph(symbol?.docstring)
}

/** The files of a project by folder, both in alphabetical order. "" is the top folder. */
export function byFolder<T extends { path: string }>(
  files: T[]
): [string, T[]][] {
  const folders = new Map<string, T[]>()
  const sorted = [...files].sort((a, b) => a.path.localeCompare(b.path))
  for (const file of sorted) {
    const folder = file.path.split("/").slice(0, -1).join("/")
    const list = folders.get(folder)
    if (list) list.push(file)
    else folders.set(folder, [file])
  }
  return [...folders].sort(([a], [b]) => a.localeCompare(b))
}

/** The direct members of a module or class, in the order they are written. */
export function membersOf(parentKey: string, symbols: RunSymbol[]) {
  return symbols
    .filter((s) => s.parent_key === parentKey && s.kind !== "module")
    .sort((a, b) => (a.start_line ?? 0) - (b.start_line ?? 0))
}

export const FROM_CODE_NOTE =
  "The authors left no notes here. This text was worked out from the name and the code."
