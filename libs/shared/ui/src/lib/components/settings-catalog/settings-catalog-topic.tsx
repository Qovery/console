import { type ReactNode } from 'react'
import { Heading } from '../heading/heading'
import { Section } from '../section/section'

export interface TopicProps {
  title?: ReactNode
  description?: ReactNode
  children: ReactNode
}

export function Topic({ title, description, children }: TopicProps) {
  return (
    <Section className="gap-3">
      {(title != null || description != null) && (
        <div className="flex flex-col gap-1">
          {title != null && <Heading>{title}</Heading>}
          {description != null && <p className="text-sm text-neutral-subtle">{description}</p>}
        </div>
      )}
      <ul className="divide-y divide-neutral rounded-lg border border-neutral bg-surface-neutral">{children}</ul>
    </Section>
  )
}
