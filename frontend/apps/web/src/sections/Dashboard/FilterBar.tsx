import { useState, useRef, useEffect } from "react"
import { Search, ChevronDown, Check } from "lucide-react"
import { dashboardContent } from "@/config/content/dashboard"

export type SortCriteria = "RECENT" | "NAME_ASC" | "CYCLES" | "SIZE"
export type ScopeFilter = "ALL" | "MINE"

interface FilterBarProps {
  searchQuery: string
  onSearchChange: (query: string) => void
  activeScope: ScopeFilter
  onScopeChange: (scope: ScopeFilter) => void
  activeSort: SortCriteria
  onSortChange: (sort: SortCriteria) => void
  countAll: number
  countMine: number
}

export function FilterBar({
  searchQuery,
  onSearchChange,
  activeScope,
  onScopeChange,
  activeSort,
  onSortChange,
  countAll,
  countMine,
}: FilterBarProps) {
  const { filters } = dashboardContent
  const [isDropdownOpen, setIsDropdownOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  const currentSortOption =
    filters.sortOptions.find((opt) => opt.id === activeSort) ||
    filters.sortOptions[0]

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsDropdownOpen(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  return (
    <section className="my-5 flex flex-col items-stretch justify-between gap-4 md:flex-row md:items-center">
      <div className="relative flex max-w-sm flex-grow items-center">
        <Search
          className="pointer-events-none absolute left-3 z-10 size-3.5 text-muted-foreground"
          strokeWidth={1.6}
        />
        <input
          type="search"
          aria-label="Search projects"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={filters.searchPlaceholder}
          className="w-full border-0 border-b border-hairline-strong bg-transparent pl-9 font-mono text-xs text-ink placeholder:text-muted-foreground focus:border-accent"
        />
      </div>

      <div className="relative flex flex-wrap items-center gap-4 md:self-auto">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => onScopeChange("ALL")}
            className={`cursor-pointer border-b pb-1 font-mono text-[11px] tracking-[0.08em] uppercase transition-colors ${
              activeScope === "ALL"
                ? "border-accent font-medium text-ink"
                : "border-transparent text-muted-foreground hover:text-ink"
            }`}
          >
            {filters.scopeAll} ({countAll})
          </button>
          <button
            type="button"
            onClick={() => onScopeChange("MINE")}
            className={`cursor-pointer border-b pb-1 font-mono text-[11px] tracking-[0.08em] uppercase transition-colors ${
              activeScope === "MINE"
                ? "border-accent font-medium text-ink"
                : "border-transparent text-muted-foreground hover:text-ink"
            }`}
          >
            {filters.scopeMine} ({countMine})
          </button>
        </div>

        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setIsDropdownOpen((prev) => !prev)}
            className="flex h-9 cursor-pointer items-center gap-2 border border-hairline-strong bg-transparent px-3 font-mono text-[11px] text-ink transition-colors hover:border-ink"
          >
            <span>{currentSortOption.display}</span>
            <ChevronDown
              className={`size-3.5 text-muted-foreground transition-transform duration-150 ${
                isDropdownOpen ? "rotate-180" : ""
              }`}
              strokeWidth={1.6}
            />
          </button>

          {isDropdownOpen && (
            <div className="absolute right-0 z-30 mt-1 w-44 border border-ink bg-paper py-1 font-mono text-xs">
              {filters.sortOptions.map((opt) => {
                const isSelected = opt.id === activeSort
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onSortChange(opt.id as SortCriteria)
                      setIsDropdownOpen(false)
                    }}
                    className="flex w-full cursor-pointer items-center justify-between px-3 py-2 text-left text-ink transition-colors hover:bg-row-hover"
                  >
                    <span>{opt.label}</span>
                    {isSelected && (
                      <Check className="size-3.5 text-accent" strokeWidth={2} />
                    )}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
