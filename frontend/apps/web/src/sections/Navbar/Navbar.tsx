import { useState } from "react"
import { Menu, X } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import { Logo } from "@/components/Logo"
import { ThemeToggle } from "@/components/ThemeToggle"
import { APP_VERSION, isLocalMode } from "@/config/mode"

interface NavbarProps {
  isAuthenticated?: boolean
  activePage?: "docs"
  onNavigateLogin?: () => void
  onNavigateLanding?: () => void
  onNavigateDashboard?: () => void
  onNavigateDocs?: () => void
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
  onSignOut,
}: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const isLocal = isLocalMode()
  const modeLabel = isLocal
    ? APP_VERSION !== "dev"
      ? `Local · ${APP_VERSION}`
      : "Local"
    : "Cloud"
  const links = isAuthenticated
    ? [
        { label: "Projects", href: "#dashboard" },
        { label: "Docs", href: "#docs" },
      ]
    : [
        { label: "Overview", href: "#map" },
        { label: "What you get", href: "#cycles" },
        { label: "Privacy", href: "#local" },
        { label: "Modes", href: "#modes" },
        { label: "Docs", href: "#docs" },
      ]
  const brandAction = onNavigateLanding ?? onNavigateDashboard

  const handleLinkClick = (href: string) => {
    setMenuOpen(false)
    if (href === "#docs") {
      onNavigateDocs?.()
      return
    }
    if (isAuthenticated) {
      onNavigateDashboard?.()
      return
    }
    const id = href.replace(/^#/, "")
    if (document.getElementById(id)) {
      scrollToSection(href)
    } else {
      onNavigateLanding?.()
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b border-hairline bg-paper">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 md:px-8">
        <a
          href="#map"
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
              className={`text-[13.5px] font-medium transition-colors hover:text-ink ${
                activePage === "docs" && link.href === "#docs"
                  ? "text-ink"
                  : "text-muted-foreground"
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
          {isAuthenticated ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={
                isLocal ? onNavigateLanding : onSignOut || onNavigateLanding
              }
            >
              {isLocal ? "Overview" : "Sign out"}
            </Button>
          ) : isLocal ? (
            <button
              type="button"
              onClick={onNavigateDashboard}
              className="hidden cursor-pointer text-[13.5px] font-semibold text-ink transition-colors hover:text-accent sm:inline-flex"
            >
              Open app →
            </button>
          ) : (
            <button
              type="button"
              onClick={onNavigateLogin}
              className="hidden cursor-pointer text-[13.5px] font-semibold text-ink transition-colors hover:text-accent sm:inline-flex"
            >
              Sign in →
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
              className="px-2 py-2 text-sm font-medium text-ink hover:bg-row-hover"
              onClick={(event) => {
                event.preventDefault()
                handleLinkClick(link.href)
              }}
            >
              {link.label}
            </a>
          ))}
          {!isAuthenticated && (
            <div className="mt-2 flex gap-2 border-t border-hairline pt-3">
              {isLocal ? (
                <Button size="sm" onClick={onNavigateDashboard}>
                  Open app →
                </Button>
              ) : (
                <Button size="sm" onClick={onNavigateLogin}>
                  Sign in →
                </Button>
              )}
            </div>
          )}
        </nav>
      )}
    </header>
  )
}
