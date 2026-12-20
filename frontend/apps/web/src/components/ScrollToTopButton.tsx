import { useEffect, useState } from "react"
import { ArrowUp } from "lucide-react"

export function ScrollToTopButton() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 240)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  if (!visible) return null

  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      aria-label="Scroll to top"
      title="Scroll to top"
      className="fixed right-5 bottom-5 z-40 flex size-10 cursor-pointer items-center justify-center border border-ink bg-paper text-ink transition-colors hover:bg-ink hover:text-paper"
    >
      <ArrowUp className="size-4" strokeWidth={1.75} />
    </button>
  )
}
