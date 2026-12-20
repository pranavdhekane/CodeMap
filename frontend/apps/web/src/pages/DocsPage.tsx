import { useEffect, useState } from "react"
import { Download, ExternalLink } from "lucide-react"
import { Navbar } from "@/sections/Navbar/Navbar"
import { Footer } from "@/sections/Footer/Footer"
import { APP_VERSION, WEB_APP_URL, isLocalMode } from "@/config/mode"
import { fetchReleases, RELEASES_URL, type AppRelease } from "@/api/releases"

interface DocsPageProps {
  isAuthenticated?: boolean
  onNavigateLanding?: () => void
  onNavigateLogin?: () => void
  onNavigateDashboard?: () => void
  onSignOut?: () => void
}

function formatBytes(bytes: number | null): string | null {
  if (!bytes || bytes <= 0) return null
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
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

const FEATURES = [
  [
    "Dependency & call graphs",
    "Explore how modules import each other and how functions connect in an interactive map.",
  ],
  [
    "Issues & code quality",
    "Spot circular dependencies, unused imports, dead code, and recursion grouped by severity.",
  ],
  [
    "Symbols & export",
    "Search files, classes, functions, and metrics, then download the full result as JSON.",
  ],
] as const

export function DocsPage({
  isAuthenticated = false,
  onNavigateLanding,
  onNavigateLogin,
  onNavigateDashboard,
  onSignOut,
}: DocsPageProps) {
  const isLocal = isLocalMode()
  const [releases, setReleases] = useState<AppRelease[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)

  useEffect(() => {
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
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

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
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-paper font-sans text-ink antialiased">
      <Navbar
        isAuthenticated={isAuthenticated}
        activePage="docs"
        onNavigateLanding={onNavigateLanding}
        onNavigateLogin={onNavigateLogin}
        onNavigateDashboard={onNavigateDashboard}
        onSignOut={onSignOut}
      />

      <main className="flex-1">
        {/* Band 1 — Light: Overview + Windows downloads (web) or quick reference (local) */}
        <section className="w-full bg-paper text-ink">
          <div className="mx-auto max-w-6xl px-5 py-14 md:px-8 md:py-20">
            <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <p className="mb-3 inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
                  <span
                    className="size-1.5 rounded-full bg-accent"
                    aria-hidden="true"
                  />
                  {isLocal ? "Guide" : "Docs & download"}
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
                      Understand Python projects{" "}
                      <em className="font-accent font-normal text-accent">
                        online or offline.
                      </em>
                    </>
                  )}
                </h1>
                <p className="mt-4 max-w-lg text-[15px] leading-[1.7] text-muted-foreground">
                  {isLocal
                    ? "CodeMap analyzes Python projects privately on your machine and opens directly in your browser. No account is needed, and your code is never executed."
                    : "CodeMap maps how files, classes, and functions connect inside any Python project—without ever running your code. Use it right here in your browser or download the Windows app for offline use."}
                </p>
                {isLocal && APP_VERSION !== "dev" && (
                  <p className="mt-5 inline-flex items-center gap-2 border border-hairline bg-surface-container-low px-3 py-1.5 font-mono text-xs text-ink">
                    <span>Version {APP_VERSION}</span>
                    {hasUpdate && latest && (
                      <span className="text-accent">
                        · {latest.tag} available
                      </span>
                    )}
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
                  {isLocal && WEB_APP_URL && (
                    <a
                      href={WEB_APP_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 border border-hairline px-5 py-2.5 font-sans text-[13px] font-medium text-ink transition-colors hover:border-ink"
                    >
                      Open web app
                      <ExternalLink className="size-3.5" strokeWidth={1.7} />
                    </a>
                  )}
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
                  <div className="border-b border-hairline pb-4">
                    <span className="font-mono text-xs text-muted-foreground uppercase">
                      Quick reference &amp; updates
                    </span>
                  </div>
                  <ol className="space-y-3 pt-5 text-sm leading-relaxed text-muted-foreground">
                    <li>
                      <span className="mr-2 font-mono text-xs text-accent">
                        01
                      </span>
                      Open your workspace and choose a folder path, browse a
                      folder, upload a{" "}
                      <code className="font-mono text-xs text-ink">.zip</code>,
                      or enter a public Git link.
                    </li>
                    <li>
                      <span className="mr-2 font-mono text-xs text-accent">
                        02
                      </span>
                      Inspect the dependency map, call graph, findings, and
                      symbols. Export results as JSON anytime.
                    </li>
                    <li>
                      <span className="mr-2 font-mono text-xs text-accent">
                        03
                      </span>
                      Your analyses stay saved beside the app. Close the app
                      window when you are finished.
                    </li>
                  </ol>
                  <div className="mt-5 space-y-2.5 border-t border-hairline pt-4">
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {hasUpdate && latest
                        ? `Version ${latest.tag} is available. Close the running app window, download the new file, and replace CodeMap.exe in the same folder to keep your saved projects.`
                        : "To update later, close the running app window, download the newest CodeMap.exe, and replace it in the same folder to keep your saved projects."}
                    </p>
                    <a
                      href={hasUpdate && latest?.exeUrl ? latest.exeUrl : RELEASES_URL}
                      target={hasUpdate && latest?.exeUrl ? undefined : "_blank"}
                      rel={hasUpdate && latest?.exeUrl ? undefined : "noreferrer"}
                      className="inline-flex items-center gap-1.5 font-mono text-xs text-ink underline-offset-4 hover:text-accent hover:underline"
                    >
                      {hasUpdate && latest
                        ? `Download ${latest.tag}`
                        : "Check all versions →"}
                    </a>
                  </div>
                </div>
              ) : (
                <div className="border border-ink bg-surface-white p-6 md:p-7 lg:col-span-6">
                  <div className="flex items-center justify-between gap-3 border-b border-hairline pb-4">
                    <span className="font-mono text-xs text-muted-foreground uppercase">
                      Download for Windows
                    </span>
                    {latest && (
                      <span className="border border-hairline bg-surface-container-low px-2 py-0.5 font-mono text-xs font-medium text-ink">
                        {latest.tag}
                      </span>
                    )}
                  </div>

                  {isLoading ? (
                    <p className="py-8 font-mono text-xs text-muted-foreground">
                      Loading available versions…
                    </p>
                  ) : loadFailed || !latest ? (
                    <div className="space-y-4 py-6">
                      <p className="text-sm leading-relaxed text-muted-foreground">
                        {loadFailed
                          ? "Could not load version details right now. View all available downloads below."
                          : "No Windows release is published yet. Check back soon."}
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
                          {latest.body}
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
                        <li>3. Close the window when you are done.</li>
                      </ol>
                    </div>
                  )}
                </div>
              )}
            </div>

            {!isLocal && previousReleases.length > 0 && (
              <div className="mt-12 border-t border-hairline pt-8">
                <h2 className="font-mono text-xs text-muted-foreground uppercase">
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

        {/* Band 2 — Dark: What you get */}
        <section className="w-full bg-canvas-bg text-canvas-ink">
          <div className="mx-auto max-w-6xl px-5 py-14 md:px-8 md:py-20">
            <p className="mb-3 inline-flex items-center gap-2 text-xs font-medium text-canvas-muted">
              <span
                className="size-1.5 rounded-full bg-canvas-accent"
                aria-hidden="true"
              />
              What CodeMap shows
            </p>
            <h2 className="font-sans text-3xl leading-[1.1] font-medium tracking-[-0.03em] md:text-[36px]">
              Everything inside{" "}
              <em className="font-accent font-normal text-canvas-accent">
                one view.
              </em>
            </h2>

            <div className="mt-10 grid grid-cols-1 gap-8 border-t border-canvas-hairline pt-8 md:grid-cols-3">
              {FEATURES.map(([title, desc], idx) => (
                <div key={title} className="space-y-2">
                  <p className="font-mono text-xs text-canvas-accent">
                    0{idx + 1}
                  </p>
                  <h3 className="font-sans text-base font-medium text-canvas-ink">
                    {title}
                  </h3>
                  <p className="text-sm leading-[1.7] text-canvas-muted">
                    {desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Band 3 — Light: Supported inputs & privacy */}
        <section className="w-full bg-paper text-ink">
          <div className="mx-auto max-w-6xl px-5 py-14 md:px-8 md:py-20">
            <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
              <div>
                <h2 className="font-sans text-2xl font-medium tracking-[-0.025em] text-ink">
                  Ways to add a project
                </h2>
                <ul className="mt-4 space-y-2.5 text-sm leading-[1.7] text-muted-foreground">
                  <li>
                    <span className="font-medium text-ink">Public Git repo</span>{" "}
                    — paste a repository link or{" "}
                    <code className="font-mono text-xs text-ink">
                      owner/repo
                    </code>
                    .
                  </li>
                  <li>
                    <span className="font-medium text-ink">ZIP archive</span> —
                    upload a{" "}
                    <code className="font-mono text-xs text-ink">.zip</code>{" "}
                    containing your Python project.
                  </li>
                  <li>
                    <span className="font-medium text-ink">Folder</span> —{" "}
                    {isLocal
                      ? "enter a folder path on your computer or pick one directly."
                      : "select a folder from your computer to analyze its Python files."}
                  </li>
                </ul>
              </div>

              <div className="border-t border-hairline pt-8 md:border-t-0 md:border-l md:pt-0 md:pl-10">
                <h2 className="font-sans text-2xl font-medium tracking-[-0.025em] text-ink">
                  Privacy first
                </h2>
                <p className="mt-4 text-sm leading-[1.7] text-muted-foreground">
                  {isLocal
                    ? "Your project stays on your computer. CodeMap reads syntax only—it never imports or runs your code. Results are saved beside the app so you can remove them anytime."
                    : "CodeMap reads syntax only—it never imports or runs your code. Uploaded archives and downloaded repositories are removed immediately after analysis finishes."}
                </p>
                <p className="mt-3 text-xs text-muted-foreground">
                  AI explanations are optional and off by default.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer
        onNavigateDocs={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      />
    </div>
  )
}
