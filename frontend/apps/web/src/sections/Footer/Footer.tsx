import { Logo } from "@/components/Logo"
import { landingContent } from "@/config/content/landing"
import { isLocalMode } from "@/config/mode"
import { REPO_URL } from "@/api/releases"

interface FooterProps {
  onNavigateDocs?: () => void
}

export function Footer({ onNavigateDocs }: FooterProps) {
  const isLocal = isLocalMode()
  return (
    <footer className="mt-auto border-t border-hairline bg-paper">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-7 sm:flex-row sm:items-center sm:justify-between md:px-8">
        <Logo />
        <p className="text-xs text-muted-foreground">
          {landingContent.footer.credit}
        </p>
        <div className="flex items-center gap-4 font-mono text-xs text-muted-foreground">
          {onNavigateDocs && (
            <a
              href="#docs"
              onClick={(event) => {
                event.preventDefault()
                onNavigateDocs()
              }}
              className="underline-offset-4 hover:text-accent hover:underline"
            >
              {isLocal ? "Docs" : "Docs & Download"}
            </a>
          )}
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="underline-offset-4 hover:text-accent hover:underline"
          >
            GitHub
          </a>
          <span>Python · AST</span>
        </div>
      </div>
    </footer>
  )
}
