import { useParams } from '@tanstack/react-router'
import { EmailPreferencesPanel, usePricingClient } from '@qovery/shared/billing/feature'
import { SettingsHeading } from '@qovery/shared/console-shared'
import { Section } from '@qovery/shared/ui'
import { useDocumentTitle } from '@qovery/shared/util-hooks'

export function SettingsEmailPreferences() {
  useDocumentTitle('Email preferences - Organization settings')
  const { organizationId = '' } = useParams({ strict: false })
  const pricingClient = usePricingClient()

  return (
    <div className="w-full">
      <Section className="px-4 pb-8 pt-6 md:px-8">
        <SettingsHeading
          title="Email preferences"
          description="Manage which email notifications you receive for this organization."
        />
        <EmailPreferencesPanel organizationId={organizationId} client={pricingClient} />
      </Section>
    </div>
  )
}
