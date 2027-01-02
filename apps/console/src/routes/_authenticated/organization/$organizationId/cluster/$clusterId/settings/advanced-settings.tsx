import { createFileRoute } from '@tanstack/react-router'
import { useFeatureFlagEnabled } from 'posthog-js/react'
import { ClusterAdvancedSettingsFeature, ClusterAdvancedSettingsV2Feature } from '@qovery/domains/clusters/feature'
import { SettingsHeading } from '@qovery/shared/console-shared'
import { Section } from '@qovery/shared/ui'
import { useDocumentTitle } from '@qovery/shared/util-hooks'
import { settingsSearchParam } from '@qovery/shared/util-js'

const ADVANCED_SETTINGS_V2_FLAG = 'advanced-settings-v2'

interface AdvancedSettingsSearch {
  customized?: boolean
  q?: string
}

function validateSearch({ customized, q, ...search }: Record<string, unknown>): AdvancedSettingsSearch {
  // An explicit undefined drops a stale `customized` that the router would otherwise keep from the raw URL.
  return {
    ...search,
    customized: customized === true || customized === 'true' ? true : undefined,
    q: settingsSearchParam.parse(q),
  }
}

export const Route = createFileRoute(
  '/_authenticated/organization/$organizationId/cluster/$clusterId/settings/advanced-settings'
)({
  component: RouteComponent,
  validateSearch,
})

function RouteComponent() {
  useDocumentTitle('Advanced settings - Cluster settings')
  const isAdvancedSettingsV2Enabled = useFeatureFlagEnabled(ADVANCED_SETTINGS_V2_FLAG) === true

  if (isAdvancedSettingsV2Enabled) {
    return (
      <div className="flex w-full flex-col justify-between">
        <Section className="px-4 py-8 md:p-8">
          <SettingsHeading title="Advanced settings" description="Changes apply at the next cluster update." />
          <ClusterAdvancedSettingsV2Feature />
        </Section>
      </div>
    )
  }

  return (
    <div className="flex w-full flex-col justify-between">
      <Section className="px-4 py-8 md:p-8">
        <SettingsHeading
          title="Advanced Settings"
          description="Any change to this section will be applied after triggering a cluster update."
        />
        <ClusterAdvancedSettingsFeature />
      </Section>
    </div>
  )
}
