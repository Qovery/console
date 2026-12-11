import { type ReactNode } from 'react'
import { Heading, Section } from '@qovery/shared/ui'

export function NotificationSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Section className="gap-3 pt-6">
      <Heading level={3} className="text-sm font-medium leading-5 text-neutral">
        {title}
      </Heading>
      {children}
    </Section>
  )
}
