import { apiBaseUrl } from "./config"
import { getStoredToken } from "./auth"
import { isLocalMode } from "@/config/mode"
import { formatRelativeTime } from "@/utils/format"
import type { UiProject } from "@/config/content/dashboard"

export { formatRelativeTime }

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
      algorithm: options?.algorithm || "basic_algo_1",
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
  algorithm = "basic_algo_1"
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
  algorithm = "basic_algo_1"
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
  algorithm = "basic_algo_1"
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
}

export interface SignatureItem {
  role: "parameter" | "return" | "exception"
  name: string
  type?: string | null
  position: number
}

export interface RunSymbol {
  stable_key: string
  name: string
  kind: "function" | "class" | "method" | "module"
  file?: string
  parent_key?: string | null
  metrics: Record<string, number>
  signature: SignatureItem[]
}

export interface RunEdge {
  source: string
  target: string | null
  kind: "calls" | "imports" | "inherits"
  target_reference?: string | null
  resolution?: string | null
  confidence: number
}

export interface RunFinding {
  finding_id: number
  type: string
  severity: "high" | "medium" | "low"
  certainty: "certain" | "likely" | "uncertain"
  description: string
  symbols: string[]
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
