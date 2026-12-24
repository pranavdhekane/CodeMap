import { apiBaseUrl } from "./config"
import { getStoredToken } from "./auth"
import { isLocalMode } from "@/config/mode"
import { formatRelativeTime } from "@/utils/format"
import type { UiProject } from "@/config/content/dashboard"

export { formatRelativeTime }

const DEFAULT_ALGORITHM = "basic_algo_3"

export interface ProjectRun {
  run_id: number
  project_id?: number
  status: string
  scanned_at: string
  commit_hash?: string | null
  branch?: string | null
  trigger_source?: string
  git_ref?: string | null
  event_name?: string | null
  files_count: number
  modules_count: number
  symbols_count: number
  edges_count: number
  cycles_count: number
  cycle_note?: string | null
}

export interface FailedRunSummary {
  run_id: number
  scanned_at: string
  branch?: string | null
  trigger_source?: string | null
}

export interface ProjectItem {
  project_id: number
  name: string
  description?: string | null
  repo_url?: string | null
  default_branch?: string | null
  runs_count?: number
  branches?: string[]
  last_failed_run?: FailedRunSummary | null
  latest_run?: ProjectRun | null
}

export interface ApiKeyItem {
  api_key_id: number
  user_id: string
  name: string
  key_prefix: string
  project_id?: number | null
  created_at: string
  last_used_at?: string | null
  expires_at?: string | null
  revoked_at?: string | null
}

export interface CreatedApiKeyItem extends ApiKeyItem {
  api_key: string
}

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = {}
  const token = getStoredToken()
  if (token) {
    headers["Authorization"] = `Bearer ${token}`
  } else if (isLocalMode()) {
    headers["Authorization"] = "Bearer local-token"
  }
  return headers
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const errorBody = (await res.json().catch(() => null)) as { detail?: string } | null
    throw new Error(errorBody?.detail ?? `Request failed with status ${res.status}`)
  }
  return res.json() as Promise<T>
}

export async function fetchProjects(): Promise<ProjectItem[]> {
  const res = await fetch(`${apiBaseUrl}/projects`, {
    method: "GET",
    headers: authHeaders(),
  })
  const data = await handleResponse<{ projects: ProjectItem[] }>(res)
  return data.projects || []
}

export async function fetchProject(projectId: number): Promise<ProjectItem> {
  const res = await fetch(`${apiBaseUrl}/projects/${projectId}`, {
    method: "GET",
    headers: authHeaders(),
  })
  return handleResponse<ProjectItem>(res)
}

export async function fetchProjectRuns(projectId: number): Promise<ProjectRun[]> {
  const res = await fetch(`${apiBaseUrl}/projects/${projectId}/runs`, {
    method: "GET",
    headers: authHeaders(),
  })
  const data = await handleResponse<{ runs: ProjectRun[] }>(res)
  return data.runs || []
}

export async function fetchBackendMode(): Promise<"local" | "cloud" | null> {
  try {
    const res = await fetch(`${apiBaseUrl}/health`, { method: "GET" })
    if (!res.ok) return null
    const data = (await res.json()) as { run_local?: boolean }
    if (typeof data.run_local === "boolean") {
      return data.run_local ? "local" : "cloud"
    }
    return null
  } catch {
    return null
  }
}

export async function refreshProject(
  projectId: number,
  options?: {
    branch?: string
    algorithm?: string
  }
): Promise<ProjectItem> {
  const res = await fetch(`${apiBaseUrl}/projects/${projectId}/refresh`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
    },
    body: JSON.stringify({
      branch: options?.branch?.trim() || undefined,
      algorithm: options?.algorithm || DEFAULT_ALGORITHM,
    }),
  })
  return handleResponse<ProjectItem>(res)
}

export async function fetchApiKeys(): Promise<ApiKeyItem[]> {
  const res = await fetch(`${apiBaseUrl}/keys`, {
    method: "GET",
    headers: authHeaders(),
  })
  const data = await handleResponse<{ keys: ApiKeyItem[] }>(res)
  return data.keys || []
}

export async function createApiKey(
  name: string,
  projectId?: number | null
): Promise<CreatedApiKeyItem> {
  const res = await fetch(`${apiBaseUrl}/keys`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
    },
    body: JSON.stringify({
      name: name.trim(),
      project_id: projectId ?? null,
    }),
  })
  return handleResponse<CreatedApiKeyItem>(res)
}

export async function revokeApiKey(apiKeyId: number): Promise<void> {
  const res = await fetch(`${apiBaseUrl}/keys/${apiKeyId}`, {
    method: "DELETE",
    headers: authHeaders(),
  })
  if (!res.ok) {
    const errorBody = (await res.json().catch(() => null)) as { detail?: string } | null
    throw new Error(errorBody?.detail ?? `Failed to revoke API key ${apiKeyId}`)
  }
}

export async function uploadProjectZip(
  file: File,
  name?: string,
  description?: string,
  algorithm = DEFAULT_ALGORITHM
): Promise<ProjectItem> {
  const formData = new FormData()
  formData.append("file", file)
  if (name?.trim()) {
    formData.append("name", name.trim())
  }
  if (description?.trim()) {
    formData.append("description", description.trim())
  }
  formData.append("algorithm", algorithm)

  const res = await fetch(`${apiBaseUrl}/projects/upload`, {
    method: "POST",
    headers: authHeaders(),
    body: formData,
  })
  return handleResponse<ProjectItem>(res)
}

export async function importGitProject(
  repo: string,
  name?: string,
  description?: string,
  algorithm = DEFAULT_ALGORITHM
): Promise<ProjectItem> {
  const res = await fetch(`${apiBaseUrl}/projects/git`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
    },
    body: JSON.stringify({
      repo: repo.trim(),
      name: name?.trim() || undefined,
      description: description?.trim() || undefined,
      algorithm,
    }),
  })
  return handleResponse<ProjectItem>(res)
}

export async function importLocalProject(
  path: string,
  name?: string,
  description?: string,
  algorithm = DEFAULT_ALGORITHM
): Promise<ProjectItem> {
  const res = await fetch(`${apiBaseUrl}/projects/local`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
    },
    body: JSON.stringify({
      path: path.trim(),
      name: name?.trim() || undefined,
      description: description?.trim() || undefined,
      algorithm,
    }),
  })
  return handleResponse<ProjectItem>(res)
}

export interface ChosenFolder {
  /** Null when the user cancels. */
  path: string | null
  python_files: number
}

/** Opens the system's folder window. Local mode only. */
export async function chooseLocalFolder(): Promise<ChosenFolder> {
  const res = await fetch(`${apiBaseUrl}/local/choose-folder`, {
    method: "POST",
    headers: authHeaders(),
  })
  return handleResponse<ChosenFolder>(res)
}

export async function seedDemoProject(): Promise<ProjectItem> {
  const res = await fetch(`${apiBaseUrl}/projects/seed-demo`, {
    method: "POST",
    headers: authHeaders(),
  })
  return handleResponse<ProjectItem>(res)
}

export async function deleteProject(projectId: number): Promise<void> {
  const res = await fetch(`${apiBaseUrl}/projects/${projectId}`, {
    method: "DELETE",
    headers: authHeaders(),
  })
  if (!res.ok) {
    const errorBody = (await res.json().catch(() => null)) as { detail?: string } | null
    throw new Error(errorBody?.detail ?? `Failed to delete project ${projectId}`)
  }
}

export interface RunFile {
  file_id: number
  path: string
  language: string
  content_hash?: string | null
  parse_error?: string | null
}

export interface SignatureItem {
  role: "parameter" | "return" | "exception"
  name: string
  type?: string | null
  position: number
}

export type EntryPointType =
  | "main-module"
  | "main-block"
  | "main-function"
  | "handler"
  | "exported"
  | "test"

export interface EntryPoint {
  type: EntryPointType
  confidence: RunFinding["certainty"]
  detail: string
  line?: number | null
}

export interface DocStep {
  text: string
  depth: number
  line: number
  /** Project functions and classes used in this step. */
  calls?: string[]
}

/** Plain-language documentation. Text between backticks is code. */
export interface SymbolDoc {
  summary: string
  /** "notes" = written by the authors, "code" = worked out by CodeMap. */
  source: "notes" | "code"
  params?: { name: string; type?: string; optional?: boolean; about?: string }[]
  returns?: string[]
  raises?: { type: string; when?: string }[]
  effects?: string[]
  steps?: DocStep[]
  more_steps?: number
  /** Classes only. */
  attributes?: { name: string; type?: string }[]
  /** Modules only. */
  constants?: string[]
}

export interface SymbolDetails {
  /** Missing on runs made before basic_algo_3. */
  doc?: SymbolDoc
  signature?: string
  is_async?: boolean
  is_package?: boolean
  is_stub?: boolean
  bases?: string[]
  decorators?: string[]
  exported?: boolean
  exports?: string[]
  aliases?: Record<string, string>
  entry_points?: EntryPoint[]
}

export interface RunSymbol {
  stable_key: string
  name: string
  kind: "function" | "class" | "method" | "module"
  file?: string
  parent_key?: string | null
  metrics: Record<string, number>
  signature: SignatureItem[]
  start_line?: number | null
  end_line?: number | null
  docstring?: string | null
  details?: SymbolDetails | null
}

export interface EdgeSite {
  line: number
  name?: string
  loop_depth?: number
  statement?: string
  scope?: string
}

export interface EdgeDetails {
  count: number
  sites: EdgeSite[]
  in_loop?: boolean
  inferred?: boolean
  deferred?: boolean
  typing_only?: boolean
  reason?: string
}

export interface RunEdge {
  source: string
  target: string | null
  kind: "calls" | "imports" | "inherits"
  target_reference?: string | null
  resolution?: string | null
  confidence: number
  line?: number | null
  details?: EdgeDetails | null
}

export interface CycleHop {
  src: string
  dst: string
  line?: number | null
  statement?: string
}

export interface FindingDetails {
  path?: string
  line?: number
  lines?: number[]
  reasons?: string[]
  callers?: string[]
  contains?: string[]
  statement?: string
  hops?: CycleHop[]
}

export interface RunFinding {
  finding_id: number
  type: string
  severity: "high" | "medium" | "low"
  certainty: "certain" | "likely" | "uncertain"
  description: string
  symbols: string[]
  details?: FindingDetails | null
}

export interface FlowRow {
  id: string | null
  depth: number
  repeated?: boolean
  in_loop?: boolean
  more?: number
}

export interface GraphSummary {
  nodes: number
  edges: number
  nodes_in_cycles: number
  max_chain_depth: number
  longest_chain: { length: number; path: string[] } | null
}

export interface RunSummary {
  resolution: {
    calls: number
    resolved: number
    percent: number
    by_status: Record<string, number>
    external_kinds: Record<string, number>
    inferred: number
    unresolved_reasons: Record<string, number>
    reason_help: Record<string, string>
  }
  graphs: { call: GraphSummary; import: GraphSummary }
  warnings: string[]
  notes: string[]
  dossier: {
    flows: { id: string; type: string; reaches: number; calls: FlowRow[] }[]
    architecture: {
      level: number
      groups: {
        name: string
        modules: number
        lines: number
        depends_on: string[]
        used_by: string[]
        in_cycle: boolean
      }[]
    }
    reading_order: { module: string; why: string; summary: string }[]
    foundations: string[]
  }
}

export interface AnalysisRunDetails {
  run_id: number
  project_id: number
  status: string
  commit_hash?: string | null
  branch?: string | null
  trigger_source?: string
  git_ref?: string | null
  event_name?: string | null
  algorithm?: string | null
  algorithm_version?: string | null
  /** Missing on runs made before basic_algo_2. */
  summary?: RunSummary | null
  scanned_at: string
  files: RunFile[]
  symbols: RunSymbol[]
  edges: RunEdge[]
  findings: RunFinding[]
}

export async function fetchAnalysisRun(runId: number): Promise<AnalysisRunDetails> {
  const res = await fetch(`${apiBaseUrl}/runs/${runId}`, {
    method: "GET",
    headers: authHeaders(),
  })
  return handleResponse<AnalysisRunDetails>(res)
}

interface AddedRemoved {
  added: string[]
  removed: string[]
}

export interface RunDiff {
  /** False when the runs used different algorithm versions: only modules and symbols are compared. */
  same_algorithm: boolean
  modules: AddedRemoved
  symbols: AddedRemoved & {
    changed: {
      id: string
      what: "signature" | "body"
      old?: string | null
      new?: string | null
      path?: string
      line?: number | null
    }[]
  }
  call_edges: AddedRemoved
  import_edges: AddedRemoved
  findings: Record<string, { new: string[]; gone: string[] }>
  stats: Record<string, [number | null, number | null]>
}

export async function fetchRunDiff(
  runId: number,
  against?: number
): Promise<{ against: number | null; diff: RunDiff | null }> {
  const query = against ? `?against=${against}` : ""
  const res = await fetch(`${apiBaseUrl}/runs/${runId}/diff${query}`, {
    method: "GET",
    headers: authHeaders(),
  })
  return handleResponse(res)
}

export function projectItemToUi(item: ProjectItem, index: number): UiProject {
  const run = item.latest_run
  const files = run?.files_count ?? 0
  const modules = run?.modules_count ?? files
  const symbols = run?.symbols_count ?? 0
  const edges = run?.edges_count ?? 0
  const cycles = run?.cycles_count ?? 0
  const cycleNote =
    run?.cycle_note ||
    (cycles > 0 ? `${cycles} circular dependencies flagged` : undefined)

  return {
    id: item.project_id,
    name: item.name,
    subtitle: item.description || item.repo_url || undefined,
    repoUrl: item.repo_url ?? undefined,
    defaultBranch: item.default_branch ?? undefined,
    runsCount: item.runs_count ?? (run ? 1 : 0),
    branches: item.branches ?? [],
    hasFailedRefresh: Boolean(item.last_failed_run),
    files,
    modules,
    symbols,
    edges,
    cycles,
    cycleNote,
    lastAnalyzed: formatRelativeTime(run?.scanned_at),
    order: index,
  }
}
