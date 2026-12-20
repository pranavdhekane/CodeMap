import { type ReactNode } from "react"
import { Navbar, type NavActivePage } from "@/sections/Navbar/Navbar"
import { Footer } from "@/sections/Footer/Footer"

interface PageShellProps {
  isAuthenticated?: boolean
  activePage?: NavActivePage
  mainClassName?: string
  onNavigateLanding?: () => void
  onNavigateLogin?: () => void
  onNavigateDashboard?: () => void
  onNavigateDocs?: () => void
  onNavigateIntegrations?: () => void
  onSignOut?: () => void
  children: ReactNode
}

export function PageShell({
  isAuthenticated = false,
  activePage,
  mainClassName = "flex-1",
  onNavigateLanding,
  onNavigateLogin,
  onNavigateDashboard,
  onNavigateDocs,
  onNavigateIntegrations,
  onSignOut,
  children,
}: PageShellProps) {
  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-paper font-sans text-ink antialiased">
      <Navbar
        isAuthenticated={isAuthenticated}
        activePage={activePage}
        onNavigateLanding={onNavigateLanding}
        onNavigateLogin={onNavigateLogin}
        onNavigateDashboard={onNavigateDashboard}
        onNavigateDocs={onNavigateDocs}
        onNavigateIntegrations={onNavigateIntegrations}
        onSignOut={onSignOut ?? onNavigateLanding}
      />

      <main className={mainClassName}>{children}</main>

      <Footer
        onNavigateDocs={activePage === "docs" ? undefined : onNavigateDocs}
      />
    </div>
  )
}
