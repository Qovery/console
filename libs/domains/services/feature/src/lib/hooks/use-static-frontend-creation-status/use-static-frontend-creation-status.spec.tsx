import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { useStaticFrontendCreationStatus } from './use-static-frontend-creation-status'

const mockStack = jest.fn()
const mockOutputs = jest.fn()
jest.mock('@qovery/state/util-queries', () => ({
  queries: {
    services: {
      blueprint: ({ blueprintId, deploymentId }: { blueprintId: string; deploymentId?: string }) => ({
        queryKey: ['blueprint', blueprintId, deploymentId],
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
  client.setQueryData(['services', 'env'], [])
  client.setQueryData(['stacks', 'env'], [])
  mockStack.mockResolvedValue({
    name: 'demo',
    latest_deployment: { id, status, failed_member: 'cdn', error_message: 'Access denied' },
    members: [{ stage: 'cdn', service_type: 'TERRAFORM', service_id: 'abc12345-1234' }],
  })
  const { result } = renderHook(() => useStaticFrontendCreationStatus(created), {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  })
  return { client, result }
}
const created = { id: 'stack', deployment_id: 'dispatch', environment_id: 'env' }
beforeEach(() => {
  jest.clearAllMocks()
})

it('refreshes services and their stacks when publication finishes and returns the CDN URL', async () => {
  mockOutputs.mockResolvedValue([
    { key: 'QOVERY_OUTPUT_TERRAFORM_ZABC12345_URL', value: 'https://demo.cloudfront.net' },
  ])
  const { client, result } = setup('RUNNING')
  await waitFor(() => expect(result.current.output.data).toBe('https://demo.cloudfront.net'))
  expect(client.getQueryState(['services', 'env'])?.isInvalidated).toBe(true)
  expect(client.getQueryState(['stacks', 'env'])?.isInvalidated).toBe(true)
})

it.each([
  ['FAILED', 'dispatch', 'stopped'],
  ['RUNNING', 'other', 'replaced'],
])('skips output for %s deployment %s', async (status, id, state) => {
  const { result } = setup(status, id)
  await waitFor(() => expect(result.current.state).toBe(state))
  expect(mockOutputs).not.toHaveBeenCalled()
})

it('does not show a previous failure while retrying the same blueprint', async () => {
  const client = new QueryClient()
  client.setQueryData(['blueprint', 'stack', 'previous'], { latest_deployment: { id: 'previous', status: 'FAILED' } })
  mockStack.mockResolvedValueOnce({ latest_deployment: { id: 'dispatch', status: 'DEPLOYING' } })
  const { result } = renderHook(() => useStaticFrontendCreationStatus(created), {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  })
  expect(result.current.state).toBe('pending')
  expect(result.current.stack.data).toBeUndefined()
  await waitFor(() => expect(result.current.stack.data?.latest_deployment?.id).toBe('dispatch'))
})
