import { useEffect, useMemo, useState, type FormEvent } from "react"
import { Check, Copy, KeyRound, Trash2, X } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import { PageShell } from "@/components/PageShell"
import { ConfirmModal } from "@/components/ConfirmModal"
import { ErrorBanner } from "@/components/ErrorBanner"
import { WorkflowYamlCard } from "@/components/WorkflowYamlCard"
import {
  buildWorkflowYaml,
  isLoopbackUrl,
  resolveCiEndpointUrl,
} from "@/utils/ciWorkflow"
import { useCopyFeedback } from "@/utils/clipboard"
import {
  createApiKey,
  fetchApiKeys,
  fetchProjects,
  formatRelativeTime,
  revokeApiKey,
  type ApiKeyItem,
  type ProjectItem,
} from "@/api/projects"

interface IntegrationsPageProps {
  initialProjectId?: number | null
  onNavigateLanding?: () => void
  onNavigateDashboard?: () => void
  onNavigateDocs?: () => void
  onSignOut?: () => void
}

export function IntegrationsPage({
  initialProjectId = null,
  onNavigateLanding,
  onNavigateDashboard,
  onNavigateDocs,
  onSignOut,
}: IntegrationsPageProps) {
  const [keys, setKeys] = useState<ApiKeyItem[]>([])
  const [projects, setProjects] = useState<ProjectItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [hideRevoked, setHideRevoked] = useState(false)

  const [keyName, setKeyName] = useState("")
  const [scopeProjectId, setScopeProjectId] = useState<string>(
    initialProjectId ? String(initialProjectId) : ""
  )
  const [isCreating, setIsCreating] = useState(false)
  const [revealedKey, setRevealedKey] = useState<string | null>(null)
  const { copied: copiedKey, copyError, copy: copyKey } = useCopyFeedback()

  const [keyToRevoke, setKeyToRevoke] = useState<ApiKeyItem | null>(null)
  const [isRevoking, setIsRevoking] = useState(false)
  const [revokeError, setRevokeError] = useState<string | null>(null)

  // Workflow generator state
  const [workflowProjectId, setWorkflowProjectId] = useState<string>(
    initialProjectId ? String(initialProjectId) : ""
  )
  const [onPush, setOnPush] = useState(true)
  const [onPullRequest, setOnPullRequest] = useState(false)
  const [onRelease, setOnRelease] = useState(true)
  const [onManual, setOnManual] = useState(true)
  const [branchesInput, setBranchesInput] = useState("main")
  const [uploadMode, setUploadMode] = useState<"zip" | "pull">("zip")

  useEffect(() => {
    let active = true
    void Promise.all([fetchApiKeys(), fetchProjects()])
      .then(([keyList, projectList]) => {
        if (!active) return
        setKeys(keyList)
        setProjects(projectList)
        setErrorMessage(null)
      })
      .catch((err: unknown) => {
        if (!active) return
        setErrorMessage(
          err instanceof Error ? err.message : "Failed to load CI settings"
        )
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const handleCreateKey = async (e: FormEvent) => {
    e.preventDefault()
    if (!keyName.trim() || isCreating) return
    setIsCreating(true)
    setErrorMessage(null)
    setRevealedKey(null)
    try {
      const projectId = scopeProjectId ? parseInt(scopeProjectId, 10) : null
      const created = await createApiKey(keyName.trim(), projectId)
      setRevealedKey(created.api_key)
      setKeys((prev) => [created, ...prev])
      setKeyName("")
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to create API key"
      )
    } finally {
      setIsCreating(false)
    }
  }

  const confirmRevokeKey = async () => {
    if (!keyToRevoke || isRevoking) return
    setIsRevoking(true)
    setRevokeError(null)
    try {
      await revokeApiKey(keyToRevoke.api_key_id)
      setKeys((prev) =>
        prev.map((k) =>
          k.api_key_id === keyToRevoke.api_key_id
            ? { ...k, revoked_at: new Date().toISOString() }
            : k
        )
      )
      setKeyToRevoke(null)
    } catch (err: unknown) {
      setRevokeError(
        err instanceof Error ? err.message : "Failed to revoke API key"
      )
    } finally {
      setIsRevoking(false)
    }
  }

  const ciEndpoint = useMemo(() => resolveCiEndpointUrl(), [])
  const ciEndpointIsLocal = useMemo(() => isLoopbackUrl(ciEndpoint), [ciEndpoint])

  const workflowYaml = useMemo(() => {
    const branches = branchesInput
      .split(",")
      .map((b) => b.trim())
      .filter(Boolean)
    return buildWorkflowYaml({
      projectId: workflowProjectId,
      branches,
      onPush,
      onPullRequest,
      onRelease,
      onManual,
      uploadMode,
    })
  }, [
    branchesInput,
    onManual,
    onPullRequest,
    onPush,
    onRelease,
    uploadMode,
    workflowProjectId,
  ])

  const projectNameById = useMemo(
    () => new Map(projects.map((p) => [p.project_id, p.name])),
    [projects]
  )

  const hasRevokedKeys = keys.some((k) => Boolean(k.revoked_at))
  const visibleKeys = hideRevoked ? keys.filter((k) => !k.revoked_at) : keys

  return (
    <PageShell
      isAuthenticated={true}
      activePage="integrations"
      mainClassName="mx-auto flex w-full max-w-6xl flex-grow flex-col gap-12 px-5 py-8 md:px-8 md:py-12"
      onNavigateLanding={onNavigateLanding}
      onNavigateDashboard={onNavigateDashboard}
      onNavigateDocs={onNavigateDocs}
      onSignOut={onSignOut}
    >
      <header className="border-b border-hairline pb-6">
        <h1 className="font-sans text-3xl font-medium tracking-[-0.03em] text-ink md:text-[38px]">
          GitHub Actions &amp; API Keys
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Manage API keys and generate a GitHub Actions workflow.
        </p>
      </header>

      {errorMessage && (
        <ErrorBanner
          message={errorMessage}
          onDismiss={() => setErrorMessage(null)}
        />
      )}

      {/* Section 1: API Keys */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <KeyRound className="size-4 text-accent" strokeWidth={1.6} />
            <h2 className="font-sans text-2xl font-medium tracking-[-0.025em] text-ink">
              API Keys
            </h2>
          </div>

          {hasRevokedKeys && (
            <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={hideRevoked}
                onChange={(e) => setHideRevoked(e.target.checked)}
              />
              Hide revoked keys
            </label>
          )}
        </div>

        <form
          onSubmit={(e) => void handleCreateKey(e)}
          className="grid grid-cols-1 items-end gap-4 border border-hairline bg-surface-white p-5 md:grid-cols-12"
        >
          <div className="space-y-1.5 md:col-span-5">
            <label
              htmlFor="api-key-name"
              className="block font-sans text-xs font-semibold text-ink"
            >
              Key label
            </label>
            <input
              id="api-key-name"
              type="text"
              value={keyName}
              onChange={(e) => setKeyName(e.target.value)}
              placeholder="e.g. GitHub Actions CI"
              className="w-full font-sans text-sm"
              required
            />
          </div>

          <div className="space-y-1.5 md:col-span-4">
            <label
              htmlFor="api-key-scope"
              className="block font-sans text-xs font-semibold text-ink"
            >
              Scope
            </label>
            <select
              id="api-key-scope"
              value={scopeProjectId}
              onChange={(e) => setScopeProjectId(e.target.value)}
              className="w-full border border-hairline bg-surface-white px-2.5 py-2 font-sans text-sm text-ink"
            >
              <option value="">All projects (match by repo URL)</option>
              {projects.map((p) => (
                <option key={p.project_id} value={String(p.project_id)}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <Button
              type="submit"
              variant="secondary"
              disabled={isCreating || !keyName.trim()}
              className="w-full"
            >
              {isCreating ? "Creating…" : "Create key"}
            </Button>
          </div>
        </form>

        {revealedKey && (
          <div className="space-y-2 border border-accent/40 bg-accent-soft p-4">
            <div className="flex items-start justify-between gap-2">
              <p className="font-sans text-xs font-semibold text-ink">
                Copy this key now — it won&apos;t be shown again. Store it as{" "}
                <code className="font-mono text-ink">CODEMAP_API_KEY</code> in
                GitHub repository secrets.
              </p>
              <button
                type="button"
                aria-label="Dismiss new API key banner"
                onClick={() => setRevealedKey(null)}
                className="cursor-pointer p-0.5 text-muted-foreground hover:text-ink"
              >
                <X className="size-4" strokeWidth={1.6} />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <code className="flex-1 overflow-x-auto border border-hairline bg-surface-white px-3 py-2 font-mono text-xs text-ink">
                {revealedKey}
              </code>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void copyKey(revealedKey)}
              >
                {copiedKey ? (
                  <Check className="size-3.5" />
                ) : (
                  <Copy className="size-3.5" />
                )}
                <span>{copiedKey ? "Copied" : "Copy"}</span>
              </Button>
            </div>
            {copyError && (
              <p className="text-xs text-destructive">{copyError}</p>
            )}
          </div>
        )}

        <div>
          <div className="hidden grid-cols-12 gap-4 border-b border-ink px-2 py-2.5 text-xs font-medium text-muted-foreground md:grid">
            <div className="col-span-4">Key</div>
            <div className="col-span-3">Created</div>
            <div className="col-span-3">Last used</div>
            <div className="col-span-2 text-right">Action</div>
          </div>

          <div className="divide-y divide-hairline border-t border-ink md:border-t-0">
            {isLoading ? (
              <div className="py-8 text-center font-mono text-xs text-muted-foreground">
                Loading keys…
              </div>
            ) : visibleKeys.length === 0 ? (
              <div className="py-8 text-center font-mono text-xs text-muted-foreground">
                {keys.length === 0
                  ? "No API keys yet."
                  : "No active API keys."}
              </div>
            ) : (
              visibleKeys.map((item) => {
                const revoked = Boolean(item.revoked_at)
                const scopeLabel = item.project_id
                  ? projectNameById.get(item.project_id) ||
                    `Project #${item.project_id}`
                  : "All projects"
                return (
                  <div
                    key={item.api_key_id}
                    className="grid grid-cols-1 items-center gap-2 px-2 py-4 text-xs md:grid-cols-12 md:gap-4"
                  >
                    <div className="md:col-span-4">
                      <span
                        className={`font-sans text-sm font-medium ${
                          revoked
                            ? "text-muted-foreground line-through"
                            : "text-ink"
                        }`}
                      >
                        {item.name}
                      </span>
                      <div className="font-mono text-xs text-muted-foreground">
                        {item.key_prefix}… · {scopeLabel}
                      </div>
                    </div>
                    <div className="font-mono text-muted-foreground md:col-span-3">
                      <span className="md:hidden">Created </span>
                      {formatRelativeTime(item.created_at)}
                    </div>
                    <div className="font-mono text-muted-foreground md:col-span-3">
                      {item.last_used_at
                        ? formatRelativeTime(item.last_used_at)
                        : "Never used"}
                    </div>
                    <div className="flex justify-end md:col-span-2">
                      {revoked ? (
                        <span className="font-mono text-xs text-muted-foreground">
                          Revoked
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setRevokeError(null)
                            setKeyToRevoke(item)
                          }}
                          className="inline-flex cursor-pointer items-center gap-1 border border-hairline px-2.5 py-1 font-sans text-xs text-muted-foreground transition-colors hover:border-destructive/40 hover:bg-danger-soft hover:text-destructive"
                        >
                          <Trash2 className="size-3" />
                          Revoke
                        </button>
                      )}
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
      </section>

      {/* Section 2: GitHub Actions Workflow Generator */}
      <section className="space-y-6">
        <div>
          <h2 className="font-sans text-2xl font-medium tracking-[-0.025em] text-ink">
            GitHub Actions workflow
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Commit this file as{" "}
            <code className="border border-hairline bg-surface-container-low px-1.5 py-0.5 font-mono text-xs text-ink">
              .github/workflows/codemap.yml
            </code>{" "}
            and add your key as{" "}
            <code className="border border-hairline bg-surface-container-low px-1.5 py-0.5 font-mono text-xs text-ink">
              CODEMAP_API_KEY
            </code>{" "}
            in GitHub secrets.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 border border-hairline bg-surface-white p-5 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <div className="space-y-1.5">
              <label
                htmlFor="workflow-project"
                className="block font-sans text-xs font-semibold text-ink"
              >
                Target project
              </label>
              <select
                id="workflow-project"
                value={workflowProjectId}
                onChange={(e) => setWorkflowProjectId(e.target.value)}
                className="w-full border border-hairline bg-surface-white px-2.5 py-2 font-sans text-sm text-ink"
              >
                <option value="">All projects (match by repo URL)</option>
                {projects.map((p) => (
                  <option key={p.project_id} value={String(p.project_id)}>
                    {p.name}
                  </option>
                ))}
              </select>
              <p className="text-xs text-muted-foreground">
                Leave as <span className="font-medium text-ink">All projects</span>{" "}
                with an unscoped key to reuse one key across multiple repos
                (updates the matching project or creates a new one).
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="workflow-branches"
                className="block font-sans text-xs font-semibold text-ink"
              >
                Branches
              </label>
              <input
                id="workflow-branches"
                type="text"
                value={branchesInput}
                onChange={(e) => setBranchesInput(e.target.value)}
                placeholder="main, dev"
                className="w-full font-mono text-sm"
              />
              <p className="text-xs text-muted-foreground">
                Comma-separated. Defaults to{" "}
                <code className="font-mono text-ink">main</code> if left empty.
              </p>
            </div>

            <fieldset className="space-y-2">
              <legend className="font-sans text-xs font-semibold text-ink">
                Triggers
              </legend>
              <label className="flex items-center gap-2 text-xs text-ink">
                <input
                  type="checkbox"
                  checked={onPush}
                  onChange={(e) => setOnPush(e.target.checked)}
                />
                Push to selected branches
              </label>
              <label className="flex items-center gap-2 text-xs text-ink">
                <input
                  type="checkbox"
                  checked={onPullRequest}
                  onChange={(e) => setOnPullRequest(e.target.checked)}
                />
                Pull requests targeting selected branches
              </label>
              <label className="flex items-center gap-2 text-xs text-ink">
                <input
                  type="checkbox"
                  checked={onRelease}
                  onChange={(e) => setOnRelease(e.target.checked)}
                />
                Release published
              </label>
              <label className="flex items-center gap-2 text-xs text-ink">
                <input
                  type="checkbox"
                  checked={onManual}
                  onChange={(e) => setOnManual(e.target.checked)}
                />
                Manual trigger
              </label>
            </fieldset>

            <fieldset className="space-y-3">
              <legend className="font-sans text-xs font-semibold text-ink">
                Delivery mode
              </legend>
              <label className="flex items-start gap-2 text-xs text-ink">
                <input
                  type="radio"
                  name="delivery-mode"
                  checked={uploadMode === "zip"}
                  onChange={() => setUploadMode("zip")}
                  className="mt-0.5"
                />
                <span>
                  <span className="font-medium">Upload ZIP</span>
                  <span className="block text-muted-foreground">
                    Required for private repos (uses{" "}
                    <code className="font-mono text-ink">actions/checkout@v4</code>
                    ; no GitHub token needed in CodeMap).
                  </span>
                </span>
              </label>
              <label className="flex items-start gap-2 text-xs text-ink">
                <input
                  type="radio"
                  name="delivery-mode"
                  checked={uploadMode === "pull"}
                  onChange={() => setUploadMode("pull")}
                  className="mt-0.5"
                />
                <span>
                  <span className="font-medium">Pull by repo URL</span>
                  <span className="block text-muted-foreground">
                    Public repositories only (private repos return HTTP 400).
                  </span>
                </span>
              </label>
            </fieldset>
          </div>

          <div className="flex flex-col gap-3 lg:col-span-7">
            {ciEndpointIsLocal && (
              <p
                role="alert"
                className="border border-warning/40 bg-warning-soft px-3.5 py-2.5 text-xs leading-relaxed text-warning"
              >
                This YAML currently points to{" "}
                <code className="font-mono text-ink">{ciEndpoint}</code>, which
                cannot be reached from GitHub Actions runners. Generate this
                file from your deployed Cloud web app or replace the URL with
                your public Cloud API endpoint before committing.
              </p>
            )}
            <WorkflowYamlCard yaml={workflowYaml} className="flex-1" />
          </div>
        </div>
      </section>

      <ConfirmModal
        isOpen={Boolean(keyToRevoke)}
        title="Revoke API key?"
        titleId="revoke-key-title"
        description={
          <>
            Revoke{" "}
            <span className="font-mono font-medium text-ink">
              {keyToRevoke?.name}
            </span>{" "}
            (<span className="font-mono">{keyToRevoke?.key_prefix}…</span>)? Any
            GitHub Actions workflow using this key will stop working
            immediately.
          </>
        }
        confirmLabel="Revoke key"
        confirmingLabel="Revoking…"
        isBusy={isRevoking}
        errorMessage={revokeError}
        onCancel={() => {
          if (!isRevoking) {
            setKeyToRevoke(null)
            setRevokeError(null)
          }
        }}
        onConfirm={() => void confirmRevokeKey()}
      />
    </PageShell>
  )
}
