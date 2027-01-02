import { Button } from '../button/button'
import { searchCountText } from './settings-search-text'

export interface SearchSummaryProps {
  count: number
  /** No setting has every word: these match the most of them. */
  closest?: boolean
  onClear: () => void
}

export function SearchSummary({ count, closest = false, onClear }: SearchSummaryProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <p className="text-sm font-medium text-neutral">{searchCountText(count, closest)}</p>
      <Button type="button" variant="plain" color="brand" size="sm" onClick={onClear}>
        Clear
      </Button>
    </div>
  )
}
