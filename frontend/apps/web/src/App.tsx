import { useEffect, useState } from "react"
import { LandingPage } from "@/pages/LandingPage"
import { DocsPage } from "@/pages/DocsPage"
import { LoginPage } from "@/pages/LoginPage"
import { DashboardPage } from "@/pages/DashboardPage"
import { AnalysisPage } from "@/pages/AnalysisPage"
import { IntegrationsPage } from "@/pages/IntegrationsPage"
import { ScrollToTopButton } from "@/components/ScrollToTopButton"
import {
  getCurrentUser,
  getStoredToken,
  hasFreshSession,
  signOut,
} from "@/api/auth"
import { fetchBackendMode } from "@/api/projects"
import { isLocalMode } from "@/config/mode"
import {
  type PageId,
  PAGE_ROUTES,
  resolvePageFromHash,
  getRedirectForPage,
} from "@/config/routes"

function setWindowHash(hash: string): void {
  if (typeof window !== "undefined" && window.location.hash !== hash) {
    if (hash === "") {
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${window.location.search}`
      )
    } else {
      window.location.assign(hash)
    }
  }
}

function getProjectIdFromHash(hash: string): string | null {
  try {
    const qIndex = hash.indexOf("?")
    if (qIndex !== -1) {
      const params = new URLSearchParams(hash.substring(qIndex))
      const paramVal = params.get("id") || params.get("project")
      if (paramVal) return paramVal
    }
    const match = hash.match(/#\/?analysis\/(\d+)/)
    if (match && match[1]) {
      return match[1]
    }
  } catch {
    // ignore malformed hash
  }
  return null
}

export interface PendingImport {
  tab: "ZIP" | "GIT" | "LOCAL"
  repo?: string
}

function resolveInitialPage(isLocal: boolean): PageId {
  if (typeof window === "undefined") return "landing"
  if (
    !window.location.hash &&
    window.location.pathname.replace(/\/+$/, "").toLowerCase() === "/docs"
  ) {
    return "docs"
  }
  return resolvePageFromHash(window.location.hash, isLocal)
}

export function App() {
  const isLocal = isLocalMode()
  // With an unexpired token the page opens at once and the server confirms it in the background.
  const [isAuthenticated, setIsAuthenticated] = useState(
    () => !isLocal && hasFreshSession()
  )
  const [isCheckingAuth, setIsCheckingAuth] = useState(
    () => !isLocal && !hasFreshSession()
  )
  const [modeMismatch, setModeMismatch] = useState<"local" | "cloud" | null>(
    null
  )
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null)
  const [docsSection, setDocsSection] = useState<"ci" | null>(null)
  const [integrationsProjectId, setIntegrationsProjectId] = useState<
    number | null
  >(null)
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    () => {
      if (typeof window !== "undefined") {
        return getProjectIdFromHash(window.location.hash)
      }
      return null
    }
  )
  const [currentPage, setCurrentPage] = useState<PageId>(() =>
    resolveInitialPage(isLocal)
  )

  useEffect(() => {
    let active = true
    void fetchBackendMode().then((backendMode) => {
      if (!active || !backendMode) return
      const expected = isLocal ? "local" : "cloud"
      if (backendMode !== expected) {
        setModeMismatch(backendMode)
      }
    })
    return () => {
      active = false
    }
  }, [isLocal])

  // Synchronize authentication in Cloud Mode only
  useEffect(() => {
    if (!isLocal) {
      void getCurrentUser().then((user) => {
        // The user may have signed out while this was loading.
        setIsAuthenticated(Boolean(user) && getStoredToken() !== null)
        setIsCheckingAuth(false)
      })
    }

    const handleHashChange = () => {
      const targetPage = resolvePageFromHash(window.location.hash, isLocal)
      setCurrentPage((prev) => (prev === targetPage ? prev : targetPage))
      const pId = getProjectIdFromHash(window.location.hash)
      if (pId) {
        setSelectedProjectId(pId)
      }
    }

    window.addEventListener("hashchange", handleHashChange)
    return () => window.removeEventListener("hashchange", handleHashChange)
  }, [isLocal])

  const activePage =
    getRedirectForPage(currentPage, isAuthenticated, isLocal) ?? currentPage

  useEffect(() => {
    if (typeof document !== "undefined" && activePage !== "analysis") {
      document.title = PAGE_ROUTES[activePage].title
    }
  }, [activePage])

  const navigateTo = (pageId: PageId) => {
    const redirect = getRedirectForPage(pageId, isAuthenticated, isLocal)
    const target = redirect ?? pageId
    setCurrentPage(target)
    setWindowHash(PAGE_ROUTES[target].defaultHash)
    window.scrollTo({ top: 0, behavior: "instant" })
  }

  const navigateToDocs = (section?: "ci") => {
    setDocsSection(section ?? null)
    navigateTo("docs")
  }

  const navigateToIntegrations = (projId?: number) => {
    setIntegrationsProjectId(projId ?? null)
    navigateTo("integrations")
  }

  const navigateToAnalysis = (projId?: string) => {
    if (projId) {
      setSelectedProjectId(projId)
      setWindowHash(`#analysis?id=${projId}`)
    } else {
      setWindowHash("#analysis")
    }
    setCurrentPage("analysis")
    window.scrollTo({ top: 0, behavior: "instant" })
  }

  const handleSignOut = async () => {
    if (isLocal) {
      navigateTo("landing")
      return
    }
    await signOut()
    setIsAuthenticated(false)
    navigateTo("login")
  }

  if (isCheckingAuth) {
    return <div className="min-h-screen bg-paper" />
  }

  const mismatchBanner = modeMismatch ? (
    <div
      role="alert"
      className="border-b border-warning/40 bg-warning-soft px-5 py-2 text-center font-mono text-xs text-warning"
    >
      Mode mismatch: frontend is built for {isLocal ? "local" : "cloud"} mode,
      but the API is running in {modeMismatch} mode.
    </div>
  ) : null

  const content = (() => {
    if (activePage === "integrations") {
      return (
        <div key="integrations" className="page-enter">
          <IntegrationsPage
            initialProjectId={integrationsProjectId}
            onNavigateLanding={() => navigateTo("landing")}
            onNavigateDashboard={() => navigateTo("dashboard")}
            onNavigateDocs={() => navigateToDocs()}
            onSignOut={() => void handleSignOut()}
          />
        </div>
      )
    }

    if (activePage === "docs") {
      return (
        <div key="docs" className="page-enter">
          <DocsPage
            isAuthenticated={!isLocal && isAuthenticated}
            initialSection={docsSection}
            onNavigateLanding={() => navigateTo("landing")}
            onNavigateLogin={() => navigateTo("login")}
            onNavigateDashboard={() => navigateTo("dashboard")}
            onNavigateIntegrations={() => navigateToIntegrations()}
            onSignOut={() => void handleSignOut()}
          />
        </div>
      )
    }

    if (activePage === "analysis") {
      return (
        <div key="analysis" className="page-enter">
          <AnalysisPage
            projectId={selectedProjectId}
            onNavigateDashboard={() => navigateTo("dashboard")}
            onNavigateLanding={() => navigateTo("landing")}
            onNavigateDocs={() => navigateToDocs()}
            onNavigateIntegrations={(projId) => navigateToIntegrations(projId)}
            onSignOut={() => void handleSignOut()}
          />
        </div>
      )
    }

    if (activePage === "dashboard") {
      return (
        <div key="dashboard" className="page-enter">
          <DashboardPage
            pendingImport={pendingImport}
            onClearPendingImport={() => setPendingImport(null)}
            onNavigateLanding={() => navigateTo("landing")}
            onNavigateAnalysis={(projId) => navigateToAnalysis(projId)}
            onNavigateDocs={() => navigateToDocs()}
            onNavigateIntegrations={() => navigateToIntegrations()}
            onSignOut={() => void handleSignOut()}
          />
        </div>
      )
    }

    if (activePage === "login") {
      return (
        <div key="login" className="page-enter">
          <LoginPage
            pendingImport={pendingImport}
            onNavigateLanding={() => navigateTo("landing")}
            onNavigateDashboard={() => {
              setIsAuthenticated(true)
              navigateTo("dashboard")
            }}
          />
        </div>
      )
    }

    return (
      <div key="landing" className="page-enter">
        <LandingPage
          isAuthenticated={!isLocal && isAuthenticated}
          onNavigateLogin={() => navigateTo("login")}
          onNavigateDocs={(section) => navigateToDocs(section)}
          onNavigateIntegrations={() => navigateToIntegrations()}
          onNavigateDashboard={(preset) => {
            if (preset) setPendingImport(preset)
            navigateTo("dashboard")
          }}
          onSignOut={() => void handleSignOut()}
        />
      </div>
    )
  })()

  return (
    <>
      {mismatchBanner}
      {content}
      {(activePage === "landing" || activePage === "docs") && (
        <ScrollToTopButton />
      )}
    </>
  )
}
