import { type ReactNode } from 'react'
import { Badge } from '../badge/badge'
import { Icon } from '../icon/icon'
import { ExternalLink } from '../link/link'
import { SCROLL_MARGIN_CLASS_NAME } from './settings-catalog-category'

export interface RowProps {
  label: string
  settingKey?: string
  description?: ReactNode
  value: ReactNode
  note?: ReactNode
  badge?: ReactNode
  docsUrl?: string
}

export function Row({ label, settingKey, description, value, note, badge, docsUrl }: RowProps) {
  return (
    <li className="flex items-start gap-4 px-4 py-3 text-sm">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-medium text-neutral [overflow-wrap:anywhere]">{label}</span>
          {settingKey && (
            <Badge
              size="sm"
              variant="surface"
              color="neutral"
              className="h-auto min-h-5 max-w-full shrink font-code font-medium [overflow-wrap:anywhere]"
            >
              {settingKey}
            </Badge>
          )}
          {badge}
          {docsUrl && (
            <ExternalLink
              href={docsUrl}
              color="subtle"
              withIcon={false}
              aria-label={`Documentation for ${settingKey ?? label}`}
              className={`-m-1 size-6 justify-center ${SCROLL_MARGIN_CLASS_NAME}`}
            >
              <Icon iconName="book" iconStyle="regular" />
            </ExternalLink>
          )}
        </div>
        {description && <p className="text-neutral-subtle">{description}</p>}
        {note && <p className="text-neutral-subtle">{note}</p>}
      </div>
      <div className="w-2/5 max-w-sm shrink-0 text-right text-neutral [overflow-wrap:anywhere]">{value}</div>
    </li>
  )
}
