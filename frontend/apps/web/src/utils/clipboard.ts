import { useCallback, useEffect, useRef, useState } from "react"

export function useCopyFeedback(resetMs = 1800) {
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState<string | null>(null)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
      }
    }
  }, [])

  const copy = useCallback(
    async (text: string) => {
      setCopyError(null)
      if (!navigator.clipboard?.writeText) {
        setCopyError("Clipboard access is unavailable in this browser.")
        return false
      }
      try {
        await navigator.clipboard.writeText(text)
        setCopied(true)
        if (timerRef.current !== null) {
          window.clearTimeout(timerRef.current)
        }
        timerRef.current = window.setTimeout(() => {
          setCopied(false)
          timerRef.current = null
        }, resetMs)
        return true
      } catch {
        setCopied(false)
        setCopyError("Could not copy automatically. Select and copy manually.")
        return false
      }
    },
    [resetMs]
  )

  return { copied, copyError, copy }
}
