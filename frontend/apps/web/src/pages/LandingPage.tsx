import { useState, type FormEvent } from "react"
import { PageShell } from "@/components/PageShell"
import {
  ConstellationCompass,
  AstrolabeCycle,
  LayeredPrism,
} from "@/components/Illustrations"
import { WEB_APP_URL, isLocalMode } from "@/config/mode"
import { RELEASES_URL } from "@/api/releases"
import type { PendingImport } from "@/App"

interface LandingPageProps {
  isAuthenticated?: boolean
  onNavigateLogin?: () => void
  onNavigateDashboard?: (preset?: PendingImport) => void
  onNavigateDocs?: (section?: "ci") => void
  onNavigateIntegrations?: () => void
  onSignOut?: () => void
}

export function LandingPage({
  isAuthenticated = false,
  onNavigateLogin,
  onNavigateDashboard,
  onNavigateDocs,
  onNavigateIntegrations,
  onSignOut,
}: LandingPageProps) {
  const [repoInput, setRepoInput] = useState("")
  const isLocal = isLocalMode()
  const needsSignIn = !isLocal && !isAuthenticated

  const openCiInfo = () => {
    if (!isLocal && isAuthenticated && onNavigateIntegrations) {
      onNavigateIntegrations()
      return
    }
    onNavigateDocs?.("ci")
  }

  const handleAnalyzeSubmit = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = repoInput.trim()
    onNavigateDashboard?.(
      trimmed ? { tab: "GIT", repo: trimmed } : { tab: "GIT" }
    )
  }

  return (
    <PageShell
      isAuthenticated={isAuthenticated}
      activePage="landing"
      onNavigateLanding={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      onNavigateLogin={onNavigateLogin}
      onNavigateDashboard={() => onNavigateDashboard?.()}
      onNavigateDocs={() => onNavigateDocs?.()}
      onNavigateIntegrations={onNavigateIntegrations}
      onSignOut={onSignOut}
    >
      {/* Band 1 — Light: Image left, text right */}
      <section id="overview" className="w-full bg-paper text-ink">
        <div className="page-container grid min-h-[480px] grid-cols-1 items-center gap-12 py-16 md:grid-cols-2 md:py-24 min-[1600px]:min-h-[580px] min-[1600px]:gap-16 min-[1600px]:py-28 min-[1920px]:min-h-[680px] min-[1920px]:gap-20">
          <ConstellationCompass className="mx-auto h-auto w-full max-w-[440px] min-[1600px]:max-w-[560px] min-[1920px]:max-w-[660px] min-[2240px]:max-w-[740px]" />

          <div className="max-w-md md:ml-auto md:text-right min-[1600px]:max-w-lg min-[1920px]:max-w-xl">
            <h1 className="font-sans text-[38px] leading-[1.06] font-medium tracking-[-0.03em] text-ink md:text-[50px] min-[1600px]:text-[56px] min-[1920px]:text-[64px]">
              Understand any Python project{" "}
              <em className="font-accent font-normal text-accent">
                like a map.
              </em>
            </h1>
            <p className="mt-4 text-[15px] leading-[1.7] text-muted-foreground">
              Explore dependency and call graphs, spot circular imports and dead
              code, and inspect symbols from a Git repository, ZIP archive, or
              folder.
            </p>

            <form
              onSubmit={handleAnalyzeSubmit}
              className="mt-7 flex flex-wrap gap-2 md:justify-end"
            >
              <input
                type="text"
                value={repoInput}
                onChange={(e) => setRepoInput(e.target.value)}
                placeholder="owner/repo or Git URL"
                aria-label="Public Git repository URL or owner/repo"
                className="h-10 w-56 font-mono text-xs min-[1600px]:w-68 min-[1920px]:w-76"
              />
              <button
                type="submit"
                className="h-10 cursor-pointer border border-ink bg-ink px-5 font-sans text-[13px] font-medium text-paper transition-colors hover:bg-transparent hover:text-ink"
              >
                {needsSignIn ? "Sign in to analyze →" : "Analyze →"}
              </button>
            </form>

            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground md:justify-end">
              <button
                type="button"
                onClick={() => onNavigateDashboard?.({ tab: "ZIP" })}
                className="cursor-pointer underline-offset-4 hover:text-accent hover:underline"
              >
                ZIP archive
              </button>
              <button
                type="button"
                onClick={() => onNavigateDashboard?.({ tab: "LOCAL" })}
                className="cursor-pointer underline-offset-4 hover:text-accent hover:underline"
              >
                {isLocal ? "Local folder" : "Upload folder"}
              </button>
              {needsSignIn && <span>Sign in required for cloud runs.</span>}
            </div>
          </div>
        </div>
      </section>

      {/* Band 2 — Dark: Text left, image right */}
      <section id="features" className="w-full bg-canvas-bg text-canvas-ink">
        <div className="page-container grid min-h-[440px] grid-cols-1 items-center gap-12 py-16 md:grid-cols-2 md:py-24 min-[1600px]:min-h-[520px] min-[1600px]:gap-16 min-[1600px]:py-28 min-[1920px]:gap-20">
          <div className="order-2 max-w-md md:order-1 min-[1600px]:max-w-lg min-[1920px]:max-w-xl">
            <h2 className="font-sans text-3xl leading-[1.1] font-medium tracking-[-0.03em] md:text-[38px] min-[1600px]:text-[44px] min-[1920px]:text-[50px]">
              See every import, call, and{" "}
              <em className="font-accent font-normal text-canvas-accent">
                tangle
              </em>{" "}
              in one view.
            </h2>
            <p className="mt-4 text-[15px] leading-[1.7] text-canvas-muted">
              Navigate an inherited codebase with interactive maps, a complexity
              heatmap, and plain-language docs for every function.
            </p>
            <div className="mt-6 space-y-2.5 border-t border-canvas-hairline pt-5 text-xs text-canvas-muted">
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-canvas-accent">01</span>
                <span>
                  Import, call, and class graphs you can group by folder
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-canvas-accent">02</span>
                <span>
                  Circular dependency, complexity, and dead code findings
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-canvas-accent">03</span>
                <span>
                  Code docs, a downloadable project guide, and JSON export
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-canvas-accent">04</span>
                <span>
                  {isLocal
                    ? "Multi-branch Git refresh with local run history"
                    : "Branch refresh, run history, and GitHub Actions CI"}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateDashboard?.()}
              className="mt-7 cursor-pointer border border-canvas-ink bg-transparent px-6 py-2.5 font-sans text-[13px] font-medium text-canvas-ink transition-colors hover:bg-canvas-ink hover:text-canvas-bg"
            >
              Open workspace →
            </button>
          </div>

          <AstrolabeCycle className="order-1 mx-auto h-auto w-full max-w-[440px] md:order-2 min-[1600px]:max-w-[560px] min-[1920px]:max-w-[660px] min-[2240px]:max-w-[740px]" />
        </div>
      </section>

      {/* Band 3 — Light: Image left, text right */}
      <section id="privacy" className="w-full bg-paper text-ink">
        <div className="page-container grid min-h-[400px] grid-cols-1 items-center gap-12 py-16 md:grid-cols-2 md:py-24 min-[1600px]:min-h-[480px] min-[1600px]:gap-16 min-[1600px]:py-28 min-[1920px]:gap-20">
          <LayeredPrism className="mx-auto h-auto w-full max-w-[440px] min-[1600px]:max-w-[560px] min-[1920px]:max-w-[660px] min-[2240px]:max-w-[740px]" />

          <div className="max-w-md md:ml-auto md:text-right min-[1600px]:max-w-lg min-[1920px]:max-w-xl">
            <h2 className="font-sans text-3xl leading-[1.1] font-medium tracking-[-0.03em] text-ink md:text-[38px] min-[1600px]:text-[44px] min-[1920px]:text-[50px]">
              Read safely.{" "}
              <em className="font-accent font-normal text-accent">
                Never execute
              </em>{" "}
              code.
            </h2>
            <p className="mt-4 text-[15px] leading-[1.7] text-muted-foreground">
              Built on Python&apos;s AST parser, CodeMap analyzes syntax without
              importing or running your project. Temporary ZIP extractions and
              cloned repositories are deleted immediately after analysis.
            </p>
            <button
              type="button"
              onClick={() => onNavigateDocs?.()}
              className="mt-7 cursor-pointer border border-ink bg-transparent px-6 py-2.5 font-sans text-[13px] font-medium text-ink transition-colors hover:bg-ink hover:text-paper"
            >
              Read documentation →
            </button>
          </div>
        </div>
      </section>

      {/* Band 4 — Dark: Local & Cloud Modes */}
      <section id="modes" className="w-full bg-canvas-bg text-canvas-ink">
        <div className="page-container py-16 md:py-20 min-[1600px]:py-24">
          {isLocal ? (
            <div className="flex flex-col justify-between gap-8 md:flex-row md:items-end">
              <div className="max-w-lg min-[1600px]:max-w-xl">
                <p className="text-xs font-medium text-canvas-muted">
                  Offline desktop workspace
                </p>
                <h2 className="mt-2 font-sans text-2xl font-medium tracking-[-0.025em] md:text-3xl">
                  Your analyses stay{" "}
                  <em className="font-accent font-normal">on your machine.</em>
                </h2>
                <p className="mt-3 text-sm leading-[1.7] text-canvas-muted">
                  No account needed. Direct folder paths work without uploading
                  files, and run history is stored locally beside the app.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onNavigateDashboard?.()}
                  className="cursor-pointer border border-canvas-ink bg-transparent px-6 py-2 font-sans text-[13px] font-medium text-canvas-ink transition-colors hover:bg-canvas-ink hover:text-canvas-bg"
                >
                  Open workspace →
                </button>
                <a
                  href={RELEASES_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-xs text-canvas-muted underline-offset-4 hover:text-canvas-ink hover:underline"
                >
                  Releases →
                </a>
                {WEB_APP_URL && (
                  <a
                    href={WEB_APP_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-xs text-canvas-muted underline-offset-4 hover:text-canvas-ink hover:underline"
                  >
                    Cloud web app →
                  </a>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-12 md:grid-cols-2">
              <div>
                <p className="text-xs font-medium text-canvas-muted">
                  Windows app
                </p>
                <h2 className="mt-2 font-sans text-2xl font-medium tracking-[-0.025em]">
                  Keep everything{" "}
                  <em className="font-accent font-normal">on your machine.</em>
                </h2>
                <p className="mt-3 max-w-sm text-sm leading-[1.7] text-canvas-muted min-[1600px]:max-w-lg">
                  Download CodeMap for Windows to analyze folders, ZIPs, or Git
                  repos on your computer with no account required, or use the
                  command-line version in a terminal.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigateDocs?.()}
                  className="mt-6 cursor-pointer border border-canvas-ink bg-transparent px-6 py-2 font-sans text-[13px] font-medium text-canvas-ink transition-colors hover:bg-canvas-ink hover:text-canvas-bg"
                >
                  Windows downloads →
                </button>
              </div>

              <div className="border-t border-canvas-hairline pt-10 md:border-t-0 md:border-l md:pt-0 md:pl-12">
                <p className="text-xs font-medium text-canvas-muted">Web app</p>
                <h2 className="mt-2 font-sans text-2xl font-medium tracking-[-0.025em]">
                  Save and automate{" "}
                  <em className="font-accent font-normal">your analyses.</em>
                </h2>
                <p className="mt-3 max-w-sm text-sm leading-[1.7] text-canvas-muted min-[1600px]:max-w-lg">
                  Sign in for saved run history, multi-branch refresh, and
                  automatic updates from GitHub Actions.
                </p>
                <div className="mt-6 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={
                      isAuthenticated
                        ? () => onNavigateDashboard?.()
                        : onNavigateLogin
                    }
                    className="cursor-pointer border border-canvas-ink bg-transparent px-6 py-2 font-sans text-[13px] font-medium text-canvas-ink transition-colors hover:bg-canvas-ink hover:text-canvas-bg"
                  >
                    {isAuthenticated ? "Open workspace" : "Sign in"}
                  </button>
                  <button
                    type="button"
                    onClick={openCiInfo}
                    className="cursor-pointer font-mono text-xs text-canvas-muted underline-offset-4 hover:text-canvas-ink hover:underline"
                  >
                    GitHub Actions CI →
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </PageShell>
  )
}
