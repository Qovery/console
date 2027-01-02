import { Button } from '../button/button'
import { EmptyState } from '../empty-state/empty-state'
import { ExternalLink } from '../link/link'
import { noSearchResultTitle } from './settings-search-text'

export interface NoResultsProps {
  docsUrl: string
  /** Set while the Customized filter is on: the title says so and a button turns the filter off. */
  onTurnOffFilter?: () => void
}

export function NoResults({ docsUrl, onTurnOffFilter }: NoResultsProps) {
  return (
    <EmptyState
      icon="magnifying-glass"
      title={noSearchResultTitle(onTurnOffFilter !== undefined)}
      description="Try the error you see, or fewer words."
    >
      <div className="flex flex-wrap items-center justify-center gap-4">
        {onTurnOffFilter && (
          <Button type="button" variant="outline" color="neutral" size="md" onClick={onTurnOffFilter}>
            Turn off the filter
          </Button>
        )}
        <ExternalLink href={docsUrl} size="sm">
          Open the documentation
        </ExternalLink>
      </div>
    </EmptyState>
  )
}
