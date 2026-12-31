import { type OrganizationEventResponse } from 'qovery-typescript-axios'
import { type ValidTargetIds } from '@qovery/domains/audit-logs/data-access'
import RowEvent from '../row-event/row-event'

export interface RowEventFeatureProps {
  event: OrganizationEventResponse
  rowId: string
  columnsWidth: string
  isPlaceholder?: boolean
  expandedEventId: string | null
  setExpandedEventId: (eventId: string | null) => void
  validTargetIds?: ValidTargetIds
  hideTargetColumns?: boolean
  className?: string
}

export function RowEventFeature(props: RowEventFeatureProps) {
  const {
    event,
    rowId,
    isPlaceholder = false,
    columnsWidth,
    expandedEventId,
    setExpandedEventId,
    validTargetIds,
    hideTargetColumns,
    className,
  } = props
  const expanded = expandedEventId === rowId

  const handleSetExpanded = (shouldExpand: boolean) => {
    setExpandedEventId(shouldExpand ? rowId : null)
  }

  return (
    <RowEvent
      event={event}
      expanded={expanded}
      setExpanded={handleSetExpanded}
      isPlaceholder={isPlaceholder}
      columnsWidth={columnsWidth}
      validTargetIds={validTargetIds}
      hideTargetColumns={hideTargetColumns}
      className={className}
    />
  )
}

export default RowEventFeature
