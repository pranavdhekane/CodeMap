import { useState, useRef, useEffect } from "react"
import { Search, ChevronDown, Check } from "lucide-react"
import { dashboardContent } from "@/config/content/dashboard"

export type SortCriteria = "RECENT" | "NAME_ASC" | "CYCLES" | "SYMBOLS"

interface FilterBarProps {
  searchQuery: string
  onSearchChange: (query: string) => void
  activeSort: SortCriteria
  onSortChange: (sort: SortCriteria) => void
}

export function FilterBar({
  searchQuery,
  onSearchChange,
  activeSort,
  onSortChange,
}: FilterBarProps) {
  const { filters } = dashboardContent
  const [isDropdownOpen, setIsDropdownOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  const currentSortOption =
    filters.sortOptions.find((opt) => opt.id === activeSort) ??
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

      <div className="relative self-start md:self-auto" ref={dropdownRef}>
        <button
          type="button"
          onClick={() => setIsDropdownOpen((prev) => !prev)}
          aria-haspopup="listbox"
          aria-expanded={isDropdownOpen}
          className="flex h-9 cursor-pointer items-center gap-2 border border-hairline-strong bg-transparent px-3 font-mono text-xs text-ink transition-colors hover:border-ink"
        >
          <span>{currentSortOption.label}</span>
          <ChevronDown
            className={`size-3.5 text-muted-foreground transition-transform duration-150 ${
              isDropdownOpen ? "rotate-180" : ""
            }`}
            strokeWidth={1.6}
          />
        </button>

        {isDropdownOpen && (
          <div
            role="listbox"
            className="absolute right-0 z-30 mt-1 w-44 border border-ink bg-paper py-1 font-mono text-xs"
          >
            {filters.sortOptions.map((opt) => {
              const isSelected = opt.id === activeSort
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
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
    </section>
  )
}
