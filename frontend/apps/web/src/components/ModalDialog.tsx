import { useEffect, useRef, type ReactNode } from "react"
import { createPortal } from "react-dom"

interface ModalDialogProps {
  isOpen: boolean
  busy?: boolean
  role?: "dialog" | "alertdialog"
  labelledBy: string
  maxWidthClass?: string
  paddingClass?: string
  initialFocusSelector?: string
  onClose: () => void
  children: ReactNode
}

export function ModalDialog({
  isOpen,
  busy = false,
  role = "dialog",
  labelledBy,
  maxWidthClass = "max-w-[560px]",
  paddingClass = "p-6 md:p-8",
  initialFocusSelector,
  onClose,
  children,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isOpen) return
    const previousFocus = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"

    const target = initialFocusSelector
      ? dialogRef.current?.querySelector<HTMLElement>(initialFocusSelector)
      : dialogRef.current?.querySelector<HTMLElement>(
          "button:not(:disabled), input:not(:disabled):not([type='file'])"
        )
    ;(target ?? dialogRef.current)?.focus()

    return () => {
      document.body.style.overflow = previousOverflow
      previousFocus?.focus()
    }
  }, [initialFocusSelector, isOpen])

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) {
        onClose()
      }
      if (event.key === "Tab") {
        const controls = dialogRef.current?.querySelectorAll<HTMLElement>(
          "button:not(:disabled), input:not(:disabled):not([type='file']), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex='0']"
        )
        if (!controls?.length) {
          event.preventDefault()
          dialogRef.current?.focus()
          return
        }
        const first = controls[0]
        const last = controls[controls.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [busy, isOpen, onClose])

  if (!isOpen) return null

  return createPortal(
    <div
      onClick={() => {
        if (!busy) onClose()
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e0e11]/45 p-4"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        role={role}
        aria-modal="true"
        aria-busy={busy}
        aria-labelledby={labelledBy}
        className={`relative flex max-h-[90dvh] w-full ${maxWidthClass} flex-col gap-5 overflow-y-auto border border-ink bg-surface-white ${paddingClass} text-left`}
      >
        {children}
      </div>
    </div>,
    document.body
  )
}
