import { useEffect, useRef } from "react"
import { createPortal } from "react-dom"
import { AlertCircle, LoaderCircle, X } from "lucide-react"
import { Button } from "@workspace/ui/components/button"

interface DeleteProjectModalProps {
  projectName: string | null
  isDeleting?: boolean
  errorMessage?: string | null
  onCancel: () => void
  onConfirm: () => void
}

export function DeleteProjectModal({
  projectName,
  isDeleting = false,
  errorMessage = null,
  onCancel,
  onConfirm,
}: DeleteProjectModalProps) {
  const cancelBtnRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!projectName) return
    const previousFocus = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    cancelBtnRef.current?.focus()
    return () => {
      document.body.style.overflow = previousOverflow
      previousFocus?.focus()
    }
  }, [projectName])

  useEffect(() => {
    if (!projectName) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isDeleting) {
        onCancel()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [isDeleting, onCancel, projectName])

  if (!projectName) return null

  return createPortal(
    <div
      onClick={() => {
        if (!isDeleting) onCancel()
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e0e11]/45 p-4"
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-busy={isDeleting}
        aria-labelledby="delete-project-title"
        onClick={(event) => event.stopPropagation()}
        className="relative flex w-full max-w-[440px] flex-col gap-5 border border-ink bg-surface-white p-6 text-left md:p-7"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <span
                className="size-1.5 rounded-full bg-destructive"
                aria-hidden="true"
              />
              Confirm removal
            </span>
            <h3
              id="delete-project-title"
              className="mt-1 font-serif text-2xl font-medium tracking-[-0.02em] text-ink"
            >
              Delete project?
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!isDeleting) onCancel()
            }}
            aria-label="Close dialog"
            disabled={isDeleting}
            className="flex size-8 cursor-pointer items-center justify-center border border-hairline text-ink transition-colors hover:border-ink hover:bg-ink hover:text-paper disabled:opacity-50"
          >
            <X className="size-4" strokeWidth={1.5} />
          </button>
        </div>

        <p className="text-sm leading-relaxed text-muted-foreground">
          Remove{" "}
          <span className="font-mono font-medium text-ink">{projectName}</span>{" "}
          and all of its saved analysis data? This action cannot be undone.
        </p>

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2.5 border border-destructive/30 bg-danger-soft p-3 text-destructive"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
            <p className="font-sans text-xs leading-relaxed">{errorMessage}</p>
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 border-t border-hairline pt-4">
          <Button
            ref={cancelBtnRef}
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={isDeleting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="border-destructive bg-destructive text-white hover:bg-destructive/90 hover:text-white"
          >
            {isDeleting && <LoaderCircle className="size-4 animate-spin" />}
            {isDeleting ? "Deleting…" : "Delete project"}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  )
}
