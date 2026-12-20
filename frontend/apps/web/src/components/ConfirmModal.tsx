import { type ReactNode } from "react"
import { LoaderCircle, X } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import { ModalDialog } from "@/components/ModalDialog"
import { ErrorBanner } from "@/components/ErrorBanner"

interface ConfirmModalProps {
  isOpen: boolean
  title: string
  description: ReactNode
  confirmLabel?: string
  confirmingLabel?: string
  cancelLabel?: string
  isBusy?: boolean
  errorMessage?: string | null
  titleId?: string
  onCancel: () => void
  onConfirm: () => void
}

export function ConfirmModal({
  isOpen,
  title,
  description,
  confirmLabel = "Confirm",
  confirmingLabel = "Working…",
  cancelLabel = "Cancel",
  isBusy = false,
  errorMessage = null,
  titleId = "confirm-modal-title",
  onCancel,
  onConfirm,
}: ConfirmModalProps) {
  return (
    <ModalDialog
      isOpen={isOpen}
      busy={isBusy}
      role="alertdialog"
      labelledBy={titleId}
      maxWidthClass="max-w-[440px]"
      paddingClass="p-6 md:p-7"
      initialFocusSelector="[data-confirm-cancel='true']"
      onClose={onCancel}
    >
      <div className="flex items-start justify-between gap-4">
        <h3
          id={titleId}
          className="font-sans text-2xl font-medium tracking-[-0.025em] text-ink"
        >
          {title}
        </h3>
        <button
          type="button"
          onClick={() => {
            if (!isBusy) onCancel()
          }}
          aria-label="Close dialog"
          disabled={isBusy}
          className="flex size-8 cursor-pointer items-center justify-center border border-hairline text-ink transition-colors hover:border-ink hover:bg-ink hover:text-paper disabled:opacity-50"
        >
          <X className="size-4" strokeWidth={1.5} />
        </button>
      </div>

      <p className="text-sm leading-relaxed text-muted-foreground">
        {description}
      </p>

      {errorMessage && <ErrorBanner message={errorMessage} />}

      <div className="flex items-center justify-end gap-2.5 border-t border-hairline pt-4">
        <Button
          data-confirm-cancel="true"
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isBusy}
        >
          {cancelLabel}
        </Button>
        <Button
          type="button"
          onClick={onConfirm}
          disabled={isBusy}
          className="border-destructive bg-destructive text-white hover:bg-destructive/90 hover:text-white"
        >
          {isBusy && <LoaderCircle className="size-4 animate-spin" />}
          {isBusy ? confirmingLabel : confirmLabel}
        </Button>
      </div>
    </ModalDialog>
  )
}
