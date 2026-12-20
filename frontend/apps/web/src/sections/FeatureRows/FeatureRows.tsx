import { landingContent } from "@/config/content/landing"

export function FeatureRows() {
  const { featureRows } = landingContent

  return (
    <section
      className="mx-auto max-w-6xl px-5 py-16 md:px-8 md:py-20"
      id="features-list"
    >
      <div className="mb-10 flex flex-col justify-between gap-4 text-left md:flex-row md:items-end">
        <div>
          <p className="mb-3 inline-flex items-center gap-2 font-mono text-xs text-muted-foreground">
            <span className="size-1.5 bg-gold" aria-hidden="true" />
            <span>02 / {featureRows.index}</span>
          </p>
          <h2 className="font-sans text-3xl leading-[1.15] tracking-[-0.025em] text-ink md:text-[38px]">
            <span className="font-light">Get to know </span>
            <span className="font-semibold">your project.</span>
          </h2>
        </div>
        <p className="max-w-sm text-left font-serif text-[16px] leading-relaxed text-muted-foreground">
          {featureRows.description}
        </p>
      </div>

      <div className="border-t border-hairline">
        {featureRows.items.map((item, idx) => (
          <div
            key={item.name}
            className="grid grid-cols-1 items-center gap-3 border-b border-hairline px-2 py-5 text-left transition-colors duration-150 hover:bg-row-hover md:grid-cols-12 md:gap-4"
          >
            <div className="hidden font-mono text-xs text-muted-foreground tabular-nums md:col-span-1 md:block">
              {String(idx + 1).padStart(2, "0")}
            </div>
            <div className="font-sans text-[16px] font-semibold tracking-tight text-ink md:col-span-3">
              {item.name}
            </div>
            <div className="font-serif text-[16px] text-muted-foreground md:col-span-4">
              {item.desc}
            </div>
            <div className="text-left md:col-span-4 md:text-right">
              <code
                className={`inline-block max-w-full rounded-[2px] border px-2.5 py-1 font-mono text-xs break-words ${
                  item.isAccent
                    ? "border-accent/30 bg-accent-soft text-accent"
                    : "border-hairline bg-surface-container-low text-ink"
                }`}
              >
                {item.example}
              </code>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
