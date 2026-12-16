import { useParams } from '@tanstack/react-router'
import { type PropsWithChildren, type ReactNode } from 'react'
import { Avatar, Heading, Section } from '@qovery/shared/ui'
import useOrganization from '../hooks/use-organization/use-organization'
import { AgentSetupButton } from './agent-setup-button'
import { SectionChangelog } from './section-changelog/section-changelog'
import { SectionLinks } from './section-links/section-links'

export function OrganizationOverview({ children, sidebarContent }: PropsWithChildren<{ sidebarContent?: ReactNode }>) {
  const { organizationId = '' }: { organizationId: string } = useParams({ strict: false })
  const { data: organization } = useOrganization({ organizationId, suspense: true })

  return (
    <div className="group/overview container mx-auto pb-10">
      <Section className="gap-8">
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Heading className="flex min-w-0 items-center gap-2">
              <Avatar
                src={organization?.logo_url ?? undefined}
                alt={organization?.name}
                size="sm"
                border="solid"
                fallback={organization?.name?.charAt(0).toUpperCase()}
              />
              <span className="truncate">{organization?.name}</span>
            </Heading>
            <div className="max-w-full group-has-[[data-onboarding-checklist]]/overview:hidden">
              <AgentSetupButton key={organizationId} organizationId={organizationId} source="org-overview" />
            </div>
          </div>
          <hr className="w-full border-neutral" />
        </div>
        <div className="flex w-full flex-col gap-12 md:flex-row md:justify-between">
          <div className="flex w-full flex-col gap-8">{children}</div>
          <div className="flex w-full flex-col gap-8 md:max-w-96">
            {sidebarContent}
            <SectionChangelog />
            <SectionLinks />
          </div>
        </div>
      </Section>
    </div>
  )
}

export default OrganizationOverview
