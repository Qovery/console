import { type CloudProviderEnum } from 'qovery-typescript-axios'
import { useId } from 'react'
import { Controller, useFormContext } from 'react-hook-form'
import { type ClusterResourcesData } from '@qovery/shared/interfaces'
import { BlockContent, Callout, Icon, RadioGroup, Tooltip } from '@qovery/shared/ui'

type ZonesCount = '1' | '2' | '3'

// Non-production clusters start on 2 zones: cheaper than 3, and still running if one zone fails
export const DEFAULT_NON_PRODUCTION_ZONES_COUNT = '2'
// Production clusters start on 3 zones and can go down to 2, never 1: a zone outage would stop them
export const DEFAULT_PRODUCTION_ZONES_COUNT = '3'
const MAX_ZONES_COUNT = '3'
const PRODUCTION_MIN_ZONES_REASON =
  'Production clusters need at least 2 zones so they can keep running if one zone goes down.'

const ZONES_COUNT_OPTIONS: { value: ZonesCount; label: string; description: string }[] = [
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
    description: 'Keeps running if a zone fails, with two thirds of its capacity.',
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
 * Number of zones picked in the form, or the default when nothing was picked: 3 on a production cluster, 2 otherwise.
 * A production cluster can't run in a single zone, so a 1 kept from before the production toggle falls back to 3.
 */
export function resolveZonesCount(zonesCount: ZonesCount | undefined, isProduction: boolean | undefined): ZonesCount {
  const value = zonesCount ?? (isProduction ? DEFAULT_PRODUCTION_ZONES_COUNT : DEFAULT_NON_PRODUCTION_ZONES_COUNT)
  return isProduction && value === '1' ? DEFAULT_PRODUCTION_ZONES_COUNT : value
}

/**
 * Zones count to send for a new cluster, or undefined when the API default (3) applies: fewer zones are only honoured
 * on a provider that supports them.
 */
export function zonesCountToApply({
  zonesCount,
  cloudProvider,
  isProduction,
  isKarpenterEnabled,
}: {
  zonesCount?: ZonesCount
  cloudProvider?: CloudProviderEnum
  isProduction?: boolean
  isKarpenterEnabled?: boolean
}): number | undefined {
  if (!supportsFewerZones(cloudProvider, isKarpenterEnabled)) {
    return undefined
  }
  const resolved = resolveZonesCount(zonesCount, isProduction)
  return resolved === MAX_ZONES_COUNT ? undefined : Number(resolved)
}

/** Number of zones the cluster will run in once created: the applied value, or the API default of 3. */
export function effectiveZonesCount(params: Parameters<typeof zonesCountToApply>[0]): number {
  return zonesCountToApply(params) ?? Number(MAX_ZONES_COUNT)
}

export interface ClusterZonesCountSettingProps {
  cloudProvider?: CloudProviderEnum
  isProduction?: boolean
}

/**
 * Number of availability zones the cluster nodes run in (`cluster.zones_count`). Production clusters run in 2 or 3 zones
 * (1 zone is disabled, with the reason). Hidden where the number of zones can't change: providers without the setting,
 * and AWS without Karpenter.
 */
export function ClusterZonesCountSetting({ cloudProvider, isProduction }: ClusterZonesCountSettingProps) {
  const { control, watch } = useFormContext<ClusterResourcesData>()
  const isKarpenterEnabled = watch('karpenter.enabled')
  const titleId = useId()
  const reasonId = useId()

  if (!supportsFewerZones(cloudProvider, isKarpenterEnabled)) {
    return null
  }

  return (
    <BlockContent title="Availability zones" className="mb-0">
      <Controller
        name="zones_count"
        control={control}
        render={({ field }) => {
          // Nothing is stored until the user picks: the default follows the production toggle of the first step
          const selected = resolveZonesCount(field.value, isProduction)
          return (
            <div className="flex flex-col gap-3">
              <p id={titleId} className="text-sm text-neutral-subtle">
                Number of availability zones the cluster nodes run in.
              </p>
              <RadioGroup.Root
                aria-labelledby={titleId}
                aria-describedby={isProduction ? reasonId : undefined}
                value={selected}
                onValueChange={field.onChange}
                className="flex flex-col gap-3"
              >
                {ZONES_COUNT_OPTIONS.map((option) => {
                  const isOptionDisabled = isProduction && option.value === '1'
                  const itemId = `${titleId}-${option.value}`
                  const labelId = `${itemId}-label`
                  const descriptionId = `${itemId}-description`
                  const Row = isOptionDisabled ? 'div' : 'label'
                  return (
                    <Row
                      key={option.value}
                      htmlFor={isOptionDisabled ? undefined : itemId}
                      className={`relative flex items-start gap-3 ${isOptionDisabled ? 'cursor-default opacity-70' : 'cursor-pointer'}`}
                    >
                      <RadioGroup.Item
                        id={itemId}
                        value={option.value}
                        disabled={isOptionDisabled}
                        aria-labelledby={labelId}
                        aria-describedby={descriptionId}
                        className="mt-0.5 shrink-0 disabled:pointer-events-none"
                      />
                      <span className="flex flex-col gap-0.5 text-sm">
                        {isOptionDisabled ? (
                          <Tooltip
                            content={PRODUCTION_MIN_ZONES_REASON}
                            side="right"
                            classNameContent="max-w-[min(18rem,calc(100vw-2rem))]"
                          >
                            <button
                              type="button"
                              aria-label="Why 1 zone is unavailable"
                              className="cursor-default self-start font-medium text-neutral after:absolute after:inset-0"
                            >
                              <span id={labelId}>{option.label}</span>
                            </button>
                          </Tooltip>
                        ) : (
                          <span id={labelId} className="font-medium text-neutral">
                            {option.label}
                          </span>
                        )}
                        <span id={descriptionId} className="text-neutral-subtle">
                          {option.description}
                        </span>
                      </span>
                    </Row>
                  )
                })}
              </RadioGroup.Root>
              {isProduction && (
                <p id={reasonId} className="text-sm text-neutral-subtle">
                  Production clusters run in at least 2 zones.
                </p>
              )}
              {(cloudProvider === 'AZURE' || cloudProvider === 'AWS') && (
                <p className="text-sm text-neutral-subtle">
                  {cloudProvider === 'AWS'
                    ? 'With static IPs on a VPC managed by Qovery (next step), each zone also gets its own NAT gateway and egress IP.'
                    : 'Each zone gets its own NAT gateway and egress IP.'}
                </p>
              )}
              <Callout.Root color="yellow">
                <Callout.Icon>
                  <Icon iconName="triangle-exclamation" iconStyle="regular" />
                </Callout.Icon>
                <Callout.Text>
                  <Callout.TextDescription>
                    {selected === '1'
                      ? "You can't change the number of zones after the cluster is created, and a cluster with 1 zone can't become a production cluster. Either change means creating a new cluster."
                      : "You can't change the number of zones after the cluster is created. Changing it means creating a new cluster."}
                  </Callout.TextDescription>
                </Callout.Text>
              </Callout.Root>
            </div>
          )
        }}
      />
    </BlockContent>
  )
}

export default ClusterZonesCountSetting
