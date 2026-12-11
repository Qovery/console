import { type ReactNode } from 'react'
import { Heading } from '@qovery/shared/ui'

export function NotificationSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 pt-6">
      <Heading level={3} className="text-sm font-medium leading-5 text-neutral">
        {title}
      </Heading>
      {children}
    </div>
  )
}
