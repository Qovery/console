import { QueryClient } from '@tanstack/react-query'
import { waitForStackExecution } from './wait-for-stack-execution'

describe('waitForStackExecution', () => {
  const ack = { deployment_id: 'current', execution_id: 'queue-id' }

  beforeEach(() => {
    jest.useFakeTimers()
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('only continues once the acknowledged deployment has its own environment execution', async () => {
    const client = new QueryClient()
    const read = jest
      .spyOn(client, 'fetchQuery')
      .mockResolvedValueOnce([{ id: 'stack', latest_deployment: { id: 'previous', status: 'RUNNING' } }])
      .mockResolvedValueOnce([
        { id: 'stack', latest_deployment: { id: 'current', status: 'DEPLOYING', execution_id: 'queued' } },
      ])
      .mockResolvedValueOnce([
        { id: 'stack', latest_deployment: { id: 'current', status: 'DEPLOYING', execution_id: 'env-42' } },
      ])
    const started = waitForStackExecution(client, 'env', 'stack', ack)
    await jest.runAllTimersAsync()
    await expect(started).resolves.toBe(true)
    expect(read).toHaveBeenCalledTimes(3)
  })

  it('stops when the stack stays queued', async () => {
    const client = new QueryClient()
    jest
      .spyOn(client, 'fetchQuery')
      .mockResolvedValue([
        { id: 'stack', latest_deployment: { id: 'current', status: 'DEPLOYING', execution_id: 'queued' } },
      ])
    const started = waitForStackExecution(client, 'env', 'stack', ack)
    await jest.advanceTimersByTimeAsync(30_000)
    await expect(started).resolves.toBe(false)
  })

  it('stops on an unreadable deployment', async () => {
    const client = new QueryClient()
    jest.spyOn(client, 'fetchQuery').mockRejectedValue(new Error('Unavailable'))
    const started = waitForStackExecution(client, 'env', 'stack', ack)
    await jest.runAllTimersAsync()
    await expect(started).resolves.toBe(false)
  })
})
