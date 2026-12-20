import { useState } from "react"
import { Menu, X } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import { Logo } from "@/components/Logo"
import { ThemeToggle } from "@/components/ThemeToggle"
import { isLocalMode } from "@/config/mode"

export type NavActivePage =
  | "landing"
  | "dashboard"
  | "analysis"
  | "docs"
  | "integrations"

interface NavbarProps {
  isAuthenticated?: boolean
  activePage?: NavActivePage
  onNavigateLogin?: () => void
  onNavigateLanding?: () => void
  onNavigateDashboard?: () => void
  onNavigateDocs?: () => void
  onNavigateIntegrations?: () => void
  onSignOut?: () => void
}

function scrollToSection(href: string) {
  const id = href.replace(/^#/, "")
  const el = document.getElementById(id)
  if (el) {
    el.scrollIntoView({ behavior: "smooth", block: "start" })
  }
}

export function Navbar({
  isAuthenticated = false,
  activePage,
  onNavigateLogin,
  onNavigateLanding,
  onNavigateDashboard,
  onNavigateDocs,
  onNavigateIntegrations,
  onSignOut,
}: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const isLocal = isLocalMode()
  const modeLabel = isLocal ? "Local" : "Cloud"

  const links: Array<{ label: string; href: string; isActive: boolean }> =
    isLocal
      ? [
          { label: "Home", href: "#overview", isActive: activePage === "landing" },
          {
            label: "Projects",
            href: "#dashboard",
            isActive: activePage === "dashboard" || activePage === "analysis",
          },
          { label: "Docs", href: "#docs", isActive: activePage === "docs" },
        ]
      : isAuthenticated
        ? [
            {
              label: "Projects",
              href: "#dashboard",
              isActive: activePage === "dashboard" || activePage === "analysis",
            },
            {
              label: "CI / Keys",
              href: "#integrations",
              isActive: activePage === "integrations",
            },
            { label: "Docs", href: "#docs", isActive: activePage === "docs" },
          ]
        : [
            { label: "Overview", href: "#overview", isActive: activePage === "landing" },
            { label: "Features", href: "#features", isActive: false },
            { label: "Privacy", href: "#privacy", isActive: false },
            { label: "Modes", href: "#modes", isActive: false },
            { label: "Docs", href: "#docs", isActive: activePage === "docs" },
          ]

  const brandAction = onNavigateLanding ?? onNavigateDashboard

  const handleLinkClick = (href: string) => {
    setMenuOpen(false)
    if (href === "#docs") {
      onNavigateDocs?.()
      return
    }
    if (href === "#integrations") {
      onNavigateIntegrations?.()
      return
    }
    if (href === "#dashboard") {
      onNavigateDashboard?.()
      return
    }
    const id = href.replace(/^#/, "")
    if (activePage === "landing" && document.getElementById(id)) {
      scrollToSection(href)
      return
    }
    onNavigateLanding?.()
  }

  return (
    <header className="sticky top-0 z-40 border-b border-hairline bg-paper">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 md:px-8">
        <a
          href="#overview"
          aria-label="CodeMap home"
          onClick={(event) => {
            if (brandAction) {
              event.preventDefault()
              brandAction()
            }
          }}
        >
          <Logo />
        </a>

        <nav
          aria-label="Main navigation"
          className="hidden items-center gap-7 md:flex"
        >
          {links.map((link) => (
            <a
              key={link.label}
              href={link.href}
              aria-current={link.isActive ? "page" : undefined}
              className={`text-[13.5px] font-medium transition-colors hover:text-ink ${
                link.isActive ? "text-ink" : "text-muted-foreground"
              }`}
              onClick={(event) => {
                event.preventDefault()
                handleLinkClick(link.href)
              }}
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <span className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:inline-flex">
            <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
            {modeLabel}
          </span>
          <ThemeToggle />

          {!isLocal && isAuthenticated && (
            <Button
              variant="ghost"
              size="sm"
              className="hidden md:inline-flex"
              onClick={onSignOut ?? onNavigateLanding}
            >
              Sign out
            </Button>
          )}
          {!isLocal && !isAuthenticated && (
            <button
              type="button"
              onClick={onNavigateLogin}
              className="hidden cursor-pointer text-[13.5px] font-semibold text-ink transition-colors hover:text-accent md:inline-flex"
            >
              Sign in →
            </button>
          )}
          {isLocal && activePage === "landing" && (
            <button
              type="button"
              onClick={onNavigateDashboard}
              className="hidden cursor-pointer text-[13.5px] font-semibold text-ink transition-colors hover:text-accent md:inline-flex"
            >
              Open workspace →
            </button>
          )}

          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls="mobile-navigation"
          >
            {menuOpen ? <X /> : <Menu />}
          </Button>
        </div>
      </div>

      {menuOpen && (
        <nav
          id="mobile-navigation"
          aria-label="Mobile navigation"
          className="flex flex-col gap-1 border-t border-hairline bg-paper px-5 py-3 md:hidden"
        >
          {links.map((link) => (
            <a
              key={link.label}
              href={link.href}
              aria-current={link.isActive ? "page" : undefined}
              className={`px-2 py-2 text-sm font-medium hover:bg-row-hover ${
                link.isActive ? "text-ink" : "text-muted-foreground"
              }`}
              onClick={(event) => {
                event.preventDefault()
                handleLinkClick(link.href)
              }}
            >
              {link.label}
            </a>
          ))}
          <div className="mt-2 flex gap-2 border-t border-hairline pt-3">
            {isLocal ? (
              <Button
                size="sm"
                onClick={() => {
                  setMenuOpen(false)
                  onNavigateDashboard?.()
                }}
              >
                Open workspace →
              </Button>
            ) : isAuthenticated ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setMenuOpen(false)
                  ;(onSignOut ?? onNavigateLanding)?.()
                }}
              >
                Sign out
              </Button>
            ) : (
              <Button
                size="sm"
                onClick={() => {
                  setMenuOpen(false)
                  onNavigateLogin?.()
                }}
              >
                Sign in →
              </Button>
            )}
          </div>
        </nav>
      )}
    </header>
  )
}
