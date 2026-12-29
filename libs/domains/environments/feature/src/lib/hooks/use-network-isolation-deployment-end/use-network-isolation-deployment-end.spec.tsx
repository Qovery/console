import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { type AxiosResponse } from 'axios'
import {
  type EnvironmentAllowedTrafficSourcesResponse,
  EnvironmentMainCallsApi,
  EnvironmentNetworkApi,
  type EnvironmentNetworkIsolationStatusResponse,
  type EnvironmentStatus,
  type StateEnum,
} from 'qovery-typescript-axios'
import { type PropsWithChildren } from 'react'
import { act, renderHook, waitFor } from '@qovery/shared/util-tests'
import { useAllowedTrafficSources } from '../use-allowed-traffic-sources/use-allowed-traffic-sources'
import * as useDeploymentStatusImport from '../use-deployment-status/use-deployment-status'
import { useNetworkIsolationStatus } from '../use-network-isolation-status/use-network-isolation-status'
import { settleDeploymentEnd, useNetworkIsolationDeploymentEnd } from './use-network-isolation-deployment-end'

type StatusResponse = AxiosResponse<EnvironmentNetworkIsolationStatusResponse>

const pending = () => {
  let resolve: (response: StatusResponse) => void = () => undefined
  const promise = new Promise<StatusResponse>((settle) => (resolve = settle))
  return { promise, resolve }
}

const mockDeploymentState = (state?: StateEnum) =>
  jest
    .spyOn(useDeploymentStatusImport, 'useDeploymentStatus')
    .mockReturnValue({ data: state ? ({ state } as EnvironmentStatus) : undefined } as ReturnType<
      typeof useDeploymentStatusImport.useDeploymentStatus
    >)

function renderStatusHook({ firstRead }: { firstRead?: Promise<StatusResponse> } = {}) {
  const getStatus = jest
    .spyOn(EnvironmentMainCallsApi.prototype, 'getEnvironmentNetworkIsolationStatus')
    .mockResolvedValue({
      data: { isolated: true, state: 'APPLIED', reason: null },
    } as StatusResponse)
  if (firstRead) {
    getStatus.mockReturnValueOnce(firstRead)
  }
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  const hook = renderHook(
    ({ environmentId }: { environmentId: string } = { environmentId: 'environment-id' }) => ({
      ...useNetworkIsolationStatus({ environmentId }),
      ...useNetworkIsolationDeploymentEnd({ environmentId }),
    }),
    { wrapper, initialProps: { environmentId: 'environment-id' } }
  )
  return { ...hook, getStatus, queryClient }
}

afterEach(() => {
  jest.restoreAllMocks()
})

describe('useNetworkIsolationDeploymentEnd', () => {
  it('reads the status again when a running deployment ends', async () => {
    mockDeploymentState('DEPLOYING')
    const { rerender, getStatus } = renderStatusHook()
    await waitFor(() => expect(getStatus).toHaveBeenCalledTimes(1))

    mockDeploymentState('DEPLOYED')
    rerender()

    await waitFor(() => expect(getStatus).toHaveBeenCalledTimes(2))
  })

  it('reads the allowed traffic sources again when a running deployment ends', async () => {
    const getSources = jest
      .spyOn(EnvironmentNetworkApi.prototype, 'getEnvironmentAllowedTrafficSources')
      .mockResolvedValue({
        data: { sources: [], removed_since_last_deploy: [] },
      } as unknown as AxiosResponse<EnvironmentAllowedTrafficSourcesResponse>)
    mockDeploymentState('DEPLOYING')
    const getStatus = jest
      .spyOn(EnvironmentMainCallsApi.prototype, 'getEnvironmentNetworkIsolationStatus')
      .mockResolvedValue({ data: { isolated: true, state: 'APPLIED', reason: null } } as StatusResponse)
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    const { rerender } = renderHook(
      () => {
        useNetworkIsolationStatus({ environmentId: 'environment-id' })
        useAllowedTrafficSources({ environmentId: 'environment-id' })
        return useNetworkIsolationDeploymentEnd({ environmentId: 'environment-id' })
      },
      { wrapper }
    )
    await waitFor(() => expect(getSources).toHaveBeenCalledTimes(1))

    mockDeploymentState('DEPLOYED')
    rerender()

    await waitFor(() => expect(getSources).toHaveBeenCalledTimes(2))
    expect(getStatus).toHaveBeenCalledTimes(2)
  })

  it('holds the cached status back until it is read again after a running deployment ends', async () => {
    mockDeploymentState('DEPLOYING')
    const { result, rerender, getStatus } = renderStatusHook()
    await waitFor(() => expect(result.current.data).toBeDefined())
    expect(result.current.isRefreshingAfterDeployment).toBe(false)

    let resolveStatus: (response: AxiosResponse<EnvironmentNetworkIsolationStatusResponse>) => void = () => undefined
    getStatus.mockReturnValueOnce(new Promise((resolve) => (resolveStatus = resolve)))
    mockDeploymentState('DEPLOYED')
    rerender()

    expect(result.current.isRefreshingAfterDeployment).toBe(true)
    await waitFor(() => expect(getStatus).toHaveBeenCalledTimes(2))
    expect(result.current.isRefreshingAfterDeployment).toBe(true)

    resolveStatus({
      data: { isolated: true, state: 'PENDING_REDEPLOY', reason: 'SETTINGS_CHANGED' },
    } as AxiosResponse<EnvironmentNetworkIsolationStatusResponse>)

    await waitFor(() => expect(result.current.isRefreshingAfterDeployment).toBe(false))
    expect(result.current.data).toEqual({ isolated: true, state: 'PENDING_REDEPLOY', reason: 'SETTINGS_CHANGED' })
  })

  it('holds the cached status back until the read after the latest of two deployment ends settles', async () => {
    mockDeploymentState('DEPLOYING')
    const { result, rerender, getStatus } = renderStatusHook()
    await waitFor(() => expect(result.current.data).toBeDefined())

    const firstRead = pending()
    getStatus.mockReturnValueOnce(firstRead.promise)
    mockDeploymentState('DEPLOYED')
    rerender()
    await waitFor(() => expect(getStatus).toHaveBeenCalledTimes(2))

    mockDeploymentState('DEPLOYING')
    rerender()
    const secondRead = pending()
    getStatus.mockReturnValueOnce(secondRead.promise)
    mockDeploymentState('DEPLOYED')
    rerender()
    await waitFor(() => expect(getStatus).toHaveBeenCalledTimes(3))

    await act(async () => {
      firstRead.resolve({ data: { isolated: true, state: 'APPLIED', reason: null } } as StatusResponse)
      await firstRead.promise
    })
    expect(result.current.isRefreshingAfterDeployment).toBe(true)

    secondRead.resolve({
      data: { isolated: true, state: 'PENDING_REDEPLOY', reason: 'SETTINGS_CHANGED' },
    } as StatusResponse)
    await waitFor(() => expect(result.current.isRefreshingAfterDeployment).toBe(false))
    expect(result.current.data).toEqual({ isolated: true, state: 'PENDING_REDEPLOY', reason: 'SETTINGS_CHANGED' })
  })

  it('drops a first read still in flight when the deployment ends, for the read after it', async () => {
    const firstRead = pending()
    const readAfterDeployment = pending()
    mockDeploymentState('DEPLOYING')
    const { result, rerender, getStatus } = renderStatusHook({ firstRead: firstRead.promise })
    await waitFor(() => expect(getStatus).toHaveBeenCalledTimes(1))

    getStatus.mockReturnValueOnce(readAfterDeployment.promise)
    mockDeploymentState('DEPLOYED')
    rerender()
    await waitFor(() => expect(getStatus).toHaveBeenCalledTimes(2))

    await act(async () => {
      firstRead.resolve({ data: { isolated: true, state: 'APPLIED', reason: null } } as StatusResponse)
      await firstRead.promise
    })
    expect(result.current.data).toBeUndefined()
    expect(result.current.isRefreshingAfterDeployment).toBe(true)

    readAfterDeployment.resolve({
      data: { isolated: true, state: 'PENDING_REDEPLOY', reason: 'SETTINGS_CHANGED' },
    } as StatusResponse)
    await waitFor(() => expect(result.current.isRefreshingAfterDeployment).toBe(false))
    expect(result.current.data).toEqual({ isolated: true, state: 'PENDING_REDEPLOY', reason: 'SETTINGS_CHANGED' })
  })

  it("does not cancel another environment's first read after a deployment ended on the previous one", async () => {
    mockDeploymentState('DEPLOYING')
    const { result, rerender, getStatus, queryClient } = renderStatusHook()
    await waitFor(() => expect(result.current.data).toBeDefined())
    mockDeploymentState('DEPLOYED')
    rerender({ environmentId: 'environment-id' })
    await waitFor(() => expect(result.current.isRefreshingAfterDeployment).toBe(false))
    const cancelQueries = jest.spyOn(queryClient, 'cancelQueries')

    rerender({ environmentId: 'other-environment-id' })

    await waitFor(() => expect(result.current.data).toBeDefined())
    expect(cancelQueries).not.toHaveBeenCalled()
    expect(getStatus.mock.calls.filter(([id]) => id === 'other-environment-id')).toHaveLength(1)
    expect(result.current.isRefreshingAfterDeployment).toBe(false)
  })

  it('holds the status back after a new end on an environment revisited while its old read was pending', async () => {
    mockDeploymentState('DEPLOYING')
    const { result, rerender, getStatus } = renderStatusHook()
    await waitFor(() => expect(result.current.data).toBeDefined())

    const oldRead = pending()
    getStatus.mockReturnValueOnce(oldRead.promise)
    mockDeploymentState('DEPLOYED')
    rerender({ environmentId: 'environment-id' })
    await waitFor(() => expect(getStatus).toHaveBeenCalledTimes(2))

    rerender({ environmentId: 'other-environment-id' })
    await waitFor(() => expect(result.current.data).toBeDefined())
    rerender({ environmentId: 'environment-id' })
    await act(async () => {
      oldRead.resolve({ data: { isolated: true, state: 'APPLIED', reason: null } } as StatusResponse)
      await oldRead.promise
    })

    const newRead = pending()
    getStatus.mockReturnValueOnce(newRead.promise)
    mockDeploymentState('DEPLOYING')
    rerender({ environmentId: 'environment-id' })
    mockDeploymentState('DEPLOYED')
    rerender({ environmentId: 'environment-id' })
    await waitFor(() => expect(getStatus).toHaveBeenCalledTimes(4))
    await act(async () => {
      await Promise.resolve()
    })
    expect(result.current.isRefreshingAfterDeployment).toBe(true)

    newRead.resolve({
      data: { isolated: true, state: 'PENDING_REDEPLOY', reason: 'SETTINGS_CHANGED' },
    } as StatusResponse)
    await waitFor(() => expect(result.current.isRefreshingAfterDeployment).toBe(false))
    expect(result.current.data).toEqual({ isolated: true, state: 'PENDING_REDEPLOY', reason: 'SETTINGS_CHANGED' })
  })

  it('does not hold the status back while nothing runs', async () => {
    mockDeploymentState('DEPLOYED')
    const { result, rerender } = renderStatusHook()
    await waitFor(() => expect(result.current.data).toBeDefined())

    mockDeploymentState('STOPPED')
    rerender()

    expect(result.current.isRefreshingAfterDeployment).toBe(false)
  })

  it('does not read the status again while nothing runs', async () => {
    mockDeploymentState('DEPLOYED')
    const { rerender, getStatus } = renderStatusHook()
    await waitFor(() => expect(getStatus).toHaveBeenCalledTimes(1))

    mockDeploymentState('STOPPED')
    rerender()

    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(getStatus).toHaveBeenCalledTimes(1)
  })
})

describe('isDeploymentRunning', () => {
  it.each<StateEnum>([
    'QUEUED',
    'DEPLOYMENT_QUEUED',
    'RESTART_QUEUED',
    'STOP_QUEUED',
    'DELETE_QUEUED',
    'BUILDING',
    'DEPLOYING',
    'RESTARTING',
    'STOPPING',
    'DELETING',
    'CANCELING',
  ])('says a deployment runs in %s', (state) => {
    mockDeploymentState(state)
    const { result } = renderStatusHook()

    expect(result.current.isDeploymentRunning).toBe(true)
  })

  it.each<StateEnum | undefined>(['DEPLOYED', 'RESTARTED', 'STOPPED', 'DEPLOYMENT_ERROR', 'CANCELED', undefined])(
    'says no deployment runs in %s',
    (state) => {
      mockDeploymentState(state)
      const { result } = renderStatusHook()

      expect(result.current.isDeploymentRunning).toBe(false)
    }
  )
})

describe('settleDeploymentEnd', () => {
  it('settles the deployment end of the environment it was read for', () => {
    expect(settleDeploymentEnd({ environmentId: 'environment-id', ended: 2, settled: 1 }, 'environment-id', 2)).toEqual(
      {
        environmentId: 'environment-id',
        ended: 2,
        settled: 2,
      }
    )
  })

  it('never lowers what is already settled', () => {
    expect(settleDeploymentEnd({ environmentId: 'environment-id', ended: 3, settled: 3 }, 'environment-id', 2)).toEqual(
      {
        environmentId: 'environment-id',
        ended: 3,
        settled: 3,
      }
    )
  })

  it("leaves another environment's state as it is", () => {
    const otherEnvironment = { environmentId: 'other-environment-id', ended: 0, settled: 0 }

    expect(settleDeploymentEnd(otherEnvironment, 'environment-id', 1)).toBe(otherEnvironment)
  })
})
