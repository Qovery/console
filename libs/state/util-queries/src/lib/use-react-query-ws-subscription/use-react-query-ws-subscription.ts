import { useAuth0 } from '@auth0/auth0-react'
import { type QueryClient, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'

// Inspired by:
// https://tkdodo.eu/blog/using-web-sockets-with-react-query

export interface UseReactQueryWsSubscriptionProps {
  /** WebSocket origin and pathname */
  url: string
  /** WebSocket searchParams is an object converted to URLSearchParams. Note `bearer_token` is already handled by this hook */
  urlSearchParams?: string[][] | Record<string, string | undefined> | string | URLSearchParams
  /** WebSocket onmessage will be automatically handled if they are aligned with the expected format (https://tkdodo.eu/blog/using-web-sockets-with-react-query#consuming-data) otherwise you should provide an handler */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onMessage?: (queryClient: QueryClient, data: any) => void
  onQueryInvalidated?: (queryClient: QueryClient, data: InvalidateOperation) => void
  onOpen?: (queryClient: QueryClient, event: Event) => void
  onError?: (queryClient: QueryClient, event: Event) => void
  onClose?: (QueryClient: QueryClient, event: CloseEvent) => void
  /** Called on every close not caused by unmount, including while automatic retries continue */
  onDisconnect?: (queryClient: QueryClient, event: CloseEvent) => void
  enabled?: boolean
  /* `boolean` to enable or disable reconnection or `number` to set the maximum number of attempts */
  shouldReconnect?: boolean | number
  /** Reset the reconnect backoff at the first message of a socket instead of when it opens */
  resetBackoffOnFirstMessage?: boolean
}

interface InvalidateOperation {
  entity: string[]
  id?: string
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function isInvalidateOperation(data: any): data is InvalidateOperation {
  return Array.isArray(data?.entity)
}

function parseWebSocketMessageData(data: MessageEvent['data']) {
  if (typeof data !== 'string') {
    return data
  }

  try {
    return JSON.parse(data)
  } catch {
    return data
  }
}

// TODO: Add better naming for the hook we can use it without ReactQuery
export function useReactQueryWsSubscription({
  url,
  urlSearchParams,
  onMessage,
  onQueryInvalidated,
  onOpen,
  onError,
  onClose,
  onDisconnect,
  enabled = true,
  shouldReconnect = false,
  resetBackoffOnFirstMessage = false,
}: UseReactQueryWsSubscriptionProps) {
  const queryClient = useQueryClient()
  const { getAccessTokenSilently } = useAuth0()

  const MAX_RECONNECT_ATTEMPTS = typeof shouldReconnect === 'number' ? shouldReconnect : Infinity

  let _urlSearchParams: string[][] | Record<string, string> | string | URLSearchParams

  if (urlSearchParams && !Array.isArray(urlSearchParams) && typeof urlSearchParams != 'string') {
    let entries
    if (urlSearchParams instanceof URLSearchParams) {
      entries = [...urlSearchParams.entries()]
    } else {
      entries = Object.entries(urlSearchParams)
    }
    _urlSearchParams = Object.fromEntries(entries.filter((e): e is [string, string] => Boolean(e[1])))
  } else {
    _urlSearchParams = urlSearchParams ?? ''
  }

  const searchParams = new URLSearchParams(_urlSearchParams)
  const searchParamsString = searchParams.toString()
  const reconnectCount = useRef<number>(0)
  // Reset once a socket opens (or sends its first message), unlike reconnectCount which enforces the maximum number of attempts
  const backoffAttempt = useRef<number>(0)
  const queryClientRef = useRef(queryClient)
  const getAccessTokenSilentlyRef = useRef(getAccessTokenSilently)
  const callbacksRef = useRef({ onClose, onDisconnect, onError, onMessage, onOpen, onQueryInvalidated })

  queryClientRef.current = queryClient
  getAccessTokenSilentlyRef.current = getAccessTokenSilently
  callbacksRef.current = { onClose, onDisconnect, onError, onMessage, onOpen, onQueryInvalidated }

  useEffect(() => {
    if (!enabled) {
      return
    }

    // A socket opening no longer resets the backoff, so a new url must not inherit the previous one's
    if (resetBackoffOnFirstMessage) {
      backoffAttempt.current = 0
    }

    let timeout: ReturnType<typeof setTimeout> | undefined
    const controller = new AbortController()
    let canReconnect = shouldReconnect

    async function connect({ signal }: { signal: AbortSignal }) {
      const token = await getAccessTokenSilentlyRef.current()
      if (signal.aborted) {
        return
      }

      const websocket = new WebSocket(`${url}?${searchParamsString}`, ['v1', 'auth.bearer.' + token])

      websocket.onopen = async (event) => {
        if (!resetBackoffOnFirstMessage) {
          backoffAttempt.current = 0
        }
        callbacksRef.current.onOpen?.(queryClientRef.current, event)
      }
      websocket.onmessage = async (event) => {
        if (signal.aborted) {
          return
        }

        if (resetBackoffOnFirstMessage) {
          backoffAttempt.current = 0
        }

        const data = parseWebSocketMessageData(event.data)

        if (isInvalidateOperation(data)) {
          const queryKey = [...data.entity, data.id].filter(Boolean)
          queryClientRef.current.invalidateQueries({ queryKey })
          callbacksRef.current.onQueryInvalidated?.(queryClientRef.current, data)
        } else {
          // XXX: Don't know how to handle it, let the caller handle it
          callbacksRef.current.onMessage?.(queryClientRef.current, data)
        }
      }
      websocket.onerror = async (event) => {
        callbacksRef.current.onError?.(queryClientRef.current, event)
      }
      websocket.onclose = async (event) => {
        if (signal.aborted) {
          return
        }

        callbacksRef.current.onDisconnect?.(queryClientRef.current, event)

        if (canReconnect && reconnectCount.current < MAX_RECONNECT_ATTEMPTS) {
          timeout = setTimeout(
            function () {
              reconnectCount.current++
              backoffAttempt.current++
              connect({ signal })
            },
            // Exponential Backoff
            // attemptNumber will be 0 the first time it attempts to reconnect, so this equation results in a reconnect pattern of 5 second, 10 seconds, 20 seconds, 40 seconds, 80 seconds, and then caps at 100 seconds until the maximum number of attempts is reached
            Math.min(Math.pow(2, backoffAttempt.current) * 5000, 100_000)
          )
        } else {
          callbacksRef.current.onClose?.(queryClientRef.current, event)
        }
      }

      const onAbort = () => {
        canReconnect = false
        websocket.close()
        if (timeout) {
          clearTimeout(timeout)
        }
        signal.removeEventListener('abort', onAbort)
      }
      signal.addEventListener('abort', onAbort)
    }

    connect({ signal: controller.signal })

    return () => {
      controller.abort()
    }
  }, [shouldReconnect, MAX_RECONNECT_ATTEMPTS, url, searchParamsString, enabled, resetBackoffOnFirstMessage])
}

export default useReactQueryWsSubscription
