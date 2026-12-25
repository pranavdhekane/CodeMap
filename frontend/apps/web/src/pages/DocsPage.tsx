import { useEffect, useState } from "react"
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  RefreshCw,
  Terminal,
} from "lucide-react"
import { PageShell } from "@/components/PageShell"
import { APP_VERSION, WEB_APP_URL, isLocalMode } from "@/config/mode"
import { fetchReleases, RELEASES_URL, type AppRelease } from "@/api/releases"
import { useCopyFeedback } from "@/utils/clipboard"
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

const OFFLINE_MODES = [
  {
    num: "01",
    title: "Windows app (offline)",
    points: [
      "Runs on 127.0.0.1 with no account or Python install.",
      "Pick or enter folders directly — no file upload.",
      "Results stay in codemap.db beside the app.",
      "Uses the internet only for Git URLs or Check for updates.",
    ],
  },
  {
    num: "02",
    title: "Command line (offline)",
    points: [
      "Analyzes local folders with no server or login.",
      "Saves nothing unless you pass --output.",
      "Only codemap-cli update uses the internet.",
    ],
  },
  {
    num: "03",
    title: "Cloud web app",
    points: [
      "Temp files are deleted right after analysis.",
      "Source text and numbers are left out of generated docs.",
      "Adds saved history, branch refresh, and GitHub Actions CI.",
    ],
  },
]

const CLI_INSTALL_STEPS = [
  {
    num: "01",
    body: (
      <>
        Unzip <code className="font-mono text-ink">codemap-cli.exe</code> into a
        folder you will keep (e.g.{" "}
        <code className="font-mono text-ink">C:\CodeMap</code>).
      </>
    ),
  },
  {
    num: "02",
    body: (
      <>
        Search &quot;environment variables&quot; in Start and open{" "}
        <span className="font-medium text-ink">
          Edit environment variables for your account
        </span>
        .
      </>
    ),
  },
  {
    num: "03",
    body: (
      <>
        Edit <span className="font-medium text-ink">Path</span>, click{" "}
        <span className="font-medium text-ink">New</span>, add{" "}
        <code className="font-mono text-ink">C:\CodeMap</code>, and save.
      </>
    ),
  },
  {
    num: "04",
    body: (
      <>
        Open a new terminal and run{" "}
        <code className="font-mono text-ink">codemap-cli --version</code>.
      </>
    ),
  },
]

const CLI_EXAMPLES = [
  {
    command: String.raw`codemap-cli analyze C:\path\to\project`,
    about: "Summary: entry points, cycles, risky functions, and dead code.",
  },
  {
    command: String.raw`codemap-cli analyze . --format md --output report.md`,
    about: "Markdown onboarding report with docs for every symbol.",
  },
  {
    command: String.raw`codemap-cli analyze . --format json --output result.json`,
    about: "Full JSON result for scripts and other tools.",
  },
  {
    command: "codemap-cli update",
    about: "Install the newest release (only command using the internet).",
  },
  {
    command: "codemap-cli --help",
    about: "All commands, options, and install steps.",
  },
]

const ANALYSIS_VIEWS = [
  { title: "Overview", about: "Entry points, reading order, flows, hot spots." },
  {
    title: "Code docs",
    about: "Inputs, outputs, errors, and step-by-step docs.",
  },
  {
    title: "Graph",
    about: "Module, function, and class maps with folder grouping.",
  },
  {
    title: "Heatmap",
    about: "Functions shaded by complexity, grouped by file.",
  },
  {
    title: "Findings",
    about: "Cycles, dead code, loops, recursion, parse errors.",
  },
  {
    title: "Symbols",
    about: "Sortable table with complexity and blast radius.",
  },
  { title: "Changes", about: "Diff between any two completed runs." },
  { title: "Exports", about: "Project guide (.md) and full JSON export." },
]

function CommandBlock({
  command,
  about,
}: {
  command: string
  about: string
}) {
  const { copied, copyError, copy } = useCopyFeedback()

  return (
    <div className="border border-canvas-hairline bg-canvas-bg text-canvas-ink">
      <div className="flex items-start justify-between gap-4 px-4 py-3">
        <code className="min-w-0 font-mono text-[13px] leading-relaxed break-words">
          <span className="mr-2 text-canvas-accent select-none">&gt;</span>
          {command}
        </code>
        <button
          type="button"
          onClick={() => void copy(command)}
          aria-label={`Copy command: ${command}`}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 border border-canvas-hairline px-2.5 py-1 font-mono text-xs text-canvas-muted transition-colors hover:border-canvas-ink hover:text-canvas-ink"
        >
          {copied ? (
            <Check className="size-3.5 text-canvas-accent" strokeWidth={1.8} />
          ) : (
            <Copy className="size-3.5" strokeWidth={1.6} />
          )}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <div className="border-t border-canvas-hairline bg-canvas-panel px-4 py-2 text-xs text-canvas-muted">
        {about}
        {copyError && <span className="ml-2 text-warning">{copyError}</span>}
      </div>
    </div>
  )
}

function scrollToDocsSection(id: string) {
  document
    .getElementById(id)
    ?.scrollIntoView({ behavior: "smooth", block: "start" })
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
  const latestCli =
    releases.find((r) => !r.prerelease && r.cliUrl) ??
    releases.find((r) => r.cliUrl) ??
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
      {/* Band 1 — Light: Overview + Downloads (Cloud) OR Quick reference (Local) */}
      <section className="w-full bg-paper text-ink">
        <div className="page-container py-12 md:py-16 min-[1600px]:py-20">
          <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12 min-[1600px]:gap-16">
            <div className="lg:col-span-5">
              <p className="mb-3 text-xs font-medium text-muted-foreground">
                {isLocal ? "Guide" : "Docs & downloads"}
              </p>
              <h1 className="font-sans text-[36px] leading-[1.08] font-medium tracking-[-0.03em] text-ink md:text-[46px] min-[1600px]:text-[52px]">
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
                      downloads.
                    </em>
                  </>
                )}
              </h1>
              <p className="mt-4 max-w-lg text-[15px] leading-[1.7] text-muted-foreground min-[1600px]:max-w-xl">
                {isLocal
                  ? "Offline workspace guide, command-line usage, and input limits."
                  : "Offline Windows downloads, CLI commands, privacy rules, and CI setup."}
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
              <nav
                aria-label="On this page"
                className="mt-7 flex flex-wrap gap-x-5 gap-y-2 border-t border-hairline pt-4 text-xs text-muted-foreground"
              >
                {[
                  ["offline", "Offline & privacy"],
                  ["cli", "Command line"],
                  ["rules", "Tabs & rules"],
                  ...(!isLocal ? [["ci-integration", "CI"]] : []),
                ].map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => scrollToDocsSection(id)}
                    className="cursor-pointer underline decoration-hairline-strong underline-offset-4 transition-colors hover:text-accent hover:decoration-accent"
                  >
                    {label}
                  </button>
                ))}
              </nav>
            </div>

            {isLocal ? (
              <div className="border border-ink bg-surface-white lg:col-span-7">
                <div className="flex items-center justify-between gap-3 border-b border-hairline bg-surface-container-low px-6 py-3.5">
                  <h2 className="font-sans text-sm font-semibold text-ink">
                    Quick reference &amp; updates
                  </h2>
                  <a
                    href={RELEASES_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-xs text-muted-foreground underline-offset-4 hover:text-accent hover:underline"
                  >
                    Releases
                    <ExternalLink className="size-3" strokeWidth={1.7} />
                  </a>
                </div>
                <ol className="divide-y divide-hairline px-6 text-sm leading-relaxed text-muted-foreground">
                  <li className="flex gap-4 py-4">
                    <span className="shrink-0 font-mono text-xs text-accent tabular-nums">
                      01
                    </span>
                    <span>
                      In your workspace, enter a folder path, pick a folder (no
                      upload), drop a folder, upload a{" "}
                      <code className="font-mono text-xs text-ink">.zip</code>,
                      or paste a public Git URL.
                    </span>
                  </li>
                  <li className="flex gap-4 py-4">
                    <span className="shrink-0 font-mono text-xs text-accent tabular-nums">
                      02
                    </span>
                    <span>
                      Analyses are saved locally in{" "}
                      <code className="font-mono text-xs text-ink">
                        codemap.db
                      </code>{" "}
                      beside the app.
                    </span>
                  </li>
                  <li className="flex gap-4 py-4">
                    <span className="shrink-0 font-mono text-xs text-accent tabular-nums">
                      03
                    </span>
                    <span>
                      Close the CodeMap console window (or press Ctrl+C) to stop
                      the server.
                    </span>
                  </li>
                </ol>
                <div className="space-y-3 border-t border-hairline bg-surface-container-low px-6 py-4">
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    To update the app, stop it, download the latest{" "}
                    <code className="font-mono text-ink">CodeMap.exe</code>, and
                    replace it in the same folder to keep your saved projects.
                    To update the CLI, run{" "}
                    <code className="font-mono text-ink">
                      codemap-cli update
                    </code>
                    .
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
                      Newer version available: <strong>{latest.tag}</strong>.{" "}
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
                      className="inline-flex cursor-pointer items-center gap-1.5 border border-hairline-strong bg-surface-white px-3 py-1.5 font-mono text-xs text-ink transition-colors hover:border-ink disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`size-3.5 ${isLoadingReleases ? "animate-spin" : ""}`}
                      />
                      Check for updates
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="border border-ink bg-surface-white lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline bg-surface-container-low px-6 py-3.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-sans text-sm font-semibold text-ink">
                      Latest Windows release
                    </span>
                    {latest && (
                      <span className="border border-hairline-strong bg-surface-white px-2 py-0.5 font-mono text-xs font-medium text-ink tabular-nums">
                        {latest.tag}
                      </span>
                    )}
                    {latest?.publishedAt && (
                      <span className="font-mono text-xs text-muted-foreground">
                        {formatDate(latest.publishedAt)}
                      </span>
                    )}
                  </div>
                  <a
                    href={RELEASES_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-xs text-muted-foreground underline-offset-4 hover:text-accent hover:underline"
                  >
                    All releases
                    <ExternalLink className="size-3" strokeWidth={1.7} />
                  </a>
                </div>

                {isLoadingReleases ? (
                  <p className="px-6 py-10 font-mono text-xs text-muted-foreground">
                    Loading available versions…
                  </p>
                ) : loadFailed || !latest ? (
                  <div className="space-y-4 px-6 py-8">
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {loadFailed
                        ? "Could not load version details right now. View all available downloads on GitHub."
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
                  <>
                    <div className="divide-y divide-hairline">
                      {/* Desktop App row */}
                      <div className="flex flex-col justify-between gap-4 px-6 py-5 sm:flex-row sm:items-center">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="font-sans text-base font-semibold text-ink">
                              Desktop app
                            </h2>
                            <span className="font-mono text-xs text-muted-foreground tabular-nums">
                              {[
                                latest.exeName ?? "CodeMap.exe",
                                formatBytes(latest.exeSize),
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          </div>
                          <p className="text-xs leading-relaxed text-muted-foreground">
                            Local workspace on your machine — no account or
                            Python required.
                          </p>
                        </div>
                        <a
                          href={latest.exeUrl ?? latest.htmlUrl}
                          target={latest.exeUrl ? undefined : "_blank"}
                          rel={latest.exeUrl ? undefined : "noreferrer"}
                          className="inline-flex shrink-0 items-center justify-center gap-2 border border-ink bg-ink px-5 py-2.5 font-sans text-[13px] font-medium text-paper transition-colors hover:bg-transparent hover:text-ink"
                        >
                          <Download className="size-4" strokeWidth={1.7} />
                          {latest.exeUrl ? "Download .exe" : "View release"}
                        </a>
                      </div>

                      {/* CLI row */}
                      <div className="flex flex-col justify-between gap-4 px-6 py-5 sm:flex-row sm:items-center">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="font-sans text-base font-semibold text-ink">
                              Command line (CLI)
                            </h2>
                            <span className="font-mono text-xs text-muted-foreground tabular-nums">
                              {latestCli
                                ? [
                                    latestCli.tag,
                                    "codemap-cli-windows.zip",
                                    formatBytes(latestCli.cliSize),
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")
                                : "No CLI build published yet"}
                            </span>
                          </div>
                          <p className="text-xs leading-relaxed text-muted-foreground">
                            Offline terminal analyzer for private code, reports,
                            and scripts.
                          </p>
                        </div>
                        {latestCli?.cliUrl ? (
                          <a
                            href={latestCli.cliUrl}
                            className="inline-flex shrink-0 items-center justify-center gap-2 border border-hairline-strong px-5 py-2.5 font-sans text-[13px] font-medium text-ink transition-colors hover:border-ink hover:bg-row-hover"
                          >
                            <Terminal className="size-4" strokeWidth={1.7} />
                            Download CLI
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={() => scrollToDocsSection("cli")}
                            className="inline-flex shrink-0 cursor-pointer items-center justify-center border border-hairline-strong px-5 py-2.5 font-sans text-[13px] font-medium text-ink transition-colors hover:border-ink hover:bg-row-hover"
                          >
                            CLI guide ↓
                          </button>
                        )}
                      </div>
                    </div>

                    {latest.body && (
                      <div className="border-t border-hairline px-6 py-3.5">
                        <p className="line-clamp-2 text-xs leading-relaxed whitespace-pre-line text-muted-foreground">
                          {summarizeReleaseBody(latest.body)}
                        </p>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5 border-t border-hairline bg-surface-container-low px-6 py-3 font-mono text-xs text-muted-foreground">
                      <span>
                        <span className="text-accent">01</span> Run CodeMap.exe
                      </span>
                      <span>
                        <span className="text-accent">02</span> Browser opens
                        automatically
                      </span>
                      <span>
                        <span className="text-accent">03</span> Close console to
                        stop
                      </span>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {!isLocal && previousReleases.length > 0 && (
            <div className="mt-10 grid grid-cols-1 gap-6 border-t border-hairline pt-8 lg:grid-cols-12 lg:gap-12">
              <div className="lg:col-span-5">
                <h2 className="font-sans text-sm font-semibold text-ink">
                  Previous versions
                </h2>
                <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
                  Earlier builds published on GitHub Releases. Download the CLI
                  archive where included.
                </p>
              </div>
              <div className="divide-y divide-hairline border-t border-ink lg:col-span-7">
                {previousReleases.map((release) => (
                  <div
                    key={release.tag}
                    className="grid grid-cols-2 items-center gap-3 py-3 text-xs sm:grid-cols-[5rem_7.5rem_5.5rem_minmax(0,1fr)]"
                  >
                    <span className="font-mono font-medium text-ink tabular-nums">
                      {release.tag}
                    </span>
                    <span className="text-muted-foreground">
                      {formatDate(release.publishedAt)}
                    </span>
                    <span className="hidden font-mono text-muted-foreground tabular-nums sm:inline">
                      {release.exeSize != null && release.exeSize > 0
                        ? formatBytes(release.exeSize)
                        : "—"}
                    </span>
                    <div className="col-span-2 flex flex-wrap items-center gap-4 sm:col-span-1 sm:justify-end">
                      {release.cliUrl && (
                        <a
                          href={release.cliUrl}
                          className="font-mono text-muted-foreground underline-offset-4 hover:text-accent hover:underline"
                        >
                          CLI .zip
                        </a>
                      )}
                      <a
                        href={release.exeUrl ?? release.htmlUrl}
                        target={release.exeUrl ? undefined : "_blank"}
                        rel={release.exeUrl ? undefined : "noreferrer"}
                        className="font-mono text-ink underline-offset-4 hover:text-accent hover:underline"
                      >
                        {release.exeUrl ? "Download .exe" : "View release"}
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Band 2 — Dark: Offline & privacy (our forte) */}
      <section
        id="offline"
        className="w-full scroll-mt-16 bg-canvas-bg text-canvas-ink"
      >
        <div className="page-container py-12 md:py-16 min-[1600px]:py-20">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="font-mono text-xs text-canvas-muted">
                Privacy by design
              </p>
              <h2 className="mt-2 font-sans text-2xl font-medium tracking-[-0.025em] md:text-[34px]">
                Works fully{" "}
                <em className="font-accent font-normal text-canvas-accent">
                  offline.
                </em>
              </h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-canvas-muted">
              Rule-based <code className="font-mono text-canvas-ink">ast</code>{" "}
              parsing only. Code is never imported, run, or sent to any AI.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-8 border-t border-canvas-hairline pt-8 md:grid-cols-3">
            {OFFLINE_MODES.map((mode) => (
              <div key={mode.num} className="space-y-3">
                <p className="font-mono text-xs text-canvas-accent">
                  {mode.num}
                </p>
                <h3 className="font-sans text-base font-semibold text-canvas-ink">
                  {mode.title}
                </h3>
                <ul className="space-y-1.5 text-sm leading-relaxed text-canvas-muted">
                  {mode.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Band 3 — Light: Command line (both modes) */}
      <section
        id="cli"
        className="w-full scroll-mt-16 bg-paper text-ink"
      >
        <div className="page-container grid grid-cols-1 items-start gap-10 py-12 lg:grid-cols-12 md:py-16 min-[1600px]:gap-16 min-[1600px]:py-20">
          <div className="space-y-5 lg:col-span-5">
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-muted-foreground">
                Offline terminal tool
              </p>
              <h2 className="font-sans text-2xl font-medium tracking-[-0.025em] md:text-[34px]">
                Command{" "}
                <em className="font-accent font-normal text-accent">line.</em>
              </h2>
              <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
                Same offline analysis without a browser or Python. Exit codes:{" "}
                <code className="font-mono text-ink">0</code> ok,{" "}
                <code className="font-mono text-ink">2</code> error.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border border-ink bg-surface-container-low px-4 py-3.5">
              <div className="space-y-0.5">
                <p className="font-mono text-xs font-medium text-ink">
                  codemap-cli-windows.zip
                </p>
                <p className="font-mono text-xs text-muted-foreground tabular-nums">
                  {latestCli
                    ? [latestCli.tag, formatBytes(latestCli.cliSize)]
                        .filter(Boolean)
                        .join(" · ")
                    : "Windows standalone"}
                </p>
              </div>
              <a
                href={latestCli?.cliUrl ?? RELEASES_URL}
                target={latestCli ? undefined : "_blank"}
                rel={latestCli ? undefined : "noreferrer"}
                className="inline-flex items-center gap-2 border border-ink bg-ink px-4 py-2 font-sans text-[13px] font-medium text-paper transition-colors hover:bg-transparent hover:text-ink"
              >
                {latestCli ? (
                  <Download className="size-4" strokeWidth={1.7} />
                ) : (
                  <ExternalLink className="size-3.5" strokeWidth={1.7} />
                )}
                {latestCli ? "Download CLI" : "Open releases"}
              </a>
            </div>
            {!isLocal && !isLoadingReleases && !loadFailed && !latestCli && (
              <p className="text-xs text-muted-foreground">
                No release includes the CLI yet.
              </p>
            )}

            <div className="space-y-2">
              <h3 className="font-sans text-sm font-semibold text-ink">
                Install (Windows)
              </h3>
              <ol className="divide-y divide-hairline border-t border-hairline text-xs leading-relaxed text-muted-foreground">
                {CLI_INSTALL_STEPS.map(({ num, body }) => (
                  <li key={num} className="flex gap-3 py-2.5">
                    <span className="shrink-0 font-mono text-accent tabular-nums">
                      {num}
                    </span>
                    <span>{body}</span>
                  </li>
                ))}
              </ol>
              <p className="pt-1 text-xs text-muted-foreground">
                Skip Path and run{" "}
                <code className="font-mono text-ink">.\codemap-cli.exe</code>.
                From source (Python 3.11+):{" "}
                <code className="font-mono text-ink">
                  python -m backend.cli analyze &lt;folder&gt;
                </code>
                .
              </p>
            </div>
          </div>

          <div className="space-y-3 lg:col-span-7">
            <h3 className="font-sans text-sm font-semibold text-ink">
              Commands
            </h3>
            {CLI_EXAMPLES.map(({ command, about }) => (
              <CommandBlock key={command} command={command} about={about} />
            ))}
          </div>
        </div>
      </section>

      {/* Band 4 — Dark: Compact tabs & input rules */}
      <section
        id="rules"
        className="w-full scroll-mt-16 bg-canvas-bg text-canvas-ink"
      >
        <div className="page-container py-12 md:py-16">
          <h2 className="font-sans text-2xl font-medium tracking-[-0.025em] md:text-[32px]">
            Tabs &amp;{" "}
            <em className="font-accent font-normal text-canvas-accent">
              input rules.
            </em>
          </h2>
          <div className="mt-7 grid grid-cols-1 gap-x-8 gap-y-5 border-t border-canvas-hairline pt-7 sm:grid-cols-2 lg:grid-cols-4">
            {ANALYSIS_VIEWS.map((view) => (
              <div key={view.title}>
                <h3 className="font-sans text-sm font-semibold text-canvas-ink">
                  {view.title}
                </h3>
                <p className="mt-0.5 text-xs leading-relaxed text-canvas-muted">
                  {view.about}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-10 grid grid-cols-1 gap-8 border-t border-canvas-hairline pt-8 md:grid-cols-3">
            <div className="space-y-1.5">
              <h3 className="font-sans text-sm font-semibold text-canvas-ink">
                Sources
              </h3>
              <p className="text-xs leading-relaxed text-canvas-muted">
                Public GitHub, GitLab, Bitbucket, and Codeberg repos (branch
                links +{" "}
                <code className="font-mono text-canvas-ink">owner/repo</code>),{" "}
                <code className="font-mono text-canvas-ink">.zip</code>{" "}
                archives, dropped/selected folders
                {isLocal ? ", and local paths." : "."}
              </p>
            </div>
            <div className="space-y-1.5">
              <h3 className="font-sans text-sm font-semibold text-canvas-ink">
                Files
              </h3>
              <p className="text-xs leading-relaxed text-canvas-muted">
                Reads{" "}
                <code className="font-mono text-canvas-ink">.py</code> and{" "}
                <code className="font-mono text-canvas-ink">.pyi</code>. Skips{" "}
                <code className="font-mono text-canvas-ink">
                  {IGNORED_DIRS_LABEL}
                </code>
                .
              </p>
            </div>
            <div className="space-y-1.5">
              <h3 className="font-sans text-sm font-semibold text-canvas-ink">
                Limits
              </h3>
              <p className="text-xs leading-relaxed text-canvas-muted">
                Up to{" "}
                <code className="font-mono text-canvas-ink">5,000</code>{" "}
                <code className="font-mono text-canvas-ink">.py</code> files.{" "}
                <code className="font-mono text-canvas-ink">4 MB</code> cloud
                web/CI uploads;{" "}
                <code className="font-mono text-canvas-ink">50 MB</code>{" "}
                compressed /{" "}
                <code className="font-mono text-canvas-ink">100 MB</code>{" "}
                extracted for Git and local uploads; no limit on local paths.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Band 5 — Light: Cloud CI integration (Cloud) OR brief web app note (Local) */}
      <section
        id="ci-integration"
        className="w-full scroll-mt-16 border-t border-hairline bg-paper text-ink"
      >
        <div className="page-container py-12 md:py-14">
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
            <div className="grid grid-cols-1 items-start gap-8 md:grid-cols-12 min-[1600px]:gap-14">
              <div className="space-y-2.5 md:col-span-6">
                <h2 className="font-sans text-2xl font-medium tracking-[-0.025em] text-ink md:text-3xl">
                  GitHub Actions{" "}
                  <em className="font-accent font-normal text-accent">CI.</em>
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Run on push, PR, release, or manual trigger. One{" "}
                  <span className="font-medium text-ink">All projects</span> key
                  (without{" "}
                  <code className="font-mono text-xs text-ink">project_id</code>
                  ) works across repos automatically.
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  <span className="font-medium text-ink">Private repos:</span>{" "}
                  use <span className="font-medium text-ink">Upload ZIP</span>{" "}
                  (max 4 MB on hosted cloud; add{" "}
                  <code className="font-mono text-ink">contents: read</code> if
                  restricted).{" "}
                  <span className="font-medium text-ink">Pull by URL</span> is
                  public-only (HTTP 400 on private).
                </p>
              </div>
              <div className="space-y-4 md:col-span-6">
                <ol className="space-y-2 text-sm leading-relaxed text-muted-foreground">
                  <li>
                    <span className="mr-2 font-mono text-xs text-accent">
                      01
                    </span>
                    {isAuthenticated ? "Create a " : "Sign in and create a "}
                    <code className="font-mono text-xs text-ink">cm_...</code>{" "}
                    key in{" "}
                    <span className="font-medium text-ink">CI / Keys</span>.
                  </li>
                  <li>
                    <span className="mr-2 font-mono text-xs text-accent">
                      02
                    </span>
                    Save it as{" "}
                    <code className="font-mono text-xs text-ink">
                      CODEMAP_API_KEY
                    </code>{" "}
                    in GitHub secrets.
                  </li>
                  <li>
                    <span className="mr-2 font-mono text-xs text-accent">
                      03
                    </span>
                    Commit{" "}
                    <code className="font-mono text-xs text-ink">
                      .github/workflows/codemap.yml
                    </code>{" "}
                    from CI / Keys.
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
