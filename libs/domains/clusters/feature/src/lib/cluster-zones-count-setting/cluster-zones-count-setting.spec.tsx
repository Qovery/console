import { useFeatureFlagEnabled } from 'posthog-js/react'
import { type CloudProviderEnum } from 'qovery-typescript-axios'
import { FormProvider, useForm } from 'react-hook-form'
import { type ClusterResourcesData } from '@qovery/shared/interfaces'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import {
  CLUSTER_ZONES_COUNT_FEATURE_FLAG,
  ClusterZonesCountSetting,
  effectiveZonesCount,
  resolveZonesCount,
  supportsFewerZones,
  zonesCountToApply,
} from './cluster-zones-count-setting'

jest.mock('posthog-js/react', () => ({
  useFeatureFlagEnabled: jest.fn(),
}))

const mockUseFeatureFlagEnabled = useFeatureFlagEnabled as jest.MockedFunction<typeof useFeatureFlagEnabled>

function Form({
  cloudProvider,
  isProduction,
  karpenterEnabled = false,
}: {
  cloudProvider: CloudProviderEnum
  isProduction?: boolean
  karpenterEnabled?: boolean
}) {
  const methods = useForm<ClusterResourcesData>({
    defaultValues: { karpenter: { enabled: karpenterEnabled } } as ClusterResourcesData,
  })
  return (
    <FormProvider {...methods}>
      <ClusterZonesCountSetting cloudProvider={cloudProvider} isProduction={isProduction} />
    </FormProvider>
  )
}

describe('ClusterZonesCountSetting', () => {
  beforeEach(() => {
    mockUseFeatureFlagEnabled.mockReturnValue(true)
  })

  it('should render for a non-production Azure cluster when the flag is on', () => {
    renderWithProviders(<Form cloudProvider="AZURE" />)
    expect(mockUseFeatureFlagEnabled).toHaveBeenCalledWith(CLUSTER_ZONES_COUNT_FEATURE_FLAG)
    expect(CLUSTER_ZONES_COUNT_FEATURE_FLAG).toBe('cluster-zones-count')
    expect(screen.getByText('Availability zones')).toBeInTheDocument()
  })

  it('should not render when the flag is off', () => {
    mockUseFeatureFlagEnabled.mockReturnValue(false)
    renderWithProviders(<Form cloudProvider="AZURE" />)
    expect(screen.queryByText('Availability zones')).not.toBeInTheDocument()
  })

  it('should preselect 2 zones on a non-production cluster', () => {
    renderWithProviders(<Form cloudProvider="AZURE" />)
    expect(screen.getByRole('radio', { name: /2 zones/ })).toBeChecked()
    expect(screen.getByRole('radio', { name: /1 zone/ })).toBeEnabled()
    expect(screen.getByText(/Changing it means creating a new cluster/)).toBeInTheDocument()
    expect(screen.queryByText(/can't become a production cluster/)).not.toBeInTheDocument()
  })

  it('should let the user pick another number of zones', async () => {
    const { userEvent } = renderWithProviders(<Form cloudProvider="SCW" />)
    await userEvent.click(screen.getByRole('radio', { name: /1 zone/ }))
    expect(screen.getByRole('radio', { name: /1 zone/ })).toBeChecked()
    expect(screen.getByText(/cluster with 1 zone can't become a production cluster/)).toBeInTheDocument()
  })

  it('should preselect 3 zones on a production cluster and let the user pick 2, not 1', async () => {
    const { userEvent } = renderWithProviders(<Form cloudProvider="SCW" isProduction />)
    expect(screen.getByRole('radio', { name: /3 zones/ })).toBeChecked()
    expect(screen.getByRole('radio', { name: /1 zone/ })).toBeDisabled()
    expect(screen.getByText('Production clusters run in at least 2 zones.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: /2 zones/ }))
    expect(screen.getByRole('radio', { name: /2 zones/ })).toBeChecked()
    expect(screen.queryByText(/can't become a production cluster/)).not.toBeInTheDocument()
  })

  it('should show 3 zones, disabled, on AWS without Karpenter', () => {
    const { unmount } = renderWithProviders(<Form cloudProvider="AWS" />)
    expect(screen.getByRole('radio', { name: /3 zones/ })).toBeChecked()
    expect(screen.getByRole('radio', { name: /2 zones/ })).toBeDisabled()
    expect(screen.getByText(/Fewer zones require Karpenter/)).toBeInTheDocument()
    unmount()
    renderWithProviders(<Form cloudProvider="AWS" karpenterEnabled />)
    expect(screen.getByRole('radio', { name: /2 zones/ })).toBeChecked()
    expect(screen.getByText(/With static IPs on a VPC managed by Qovery/)).toBeInTheDocument()
  })

  it('should keep the Azure NAT note on a production cluster', () => {
    renderWithProviders(<Form cloudProvider="AZURE" isProduction />)
    expect(screen.getByText('Each zone gets its own NAT gateway and egress IP.')).toBeInTheDocument()
  })

  it('should not render on providers without the setting', () => {
    renderWithProviders(<Form cloudProvider="GCP" />)
    expect(screen.queryByText('Availability zones')).not.toBeInTheDocument()
  })
})

describe('supportsFewerZones', () => {
  it('should support AWS with Karpenter, Azure and Scaleway only', () => {
    expect(supportsFewerZones('AWS', true)).toBe(true)
    expect(supportsFewerZones('AWS', false)).toBe(false)
    expect(supportsFewerZones('AZURE', false)).toBe(true)
    expect(supportsFewerZones('SCW', false)).toBe(true)
    expect(supportsFewerZones('GCP', true)).toBe(false)
  })

  it('should only apply a zones count the save path honours', () => {
    expect(zonesCountToApply({ zonesCount: '2', cloudProvider: 'AZURE' })).toBe(2)
    expect(zonesCountToApply({ zonesCount: '1', cloudProvider: 'AWS', isKarpenterEnabled: true })).toBe(1)
    expect(zonesCountToApply({ zonesCount: '3', cloudProvider: 'SCW' })).toBeUndefined()
    expect(zonesCountToApply({ zonesCount: undefined, cloudProvider: 'SCW' })).toBe(2)
    expect(zonesCountToApply({ zonesCount: undefined, cloudProvider: 'SCW', isProduction: true })).toBeUndefined()
    expect(zonesCountToApply({ zonesCount: '2', cloudProvider: 'SCW', isProduction: true })).toBe(2)
    expect(zonesCountToApply({ zonesCount: '1', cloudProvider: 'SCW', isProduction: true })).toBeUndefined()
    expect(zonesCountToApply({ zonesCount: '2', cloudProvider: 'AWS', isKarpenterEnabled: false })).toBeUndefined()
    expect(zonesCountToApply({ zonesCount: '2', cloudProvider: 'GCP' })).toBeUndefined()
  })

  it('should fall back to the API default of 3 zones', () => {
    expect(effectiveZonesCount({ zonesCount: '2', cloudProvider: 'AZURE' })).toBe(2)
    expect(effectiveZonesCount({ zonesCount: '1', cloudProvider: 'AZURE', isProduction: true })).toBe(3)
    expect(effectiveZonesCount({ zonesCount: undefined, cloudProvider: 'AZURE' })).toBe(2)
    expect(effectiveZonesCount({ zonesCount: undefined, cloudProvider: 'AZURE', isProduction: true })).toBe(3)
    expect(effectiveZonesCount({ zonesCount: '1', cloudProvider: 'AWS', isKarpenterEnabled: false })).toBe(3)
  })

  it('should default to 3 zones on production and 2 elsewhere', () => {
    expect(resolveZonesCount(undefined, true)).toBe('3')
    expect(resolveZonesCount(undefined, false)).toBe('2')
    expect(resolveZonesCount('1', true)).toBe('3')
    expect(resolveZonesCount('2', true)).toBe('2')
    expect(resolveZonesCount('1', false)).toBe('1')
  })
})
