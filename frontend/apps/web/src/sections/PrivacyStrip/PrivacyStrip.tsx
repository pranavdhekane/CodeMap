import { ShieldCheck } from "lucide-react"
import { isLocalMode } from "@/config/mode"

export function PrivacyStrip() {
  return (
    <section
      id="privacy-bar"
      className="border-y border-hairline bg-surface-white"
    >
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-5 py-4 text-sm text-muted-foreground md:px-8">
        <ShieldCheck className="size-5 shrink-0 text-success" />
        <p>
          {isLocalMode()
            ? "Local mode keeps analysis on your machine. No account or internet connection required."
            : "Choose local mode to keep code on your machine, or sign in to upload and save projects in the cloud."}
        </p>
      </div>
    </section>
  )
}
