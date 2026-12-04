import { useFeatureFlagEnabled } from 'posthog-js/react'
import { type CloudProviderEnum } from 'qovery-typescript-axios'
import { useId } from 'react'
import { Controller, useFormContext } from 'react-hook-form'
import { type ClusterResourcesData } from '@qovery/shared/interfaces'
import { BlockContent, Callout, Icon, RadioGroup } from '@qovery/shared/ui'

export const CLUSTER_ZONES_COUNT_FEATURE_FLAG = 'cluster-zones-count'

// Non-production clusters start on 2 zones: cheaper than 3, and still running if one zone fails
export const DEFAULT_NON_PRODUCTION_ZONES_COUNT = '2'
const PRODUCTION_ZONES_COUNT = '3'

const ZONES_COUNT_OPTIONS: { value: '1' | '2' | '3'; label: string; description: string }[] = [
  {
    value: '1',
    label: '1 zone',
    description: 'Lowest cost. If this zone fails, the cluster stops until the zone recovers.',
  },
  {
    value: '2',
    label: '2 zones',
    description: 'Keeps running if a zone fails, with half of its capacity.',
  },
  {
    value: '3',
    label: '3 zones',
    description: 'Keeps running if a zone fails, with two thirds of its capacity. Same as production clusters.',
  },
]

export function isZonesCountProvider(cloudProvider: CloudProviderEnum | undefined): boolean {
  return cloudProvider === 'AWS' || cloudProvider === 'AZURE' || cloudProvider === 'SCW'
}

export function supportsFewerZones(
  cloudProvider: CloudProviderEnum | undefined,
  isKarpenterEnabled: boolean | undefined
): boolean {
  if (cloudProvider === 'AWS') return Boolean(isKarpenterEnabled)
  return cloudProvider === 'AZURE' || cloudProvider === 'SCW'
}

/**
 * Zones count to send for a new cluster, or undefined when the default (3) applies: the value is only honoured on a
 * non-production cluster of a provider that supports fewer zones.
 */
export function zonesCountToApply({
  zonesCount,
  cloudProvider,
  isProduction,
  isKarpenterEnabled,
}: {
  zonesCount?: string
  cloudProvider?: CloudProviderEnum
  isProduction?: boolean
  isKarpenterEnabled?: boolean
}): number | undefined {
  if (!zonesCount || zonesCount === '3' || isProduction || !supportsFewerZones(cloudProvider, isKarpenterEnabled)) {
    return undefined
  }
  return Number(zonesCount)
}

/** Number of zones the cluster will run in once created: the applied value, or the API default of 3. */
export function effectiveZonesCount(params: Parameters<typeof zonesCountToApply>[0]): number {
  return zonesCountToApply(params) ?? Number(PRODUCTION_ZONES_COUNT)
}

export function useIsZonesCountFeatureEnabled(): boolean {
  return Boolean(useFeatureFlagEnabled(CLUSTER_ZONES_COUNT_FEATURE_FLAG))
}

export interface ClusterZonesCountSettingProps {
  cloudProvider?: CloudProviderEnum
  isProduction?: boolean
}

/**
 * Number of availability zones the cluster nodes run in (`cluster.zones_count`). Hidden behind a PostHog feature flag
 * while the setting is tested. Production clusters always run in 3 zones; when fewer zones are not possible, the
 * choice stays visible but disabled, with the reason.
 */
export function ClusterZonesCountSetting({ cloudProvider, isProduction }: ClusterZonesCountSettingProps) {
  const isFeatureFlagEnabled = useIsZonesCountFeatureEnabled()
  const { control, watch } = useFormContext<ClusterResourcesData>()
  const isKarpenterEnabled = watch('karpenter.enabled')
  const titleId = useId()
  const reasonId = useId()

  if (!isFeatureFlagEnabled || !isZonesCountProvider(cloudProvider)) {
    return null
  }

  const lockedReason = isProduction
    ? 'Production clusters always run in 3 zones.'
    : !supportsFewerZones(cloudProvider, isKarpenterEnabled)
      ? 'Fewer zones require Karpenter. Enable it above to choose another number of zones.'
      : undefined

  return (
    <BlockContent title="Availability zones" className="mb-0">
      <Controller
        name="zones_count"
        control={control}
        defaultValue={DEFAULT_NON_PRODUCTION_ZONES_COUNT}
        render={({ field }) => {
          const selected = field.value ?? DEFAULT_NON_PRODUCTION_ZONES_COUNT
          return (
            <div className="flex flex-col gap-3">
              <p id={titleId} className="text-sm text-neutral-subtle">
                Number of availability zones the cluster nodes run in.
              </p>
              <RadioGroup.Root
                aria-labelledby={titleId}
                aria-describedby={lockedReason ? reasonId : undefined}
                value={lockedReason ? PRODUCTION_ZONES_COUNT : selected}
                onValueChange={field.onChange}
                disabled={Boolean(lockedReason)}
                className="flex flex-col gap-3"
              >
                {ZONES_COUNT_OPTIONS.map((option) => (
                  <label
                    key={option.value}
                    className={`flex items-start gap-3 ${lockedReason ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}
                  >
                    <RadioGroup.Item value={option.value} className="mt-0.5 shrink-0" />
                    <span className="flex flex-col gap-0.5 text-sm">
                      <span className="font-medium text-neutral">{option.label}</span>
                      <span className="text-neutral-subtle">{option.description}</span>
                    </span>
                  </label>
                ))}
              </RadioGroup.Root>
              {lockedReason && (
                <p id={reasonId} className="text-sm text-neutral-subtle">
                  {lockedReason}
                </p>
              )}
              {(cloudProvider === 'AZURE' || (cloudProvider === 'AWS' && !lockedReason)) && (
                <p className="text-sm text-neutral-subtle">
                  {cloudProvider === 'AWS'
                    ? 'With static IPs on a VPC managed by Qovery (next step), each zone also gets its own NAT gateway and egress IP.'
                    : 'Each zone gets its own NAT gateway and egress IP.'}
                </p>
              )}
              {!lockedReason && (
                <Callout.Root color="yellow">
                  <Callout.Icon>
                    <Icon iconName="triangle-exclamation" iconStyle="regular" />
                  </Callout.Icon>
                  <Callout.Text>
                    <Callout.TextDescription>
                      {selected === PRODUCTION_ZONES_COUNT
                        ? "You can't change the number of zones after the cluster is created."
                        : `You can't change the number of zones after the cluster is created, and a cluster with ${selected === '1' ? '1 zone' : `${selected} zones`} can't become a production cluster. Either change means creating a new cluster.`}
                    </Callout.TextDescription>
                  </Callout.Text>
                </Callout.Root>
              )}
            </div>
          )
        }}
      />
    </BlockContent>
  )
}

export default ClusterZonesCountSetting
