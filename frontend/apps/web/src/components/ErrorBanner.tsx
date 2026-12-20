import { AlertCircle, X } from "lucide-react"

interface ErrorBannerProps {
  message: string
  title?: string
  onRetry?: () => void
  onDismiss?: () => void
  className?: string
}

export function ErrorBanner({
  message,
  title,
  onRetry,
  onDismiss,
  className = "",
}: ErrorBannerProps) {
  return (
    <div
      role="alert"
      className={`flex items-start justify-between gap-3 border border-destructive/30 bg-danger-soft px-3.5 py-3 text-destructive ${className}`}
    >
      <div className="flex min-w-0 items-start gap-2.5">
        <AlertCircle className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
        <div className="min-w-0">
          {title && <p className="font-sans text-sm font-semibold">{title}</p>}
          <p className="font-mono text-xs break-words">{message}</p>
        </div>
      </div>
      {(onRetry || onDismiss) && (
        <div className="flex shrink-0 items-center gap-2">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="cursor-pointer border border-destructive/30 bg-surface-white px-2.5 py-1 font-sans text-xs font-medium text-destructive transition-colors hover:border-destructive"
            >
              Retry
            </button>
          )}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss error"
              className="cursor-pointer p-1 text-destructive/80 transition-colors hover:text-destructive"
            >
              <X className="size-3.5" strokeWidth={1.75} />
            </button>
          )}
        </div>
      )}
    </div>
  )
}
