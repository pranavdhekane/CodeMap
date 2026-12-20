import { useState, type FormEvent } from "react"
import { Navbar } from "@/sections/Navbar/Navbar"
import { Footer } from "@/sections/Footer/Footer"
import {
  ConstellationCompass,
  AstrolabeCycle,
  LayeredPrism,
} from "@/components/Illustrations"
import { isLocalMode } from "@/config/mode"
import type { PendingImport } from "@/App"

interface LandingPageProps {
  onNavigateLogin?: () => void
  onNavigateDashboard?: (preset?: PendingImport) => void
}

export function LandingPage({
  onNavigateLogin,
  onNavigateDashboard,
}: LandingPageProps) {
  const [repoInput, setRepoInput] = useState("")
  const isLocal = isLocalMode()

  const handleAnalyzeSubmit = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = repoInput.trim()
    onNavigateDashboard?.(trimmed ? { tab: "GIT", repo: trimmed } : { tab: "GIT" })
  }

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-paper font-sans text-ink antialiased">
      <Navbar
        onNavigateLogin={onNavigateLogin}
        onNavigateDashboard={() => onNavigateDashboard?.()}
      />

      <main className="flex-1">
        {/* Band 1 — Light: What CodeMap is + instant input */}
        <section id="map" className="w-full bg-paper text-ink">
          <div className="mx-auto grid min-h-[480px] max-w-6xl grid-cols-1 items-center gap-12 px-5 py-16 md:grid-cols-2 md:px-8 md:py-24">
            <ConstellationCompass className="mx-auto h-auto w-full max-w-[440px]" />

            <div className="max-w-md md:ml-auto md:text-right">
              <p className="mb-3 inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
                Python codebase visualizer
              </p>
              <h1 className="font-sans text-[38px] leading-[1.06] font-medium tracking-[-0.03em] text-ink md:text-[50px]">
                Understand any Python project{" "}
                <em className="font-accent font-normal text-accent">
                  like a map.
                </em>
              </h1>
              <p className="mt-4 text-[15px] leading-[1.7] text-muted-foreground">
                CodeMap reads Python source files and shows how modules, classes, and functions connect—flagging circular dependencies, dead code, and unused imports without running your code.
              </p>

              <form
                onSubmit={handleAnalyzeSubmit}
                className="mt-7 flex flex-wrap gap-2 md:justify-end"
              >
                <input
                  type="text"
                  value={repoInput}
                  onChange={(e) => setRepoInput(e.target.value)}
                  placeholder="user/repo or git URL"
                  aria-label="Public Git repository URL or owner/repo"
                  className="h-10 w-52 font-mono text-xs"
                />
                <button
                  type="submit"
                  className="h-10 cursor-pointer border border-ink bg-ink px-6 font-sans text-[13px] font-medium text-paper transition-colors hover:bg-transparent hover:text-ink"
                >
                  Analyze →
                </button>
              </form>

              <div className="mt-4 flex flex-wrap gap-5 text-xs text-muted-foreground md:justify-end">
                <button
                  type="button"
                  onClick={() => onNavigateDashboard?.({ tab: "ZIP" })}
                  className="cursor-pointer underline-offset-4 hover:text-accent hover:underline"
                >
                  Upload .zip
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateDashboard?.({ tab: "LOCAL" })}
                  className="cursor-pointer underline-offset-4 hover:text-accent hover:underline"
                >
                  Open local folder
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Band 2 — Dark: How it works & what it finds */}
        <section id="cycles" className="w-full bg-canvas-bg text-canvas-ink">
          <div className="mx-auto grid min-h-[440px] max-w-6xl grid-cols-1 items-center gap-12 px-5 py-16 md:grid-cols-2 md:px-8 md:py-24">
            <div className="order-2 max-w-md md:order-1">
              <p className="mb-3 inline-flex items-center gap-2 text-xs font-medium text-canvas-muted">
                <span className="size-1.5 rounded-full bg-canvas-accent" aria-hidden="true" />
                What you get
              </p>
              <h2 className="font-sans text-3xl leading-[1.1] font-medium tracking-[-0.03em] md:text-[38px]">
                See every import, call, and{" "}
                <em className="font-accent font-normal text-canvas-accent">
                  tangle
                </em>{" "}
                in one view.
              </h2>
              <p className="mt-4 text-[15px] leading-[1.7] text-canvas-muted">
                New to an inherited codebase? Explore interactive dependency and call graphs, inspect function signatures and metrics, review findings by severity, and export everything as JSON.
              </p>
              <div className="mt-6 space-y-2 border-t border-canvas-hairline pt-5 text-xs text-canvas-muted">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-canvas-accent">01</span>
                  <span>Import and call graphs with node inspection</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-canvas-accent">02</span>
                  <span>Circular dependency, recursion, and dead code flags</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-canvas-accent">03</span>
                  <span>Searchable files, symbols, and JSON export</span>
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

            <AstrolabeCycle className="order-1 mx-auto h-auto w-full max-w-[440px] md:order-2" />
          </div>
        </section>

        {/* Band 3 — Light: Static & Private */}
        <section id="local" className="w-full bg-paper text-ink">
          <div className="mx-auto grid min-h-[400px] max-w-6xl grid-cols-1 items-center gap-12 px-5 py-16 md:grid-cols-2 md:px-8 md:py-24">
            <LayeredPrism className="mx-auto h-auto w-full max-w-[440px]" />

            <div className="max-w-md md:ml-auto md:text-right">
              <p className="mb-3 inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
                Private by design
              </p>
              <h2 className="font-sans text-3xl leading-[1.1] font-medium tracking-[-0.03em] text-ink md:text-[38px]">
                Read safely.{" "}
                <em className="font-accent font-normal text-accent">
                  Never execute
                </em>{" "}
                code.
              </h2>
              <p className="mt-4 text-[15px] leading-[1.7] text-muted-foreground">
                Built on Python&apos;s AST parser, CodeMap analyzes syntax without importing or running your project. Temporary ZIP extractions and cloned repositories are deleted right after analysis finishes.
              </p>
              <button
                type="button"
                onClick={() => onNavigateDashboard?.({ tab: "LOCAL" })}
                className="mt-7 cursor-pointer border border-ink bg-transparent px-6 py-2.5 font-sans text-[13px] font-medium text-ink transition-colors hover:bg-ink hover:text-paper"
              >
                Use a local folder
              </button>
            </div>
          </div>
        </section>

        {/* Band 4 — Dark: Local & Cloud Modes */}
        <section id="modes" className="w-full bg-canvas-bg text-canvas-ink">
          <div className="mx-auto max-w-6xl px-5 py-16 md:px-8 md:py-20">
            <div className="grid grid-cols-1 gap-12 md:grid-cols-2">
              <div>
                <p className="inline-flex items-center gap-2 text-xs font-medium text-canvas-muted">
                  <span className="size-1.5 rounded-full bg-canvas-accent" />
                  Local mode
                </p>
                <h2 className="mt-3 font-sans text-2xl font-medium tracking-[-0.025em]">
                  Keep everything{" "}
                  <em className="font-accent font-normal">on your machine.</em>
                </h2>
                <p className="mt-3 max-w-sm text-sm leading-[1.7] text-canvas-muted">
                  No sign-in required. Point directly at any folder on disk, upload ZIPs, or import public Git repos, stored in local SQLite.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigateDashboard?.()}
                  className="mt-6 cursor-pointer border border-canvas-ink bg-transparent px-6 py-2 font-sans text-[13px] font-medium text-canvas-ink transition-colors hover:bg-canvas-ink hover:text-canvas-bg"
                >
                  Open workspace
                </button>
              </div>

              <div className="border-t border-canvas-hairline pt-10 md:border-t-0 md:border-l md:pt-0 md:pl-12">
                <p className="inline-flex items-center gap-2 text-xs font-medium text-canvas-muted">
                  <span className="size-1.5 rounded-full bg-canvas-ink" />
                  Cloud mode
                </p>
                <h2 className="mt-3 font-sans text-2xl font-medium tracking-[-0.025em]">
                  Save and revisit{" "}
                  <em className="font-accent font-normal">your analyses.</em>
                </h2>
                <p className="mt-3 max-w-sm text-sm leading-[1.7] text-canvas-muted">
                  Sign in for private per-account history with browser folder uploads, ZIP archives, public Git imports, and JSON export.
                </p>
                {!isLocal ? (
                  <button
                    type="button"
                    onClick={onNavigateLogin}
                    className="mt-6 cursor-pointer border border-canvas-ink bg-transparent px-6 py-2 font-sans text-[13px] font-medium text-canvas-ink transition-colors hover:bg-canvas-ink hover:text-canvas-bg"
                  >
                    Sign in
                  </button>
                ) : (
                  <p className="mt-6 text-xs text-canvas-muted">
                    Available when configured in cloud mode.
                  </p>
                )}
              </div>
            </div>
            <p className="mt-12 border-t border-canvas-hairline pt-5 text-xs text-canvas-muted">
              AI explanations are optional and off by default. Core analysis is fully rule-based.
            </p>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}
