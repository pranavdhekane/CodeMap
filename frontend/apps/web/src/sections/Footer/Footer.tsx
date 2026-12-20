import { Logo } from "@/components/Logo"
import { landingContent } from "@/config/content/landing"

export function Footer() {
  return (
    <footer className="mt-auto border-t border-hairline bg-paper">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-7 sm:flex-row sm:items-center sm:justify-between md:px-8">
        <Logo />
        <p className="text-xs text-muted-foreground">
          {landingContent.footer.credit}
        </p>
        <p className="font-mono text-xs text-muted-foreground">
          Python · AST
        </p>
      </div>
    </footer>
  )
}
