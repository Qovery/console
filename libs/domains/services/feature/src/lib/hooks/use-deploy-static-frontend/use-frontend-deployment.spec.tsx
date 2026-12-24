import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { toast } from '@qovery/shared/ui'
import { frontendDeploymentKey, useFrontendDeployment } from './use-frontend-deployment'

const mockStack = jest.fn()
const mockOutputs = jest.fn()
jest.mock('@qovery/shared/ui', () => ({ toast: jest.fn() }))
jest.mock('@qovery/state/util-queries', () => ({
  queries: {
    services: {
      blueprint: ({ blueprintId }: { blueprintId: string }) => ({
        queryKey: ['blueprint', blueprintId],
        queryFn: mockStack,
      }),
      list: (id: string) => ({ queryKey: ['services', id] }),
      stacks: (id: string) => ({ queryKey: ['stacks', id] }),
    },
    variables: { list: () => ({ queryKey: ['outputs'], queryFn: mockOutputs }) },
  },
}))

function setup(status: string, id = 'dispatch') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(frontendDeploymentKey('env'), { id: 'stack', deployment_id: 'dispatch' })
  client.setQueryData(['services', 'env'], [])
  client.setQueryData(['stacks', 'env'], [])
  mockStack.mockResolvedValue({
    name: 'demo',
    latest_deployment: { id, status, failed_member: 'cdn', error_message: 'Access denied' },
    members: [{ stage: 'cdn', service_type: 'TERRAFORM', service_id: 'abc12345-1234' }],
  })
  renderHook(() => useFrontendDeployment('env'), {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  })
  return client
}
beforeEach(() => jest.clearAllMocks())

it('refreshes the list and its stacks when a Terraform member appears before publication', async () => {
  const client = setup('DEPLOYING')
  await waitFor(() => expect(client.getQueryState(['services', 'env'])?.isInvalidated).toBe(true))
  expect(client.getQueryState(['stacks', 'env'])?.isInvalidated).toBe(true)
  expect(toast).not.toHaveBeenCalled()
})

it('offers the published CDN URL for this frontend', async () => {
  mockOutputs.mockResolvedValue([
    { key: 'QOVERY_OUTPUT_TERRAFORM_ZABC12345_URL', value: 'https://demo.cloudfront.net' },
  ])
  const client = setup('RUNNING')
  await waitFor(() =>
    expect(toast).toHaveBeenCalledWith('success', 'Frontend deployed', 'demo', expect.any(Function), 'Open site')
  )
  expect(client.getQueryData(frontendDeploymentKey('env'))).toBeNull()
})

it('reports a failed stage after navigation', async () => {
  setup('FAILED')
  await waitFor(() => expect(toast).toHaveBeenCalledWith('error', 'Frontend deployment stopped', 'cdn · Access denied'))
})

it('ignores a newer deployment', async () => {
  const client = setup('RUNNING', 'other')
  await waitFor(() => expect(client.getQueryData(frontendDeploymentKey('env'))).toBeNull())
  expect(toast).not.toHaveBeenCalled()
})

it('stops tracking and warns when deployment status cannot be read', async () => {
  mockStack.mockRejectedValueOnce(new Error('Unavailable'))
  const client = setup('DEPLOYING')
  await waitFor(() => expect(client.getQueryData(frontendDeploymentKey('env'))).toBeNull())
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
  client.setQueryData(frontendDeploymentKey('env'), newer)
  await waitFor(() => expect(client.getQueryState(['blueprint', 'stack'])?.status).toBe('error'))
  expect(client.getQueryData(frontendDeploymentKey('env'))).toEqual(newer)
  expect(toast).not.toHaveBeenCalled()
})
