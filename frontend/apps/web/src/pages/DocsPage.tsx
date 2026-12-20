import { useEffect, useState } from "react"
import { Download, ExternalLink, RefreshCw } from "lucide-react"
import { PageShell } from "@/components/PageShell"
import { APP_VERSION, WEB_APP_URL, isLocalMode } from "@/config/mode"
import { fetchReleases, RELEASES_URL, type AppRelease } from "@/api/releases"
import { formatBytes } from "@/utils/format"
import { IGNORED_DIRS_LABEL } from "@/utils/folderZip"

interface DocsPageProps {
  isAuthenticated?: boolean
  initialSection?: "ci" | null
  onNavigateLanding?: () => void
  onNavigateLogin?: () => void
  onNavigateDashboard?: () => void
  onNavigateIntegrations?: () => void
  onSignOut?: () => void
}

function formatDate(iso: string | null): string {
  if (!iso) return ""
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return ""
  return parsed.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  })
}

function summarizeReleaseBody(body: string): string {
  return body
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .trim()
}

export function DocsPage({
  isAuthenticated = false,
  initialSection = null,
  onNavigateLanding,
  onNavigateLogin,
  onNavigateDashboard,
  onNavigateIntegrations,
  onSignOut,
}: DocsPageProps) {
  const isLocal = isLocalMode()
  const [releases, setReleases] = useState<AppRelease[]>([])
  const [isLoadingReleases, setIsLoadingReleases] = useState(!isLocal)
  const [releasesChecked, setReleasesChecked] = useState(!isLocal)
  const [loadFailed, setLoadFailed] = useState(false)

  useEffect(() => {
    if (initialSection === "ci") {
      document
        .getElementById("ci-integration")
        ?.scrollIntoView({ behavior: "smooth", block: "start" })
    }
  }, [initialSection])

  const loadReleases = async () => {
    setIsLoadingReleases(true)
    setLoadFailed(false)
    try {
      const items = await fetchReleases()
      setReleases(items)
      setReleasesChecked(true)
    } catch {
      setLoadFailed(true)
      setReleasesChecked(true)
    } finally {
      setIsLoadingReleases(false)
    }
  }

  useEffect(() => {
    // Only auto-fetch releases in Cloud mode; Local mode stays strictly offline unless user asks.
    if (isLocal) return
    let active = true
    void fetchReleases()
      .then((items) => {
        if (!active) return
        setReleases(items)
        setLoadFailed(false)
      })
      .catch(() => {
        if (!active) return
        setLoadFailed(true)
      })
      .finally(() => {
        if (active) {
          setIsLoadingReleases(false)
          setReleasesChecked(true)
        }
      })
    return () => {
      active = false
    }
  }, [isLocal])

  const latest =
    releases.find((r) => !r.prerelease && r.exeUrl) ??
    releases.find((r) => r.exeUrl) ??
    releases[0] ??
    null
  const previousReleases = releases.filter((r) => r.tag !== latest?.tag)
  const hasUpdate =
    isLocal &&
    APP_VERSION !== "dev" &&
    latest !== null &&
    Boolean(latest.exeUrl) &&
    latest.tag !== APP_VERSION

  return (
    <PageShell
      isAuthenticated={isAuthenticated}
      activePage="docs"
      onNavigateLanding={onNavigateLanding}
      onNavigateLogin={onNavigateLogin}
      onNavigateDashboard={onNavigateDashboard}
      onNavigateIntegrations={onNavigateIntegrations}
      onSignOut={onSignOut}
    >
      {/* Band 1 — Overview + Local quick reference OR Cloud Windows download */}
      <section className="w-full bg-paper text-ink">
        <div className="mx-auto max-w-6xl px-5 py-14 md:px-8 md:py-20">
          <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <p className="mb-3 text-xs font-medium text-muted-foreground">
                {isLocal ? "Guide" : "Docs & downloads"}
              </p>
              <h1 className="font-sans text-[36px] leading-[1.08] font-medium tracking-[-0.03em] text-ink md:text-[46px]">
                {isLocal ? (
                  <>
                    Using CodeMap{" "}
                    <em className="font-accent font-normal text-accent">
                      on your computer.
                    </em>
                  </>
                ) : (
                  <>
                    Reference &amp;{" "}
                    <em className="font-accent font-normal text-accent">
                      Windows app.
                    </em>
                  </>
                )}
              </h1>
              <p className="mt-4 max-w-lg text-[15px] leading-[1.7] text-muted-foreground">
                {isLocal
                  ? "Practical limits, ignored folders, update steps, and how offline storage works."
                  : "Input limits, privacy guarantees, Windows desktop downloads, and GitHub Actions setup."}
              </p>
              {isLocal && APP_VERSION !== "dev" && (
                <p className="mt-5 inline-flex items-center border border-hairline bg-surface-container-low px-3 py-1.5 font-mono text-xs text-ink">
                  Installed version: {APP_VERSION}
                </p>
              )}
              <div className="mt-7 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={onNavigateDashboard}
                  className="cursor-pointer border border-ink bg-ink px-5 py-2.5 font-sans text-[13px] font-medium text-paper transition-colors hover:bg-transparent hover:text-ink"
                >
                  Open workspace →
                </button>
                {!isLocal && !isAuthenticated && (
                  <button
                    type="button"
                    onClick={onNavigateLogin}
                    className="cursor-pointer border border-hairline px-5 py-2.5 font-sans text-[13px] font-medium text-ink transition-colors hover:border-ink"
                  >
                    Sign in
                  </button>
                )}
              </div>
            </div>

            {isLocal ? (
              <div className="border border-ink bg-surface-white p-6 md:p-7 lg:col-span-6">
                <div className="border-b border-hairline pb-3">
                  <h2 className="font-sans text-sm font-semibold text-ink">
                    Quick reference &amp; updates
                  </h2>
                </div>
                <ol className="space-y-3 pt-5 text-sm leading-relaxed text-muted-foreground">
                  <li>
                    <span className="mr-2 font-mono text-xs text-accent">
                      01
                    </span>
                    In your workspace, enter a folder path on disk, pick a
                    folder, upload a{" "}
                    <code className="font-mono text-xs text-ink">.zip</code>, or
                    paste a public Git URL.
                  </li>
                  <li>
                    <span className="mr-2 font-mono text-xs text-accent">
                      02
                    </span>
                    Analyses are saved locally in{" "}
                    <code className="font-mono text-xs text-ink">
                      codemap.db
                    </code>{" "}
                    beside the app.
                  </li>
                  <li>
                    <span className="mr-2 font-mono text-xs text-accent">
                      03
                    </span>
                    Close the CodeMap console window (or press Ctrl+C) to stop
                    the server.
                  </li>
                </ol>
                <div className="mt-5 space-y-3 border-t border-hairline pt-4">
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    To update, stop the app, download the latest{" "}
                    <code className="font-mono text-ink">CodeMap.exe</code>, and
                    replace it in the same folder to keep your saved projects.
                  </p>

                  {isLoadingReleases ? (
                    <p className="font-mono text-xs text-muted-foreground">
                      Checking GitHub releases…
                    </p>
                  ) : releasesChecked && loadFailed ? (
                    <p className="font-mono text-xs text-muted-foreground">
                      Could not reach GitHub releases (offline or unavailable).
                    </p>
                  ) : releasesChecked && hasUpdate && latest ? (
                    <p className="border border-accent/40 bg-accent-soft px-3 py-2 font-mono text-xs text-ink">
                      Newer version available:{" "}
                      <strong>{latest.tag}</strong>.{" "}
                      <a
                        href={latest.exeUrl ?? latest.htmlUrl}
                        className="underline underline-offset-4 hover:text-accent"
                      >
                        Download
                      </a>
                    </p>
                  ) : releasesChecked && latest ? (
                    <p className="font-mono text-xs text-muted-foreground">
                      Latest release: {latest.tag}
                      {APP_VERSION !== "dev" && latest.tag === APP_VERSION
                        ? " (up to date)."
                        : "."}
                    </p>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-4">
                    <button
                      type="button"
                      onClick={() => void loadReleases()}
                      disabled={isLoadingReleases}
                      className="inline-flex cursor-pointer items-center gap-1.5 border border-hairline-strong px-3 py-1.5 font-mono text-xs text-ink transition-colors hover:border-ink disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`size-3.5 ${isLoadingReleases ? "animate-spin" : ""}`}
                      />
                      Check for updates
                    </button>
                    <a
                      href={RELEASES_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono text-xs text-muted-foreground underline-offset-4 hover:text-accent hover:underline"
                    >
                      All versions →
                    </a>
                  </div>
                </div>
              </div>
            ) : (
              <div className="border border-ink bg-surface-white p-6 md:p-7 lg:col-span-6">
                <div className="flex items-center justify-between gap-3 border-b border-hairline pb-4">
                  <span className="font-sans text-sm font-semibold text-ink">
                    Download for Windows
                  </span>
                  {latest && (
                    <span className="border border-hairline bg-surface-container-low px-2 py-0.5 font-mono text-xs font-medium text-ink">
                      {latest.tag}
                    </span>
                  )}
                </div>

                {isLoadingReleases ? (
                  <p className="py-8 font-mono text-xs text-muted-foreground">
                    Loading available versions…
                  </p>
                ) : loadFailed || !latest ? (
                  <div className="space-y-4 py-6">
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {loadFailed
                        ? "Could not load version details right now. View all available downloads below."
                        : "No Windows release is published yet."}
                    </p>
                    <a
                      href={RELEASES_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 border border-ink bg-ink px-4 py-2 text-[13px] font-medium text-paper transition-colors hover:bg-transparent hover:text-ink"
                    >
                      Open releases
                      <ExternalLink className="size-3.5" strokeWidth={1.7} />
                    </a>
                  </div>
                ) : (
                  <div className="space-y-5 pt-5">
                    <div>
                      <h2 className="font-sans text-xl font-medium tracking-[-0.02em] text-ink">
                        {latest.name}
                      </h2>
                      <p className="mt-1 font-mono text-xs text-muted-foreground">
                        {[
                          formatDate(latest.publishedAt),
                          formatBytes(latest.exeSize),
                          latest.exeName ?? "Windows release",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>

                    {latest.body && (
                      <p className="line-clamp-3 border-l-2 border-hairline pl-3 text-xs leading-relaxed whitespace-pre-line text-muted-foreground">
                        {summarizeReleaseBody(latest.body)}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-3">
                      <a
                        href={latest.exeUrl ?? latest.htmlUrl}
                        target={latest.exeUrl ? undefined : "_blank"}
                        rel={latest.exeUrl ? undefined : "noreferrer"}
                        className="inline-flex items-center gap-2 border border-ink bg-ink px-5 py-2.5 font-sans text-[13px] font-medium text-paper transition-colors hover:bg-transparent hover:text-ink"
                      >
                        <Download className="size-4" strokeWidth={1.7} />
                        {latest.exeUrl
                          ? `Download ${latest.exeName ?? "CodeMap.exe"}`
                          : "View release"}
                      </a>
                      <a
                        href={RELEASES_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-xs text-muted-foreground underline-offset-4 hover:text-accent hover:underline"
                      >
                        All versions
                        <ExternalLink className="size-3" strokeWidth={1.7} />
                      </a>
                    </div>

                    <ol className="space-y-1.5 border-t border-hairline pt-4 font-mono text-xs leading-relaxed text-muted-foreground">
                      <li>1. Download and double-click CodeMap.exe.</li>
                      <li>2. Your browser opens automatically.</li>
                      <li>
                        3. Close the CodeMap console window when you are done.
                      </li>
                    </ol>
                  </div>
                )}
              </div>
            )}
          </div>

          {!isLocal && previousReleases.length > 0 && (
            <div className="mt-12 border-t border-hairline pt-8">
              <h2 className="font-sans text-sm font-semibold text-ink">
                Previous versions
              </h2>
              <div className="mt-4 divide-y divide-hairline border border-hairline bg-surface-white">
                {previousReleases.map((release) => (
                  <div
                    key={release.tag}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-mono font-medium text-ink">
                        {release.tag}
                      </span>
                      <span className="text-muted-foreground">
                        {formatDate(release.publishedAt)}
                      </span>
                      {release.exeSize && (
                        <span className="font-mono text-muted-foreground">
                          {formatBytes(release.exeSize)}
                        </span>
                      )}
                    </div>
                    <a
                      href={release.exeUrl ?? release.htmlUrl}
                      target={release.exeUrl ? undefined : "_blank"}
                      rel={release.exeUrl ? undefined : "noreferrer"}
                      className="font-mono text-ink underline-offset-4 hover:text-accent hover:underline"
                    >
                      {release.exeUrl ? "Download .exe" : "View release"}
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Band 2 — Dark: Technical specs & limits */}
      <section className="w-full bg-canvas-bg text-canvas-ink">
        <div className="mx-auto max-w-6xl px-5 py-14 md:px-8 md:py-20">
          <h2 className="font-sans text-2xl font-medium tracking-[-0.025em] md:text-[32px]">
            Limits &amp;{" "}
            <em className="font-accent font-normal text-canvas-accent">
              input rules.
            </em>
          </h2>
          <div className="mt-8 grid grid-cols-1 gap-8 border-t border-canvas-hairline pt-8 md:grid-cols-3">
            <div className="space-y-2">
              <h3 className="font-sans text-sm font-semibold text-canvas-ink">
                Supported sources
              </h3>
              <p className="text-sm leading-relaxed text-canvas-muted">
                Public GitHub, GitLab, Bitbucket, and Codeberg repos (plus
                GitHub <code className="font-mono text-xs text-canvas-ink">owner/repo</code>),
                Python <code className="font-mono text-xs text-canvas-ink">.zip</code>{" "}
                archives, and{" "}
                {isLocal
                  ? "local disk paths or browser folder selection."
                  : "browser folder uploads."}
              </p>
            </div>
            <div className="space-y-2">
              <h3 className="font-sans text-sm font-semibold text-canvas-ink">
                Ignored folders
              </h3>
              <p className="text-sm leading-relaxed text-canvas-muted">
                CodeMap analyzes{" "}
                <code className="font-mono text-xs text-canvas-ink">.py</code>{" "}
                and{" "}
                <code className="font-mono text-xs text-canvas-ink">.pyi</code>{" "}
                files while skipping{" "}
                <code className="font-mono text-xs text-canvas-ink">
                  {IGNORED_DIRS_LABEL}
                </code>
                .
              </p>
            </div>
            <div className="space-y-2">
              <h3 className="font-sans text-sm font-semibold text-canvas-ink">
                Size &amp; file limits
              </h3>
              <p className="text-sm leading-relaxed text-canvas-muted">
                Up to 5,000 Python files. 50 MB max compressed archive / browser
                folder upload, and 100 MB max extracted Python source for Git
                downloads.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Band 3 — Light: Cloud CI integration (Cloud) OR brief web app note (Local) */}
      <section
        id="ci-integration"
        className="w-full border-t border-hairline bg-paper text-ink"
      >
        <div className="mx-auto max-w-6xl px-5 py-14 md:px-8 md:py-16">
          {isLocal ? (
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
                GitHub Actions CI and API keys are available in the hosted cloud
                web app.
              </p>
              {WEB_APP_URL && (
                <a
                  href={WEB_APP_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex shrink-0 items-center gap-1.5 border border-ink px-4 py-2 font-sans text-[13px] font-medium text-ink transition-colors hover:bg-ink hover:text-paper"
                >
                  Open web app
                  <ExternalLink className="size-3.5" strokeWidth={1.7} />
                </a>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 items-start gap-10 md:grid-cols-12">
              <div className="space-y-3 md:col-span-6">
                <h2 className="font-sans text-2xl font-medium tracking-[-0.025em] text-ink md:text-3xl">
                  GitHub Actions{" "}
                  <em className="font-accent font-normal text-accent">
                    CI integration.
                  </em>
                </h2>
                <p className="text-sm leading-[1.7] text-muted-foreground">
                  Append a new analysis run automatically on push, pull request,
                  or release. Use a single{" "}
                  <span className="font-medium text-ink">All projects</span>{" "}
                  API key without{" "}
                  <code className="font-mono text-xs text-ink">project_id</code>{" "}
                  to cover multiple repositories — matching repos append to the
                  existing project, and new repos create one automatically.
                </p>
                <p className="text-sm leading-[1.7] text-muted-foreground">
                  <span className="font-medium text-ink">Private repos:</span>{" "}
                  use <span className="font-medium text-ink">Upload ZIP</span>{" "}
                  mode (<code className="font-mono text-xs text-ink">actions/checkout@v4</code>{" "}
                  +{" "}
                  <code className="font-mono text-xs text-ink">
                    -F &quot;file=@codemap_src.zip&quot;
                  </code>
                  ). No GitHub token is needed in CodeMap (if your repo
                  restricts default workflow permissions, grant{" "}
                  <code className="font-mono text-xs text-ink">
                    contents: read
                  </code>
                  ). <span className="font-medium text-ink">Pull by repo URL</span>{" "}
                  works only for public repositories and returns HTTP{" "}
                  <code className="font-mono text-xs text-ink">400</code> on
                  private ones.
                </p>
              </div>
              <div className="space-y-4 md:col-span-6">
                <ol className="space-y-2 text-sm leading-relaxed text-muted-foreground">
                  <li>
                    <span className="mr-2 font-mono text-xs text-accent">
                      01
                    </span>
                    {isAuthenticated
                      ? "Create a "
                      : "Sign in and create a "}
                    <code className="font-mono text-xs text-ink">cm_...</code>{" "}
                    API key in <span className="font-medium text-ink">CI / Keys</span>.
                  </li>
                  <li>
                    <span className="mr-2 font-mono text-xs text-accent">
                      02
                    </span>
                    Save it as{" "}
                    <code className="font-mono text-xs text-ink">
                      CODEMAP_API_KEY
                    </code>{" "}
                    in your GitHub repository secrets.
                  </li>
                  <li>
                    <span className="mr-2 font-mono text-xs text-accent">
                      03
                    </span>
                    Generate and commit{" "}
                    <code className="font-mono text-xs text-ink">
                      .github/workflows/codemap.yml
                    </code>{" "}
                    from the CI / Keys page.
                  </li>
                </ol>
                <button
                  type="button"
                  onClick={
                    isAuthenticated ? onNavigateIntegrations : onNavigateLogin
                  }
                  className="cursor-pointer border border-ink bg-ink px-5 py-2.5 font-sans text-[13px] font-medium text-paper transition-colors hover:bg-transparent hover:text-ink"
                >
                  {isAuthenticated
                    ? "Open CI / Keys →"
                    : "Sign in to set up CI →"}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </PageShell>
  )
}
