import { Logo } from "@/components/Logo"
import { landingContent } from "@/config/content/landing"

export function Footer() {
  return (
    <footer className="mt-auto border-t border-hairline bg-surface-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-6 sm:flex-row sm:items-center sm:justify-between md:px-8">
        <Logo />
        <p className="text-xs text-muted-foreground">
          {landingContent.footer.credit}
        </p>
        <p className="text-xs text-muted-foreground">
          Python codebase analysis
        </p>
      </div>
    </footer>
  )
}
