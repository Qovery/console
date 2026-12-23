import { renderHook } from '@testing-library/react'
import { type BlueprintStackListItem } from 'qovery-typescript-axios'
import { type AnyService } from '@qovery/domains/services/data-access'
import { useServiceStack } from './use-service-stack'

let mockStaticFrontendFlag: boolean | undefined = true
const mockUseStacks = jest.fn()

jest.mock('posthog-js/react', () => ({
  ...jest.requireActual('posthog-js/react'),
  useFeatureFlagEnabled: (flag: string) => (flag === 'static-frontend' ? mockStaticFrontendFlag : undefined),
}))

jest.mock('../use-stacks/use-stacks', () => ({
  useStacks: (props: { enabled: boolean }) => mockUseStacks(props),
}))

const website: BlueprintStackListItem = {
  id: 'website-id',
  name: 'Qovery Website',
  icon_uri: 'app://qovery-console/cloudfront',
  tag: 'AWS/static-frontend/default/1.0.0',
  members: [
    {
      stage: 'storage',
      service_type: 'TERRAFORM',
      service_id: 'bucket-id',
      blueprint_id: 'bucket-blueprint',
      tag: null,
      status: null,
    },
    {
      stage: 'cache',
      service_type: 'HELM',
      service_id: 'cache-id',
      blueprint_id: 'cache-blueprint',
      tag: null,
      status: null,
    },
  ],
  latest_deployment: null,
  site: null,
}

const service = (id: string, serviceType: AnyService['serviceType']) => ({ id, serviceType }) as AnyService

describe('useServiceStack', () => {
  beforeEach(() => {
    mockStaticFrontendFlag = true
    mockUseStacks.mockImplementation(({ enabled }: { enabled: boolean }) => ({
      data: enabled ? [website] : [],
      isLoading: false,
    }))
  })

  it.each([
    ['TERRAFORM', 'bucket-id'],
    ['HELM', 'cache-id'],
  ] as const)('finds the stack a %s part belongs to', (serviceType, serviceId) => {
    const { result } = renderHook(() =>
      useServiceStack({ environmentId: 'env', service: service(serviceId, serviceType) })
    )

    expect(result.current.stack).toBe(website)
  })

  it('gives no stack to a Terraform service no stack claims', () => {
    const { result } = renderHook(() =>
      useServiceStack({ environmentId: 'env', service: service('standalone-id', 'TERRAFORM') })
    )

    expect(result.current.stack).toBeUndefined()
  })

  it('reads no stack for a service that cannot be a part', () => {
    const { result } = renderHook(() =>
      useServiceStack({ environmentId: 'env', service: service('bucket-id', 'APPLICATION') })
    )

    expect(mockUseStacks).toHaveBeenCalledWith(expect.objectContaining({ enabled: false }))
    expect(result.current.stack).toBeUndefined()
  })

  it('reads no stack while the flag is off', () => {
    mockStaticFrontendFlag = false
    const { result } = renderHook(() =>
      useServiceStack({ environmentId: 'env', service: service('bucket-id', 'TERRAFORM') })
    )

    expect(mockUseStacks).toHaveBeenCalledWith(expect.objectContaining({ enabled: false }))
    expect(result.current.stack).toBeUndefined()
  })

  it('reports stacks it could not read', () => {
    mockUseStacks.mockReturnValue({ data: [], isLoading: false, isError: true })
    const { result } = renderHook(() =>
      useServiceStack({ environmentId: 'env', service: service('bucket-id', 'TERRAFORM') })
    )

    expect(result.current).toEqual({ stack: undefined, isLoading: false, isError: true })
  })

  it('is loading while the stacks of a possible part are read', () => {
    mockUseStacks.mockReturnValue({ data: [], isLoading: true })
    const { result } = renderHook(() =>
      useServiceStack({ environmentId: 'env', service: service('bucket-id', 'TERRAFORM') })
    )

    expect(result.current).toEqual({ stack: undefined, isLoading: true })
  })
})
