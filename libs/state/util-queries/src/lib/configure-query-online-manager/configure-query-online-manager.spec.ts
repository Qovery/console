/**
 * @jest-environment jsdom
 */
import { QueryClient, onlineManager } from '@tanstack/react-query'
import { configureQueryOnlineManager } from './configure-query-online-manager'

describe('Console query connectivity', () => {
  const client = new QueryClient()
  const queryKey = ['organizations']

  beforeEach(() => {
    jest.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false)
    configureQueryOnlineManager()
    client.mount()
  })

  afterEach(() => {
    client.unmount()
    client.clear()
    onlineManager.setOnline(undefined)
    jest.restoreAllMocks()
  })

  it('loads organizations when Chromium starts with a stale offline flag', async () => {
    const queryFn = jest.fn().mockResolvedValue([{ id: 'existing-organization' }])
    const result = client.fetchQuery({ queryKey, queryFn })

    expect(queryFn).toHaveBeenCalledTimes(1)
    await expect(result).resolves.toEqual([{ id: 'existing-organization' }])
  })

  it('pauses requests on disconnect and resumes them on reconnect', async () => {
    window.dispatchEvent(new Event('offline'))
    const queryFn = jest.fn().mockResolvedValue([])
    const result = client.fetchQuery({ queryKey, queryFn })

    expect(client.getQueryState(queryKey)?.fetchStatus).toBe('paused')
    expect(queryFn).not.toHaveBeenCalled()

    window.dispatchEvent(new Event('online'))

    await expect(result).resolves.toEqual([])
    expect(queryFn).toHaveBeenCalledTimes(1)
  })
})
