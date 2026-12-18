import { type PropsWithChildren } from 'react'
import { Section } from '@qovery/shared/ui'

export function ServiceOverviewLayout({ children }: PropsWithChildren) {
  return (
    <div className="flex min-h-0 flex-1 grow flex-col gap-6 pb-24">
      <div className="flex shrink-0 flex-col gap-5 pb-8 pt-6 text-sm">
        <Section className="gap-8">{children}</Section>
      </div>
    </div>
  )
}
