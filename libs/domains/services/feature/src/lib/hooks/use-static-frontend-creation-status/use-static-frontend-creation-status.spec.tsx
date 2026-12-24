import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { toast } from '@qovery/shared/ui'
import { pendingFrontends } from '../../utils/frontend-deployment/frontend-deployment'
import { useStaticFrontendCreationStatus } from './use-static-frontend-creation-status'

const mockStack = jest.fn()
const mockOutputs = jest.fn()
jest.mock('@qovery/shared/ui', () => ({ toast: jest.fn() }))
jest.mock('@qovery/state/util-queries', () => ({
  queries: {
    services: {
      blueprint: ({ blueprintId, deploymentId }: { blueprintId: string; deploymentId?: string }) => ({
        queryKey: ['blueprint', blueprintId, deploymentId],
        queryFn: mockStack,
      }),
      list: (id: string) => ({ queryKey: ['services', id] }),
    },
    variables: { list: () => ({ queryKey: ['outputs'], queryFn: mockOutputs }) },
  },
}))

function setup(status: string, id = 'dispatch') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  pendingFrontends.set('env', { id: 'stack', deployment_id: 'dispatch' })
  client.setQueryData(['services', 'env'], [])
  mockStack.mockResolvedValue({
    name: 'demo',
    latest_deployment: { id, status, failed_member: 'cdn', error_message: 'Access denied' },
    members: [{ stage: 'cdn', service_type: 'TERRAFORM', service_id: 'abc12345-1234' }],
  })
  renderHook(() => useStaticFrontendCreationStatus('env'), {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  })
  return client
}
beforeEach(() => {
  jest.clearAllMocks()
  pendingFrontends.clear()
})

it('refreshes the list when a Terraform member appears before publication', async () => {
  const client = setup('DEPLOYING')
  await waitFor(() => expect(client.getQueryState(['services', 'env'])?.isInvalidated).toBe(true))
  expect(toast).not.toHaveBeenCalled()
})

it('offers the published CDN URL for this frontend', async () => {
  mockOutputs.mockResolvedValue([
    { key: 'QOVERY_OUTPUT_TERRAFORM_ZABC12345_URL', value: 'https://demo.cloudfront.net' },
  ])
  setup('RUNNING')
  await waitFor(() =>
    expect(toast).toHaveBeenCalledWith('success', 'Frontend deployed', 'demo', expect.any(Function), 'Open site')
  )
  expect(pendingFrontends.has('env')).toBe(false)
})

it('reports a failed stage after navigation', async () => {
  setup('FAILED')
  await waitFor(() => expect(toast).toHaveBeenCalledWith('error', 'Frontend deployment stopped', 'cdn · Access denied'))
})

it('ignores a newer deployment', async () => {
  setup('RUNNING', 'other')
  await waitFor(() => expect(pendingFrontends.has('env')).toBe(false))
  expect(toast).not.toHaveBeenCalled()
})

it('stops tracking and warns when deployment status cannot be read', async () => {
  mockStack.mockRejectedValueOnce(new Error('Unavailable'))
  setup('DEPLOYING')
  await waitFor(() => expect(pendingFrontends.has('env')).toBe(false))
  expect(toast).toHaveBeenCalledWith(
    'warning',
    'Frontend deployment status unavailable',
    'The deployment may still be running.'
  )
})

it('preserves a newer deployment when the previous status request fails', async () => {
  mockStack.mockRejectedValueOnce(new Error('Unavailable'))
  const client = setup('DEPLOYING')
  const newer = { id: 'stack', deployment_id: 'next' }
  pendingFrontends.set('env', newer)
  await waitFor(() => expect(client.getQueryState(['blueprint', 'stack', 'dispatch'])?.status).toBe('error'))
  expect(pendingFrontends.get('env')).toEqual(newer)
  expect(toast).not.toHaveBeenCalled()
})

it('does not show a previous failure while retrying the same blueprint', async () => {
  const client = new QueryClient()
  client.setQueryData(['blueprint', 'stack', 'previous'], { latest_deployment: { id: 'previous', status: 'FAILED' } })
  pendingFrontends.set('env', { id: 'stack', deployment_id: 'dispatch' })
  mockStack.mockResolvedValueOnce({ latest_deployment: { id: 'dispatch', status: 'DEPLOYING' } })
  const { result } = renderHook(() => useStaticFrontendCreationStatus('env'), {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  })
  expect(result.current.state).toBe('pending')
  expect(result.current.stack.data).toBeUndefined()
  await waitFor(() => expect(result.current.stack.data?.latest_deployment?.id).toBe('dispatch'))
  expect(toast).not.toHaveBeenCalled()
})

it('still notifies when the site URL is unavailable', async () => {
  mockOutputs.mockRejectedValueOnce(new Error('Unavailable'))
  setup('RUNNING')
  await waitFor(() => expect(toast).toHaveBeenCalledWith('success', 'Frontend deployed', 'demo'))
  expect(pendingFrontends.has('env')).toBe(false)
})

it('ignores a refresh of the shared environment variables during a build', async () => {
  const client = setup('DEPLOYING')
  await waitFor(() => expect(client.getQueryState(['services', 'env'])?.isInvalidated).toBe(true))
  await act(async () => {
    await client.fetchQuery({ queryKey: ['outputs'], queryFn: async () => [] })
  })
  expect(toast).not.toHaveBeenCalled()
  expect(pendingFrontends.has('env')).toBe(true)
})
