import { landingContent } from "@/config/content/landing"

export function FeatureRows() {
  const { featureRows } = landingContent

  return (
    <section
      className="mx-auto max-w-6xl px-5 py-14 md:px-8 md:py-16"
      id="features-list"
    >
      {/* Header */}
      <div className="mb-8 flex flex-col justify-between text-left md:flex-row md:items-baseline">
        <div>
          <div className="mb-2 font-sans text-sm font-medium text-accent">
            {featureRows.index}
          </div>
          <h2 className="font-sans text-2xl font-semibold tracking-tight text-ink md:text-3xl">
            {featureRows.title}
          </h2>
        </div>
        <p className="mt-4 max-w-md text-left font-sans text-[15px] text-muted-foreground md:mt-0 md:text-[16px]">
          {featureRows.description}
        </p>
      </div>

      {/* Feature Table Rows */}
      <div className="border-t border-hairline">
        {featureRows.items.map((item) => (
          <div
            key={item.name}
            className="grid grid-cols-1 items-center gap-4 border-b border-hairline px-2 py-5 text-left transition-colors duration-150 hover:bg-row-hover md:grid-cols-12"
          >
            <div className="font-sans text-[16px] font-semibold text-ink md:col-span-3 md:text-[18px]">
              {item.name}
            </div>
            <div className="font-sans text-[15px] text-muted-foreground md:col-span-5 md:text-[16px]">
              {item.desc}
            </div>
            <div className="text-left font-sans text-xs md:col-span-4 md:text-right">
              <code
                className={`inline-block max-w-full rounded-md border border-hairline px-2 py-1 break-words ${
                  item.isAccent
                    ? "bg-surface-container font-semibold text-accent"
                    : "bg-surface-container text-ink"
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
