import { Provider as TooltipProvider } from '@radix-ui/react-tooltip'
import * as Sentry from '@sentry/react'
import {
  type Mutation,
  MutationCache,
  type Query,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'
import { RouterProvider, createRouter } from '@tanstack/react-router'
import axios from 'axios'
import posthog from 'posthog-js'
import { StrictMode, useEffect, useRef } from 'react'
import * as ReactDOM from 'react-dom/client'
import { FlatProviders, makeProvider } from 'react-flat-providers'
import { offerPaywallFromError } from '@qovery/shared/billing/feature'
import { devopsCopilotAxios } from '@qovery/shared/devops-copilot/data-access'
import { slackBotAxios } from '@qovery/shared/slack-bot/data-access'
import { LoaderSpinner, SkeletonProvider, type ToastStatus, toast, toastError } from '@qovery/shared/ui'
import { useCaptureUtmParams } from '@qovery/shared/util-hooks'
import {
  DEVOPS_COPILOT_API_BASE_URL,
  GIT_SHA,
  GTM,
  NODE_ENV,
  POSTHOG,
  POSTHOG_APIHOST,
  QOVERY_API,
  SLACK_BOT_API_URL,
} from '@qovery/shared/util-node-env'
import { useAuthInterceptor } from '@qovery/shared/utils'
import { configureQueryOnlineManager } from '@qovery/state/util-queries'
// TODO: Improve this import to use the shared/ui package
// eslint-disable-next-line @nx/enforce-module-boundaries
import '../../../libs/shared/ui/src/lib/styles/main.scss'
import { NotFoundPage } from './app/components/not-found-page/not-found-page'
import { ThemeProvider } from './app/components/theme-provider/theme-provider'
import { Auth0Wrapper, useAuth0Context } from './auth/auth0'
// Import the generated route tree
import { routeTree } from './routeTree.gen'
import { loadGoogleTagManager } from './utils/google-tag-manager'
import { loadSnitcher } from './utils/snitcher'

type ToastArgs = {
  status?: ToastStatus
  title: string
  description?: string
  callback?: () => void
  labelAction?: string
}

const SENTRY_DSN = 'https://666b0bd18086c3b730597ee1b8c97eb0@o471935.ingest.us.sentry.io/4507661194625024'
const SNITCHER_PROFILE_ID = '8429550'

let isSentryInitialized = false

function initSentry() {
  if (isSentryInitialized || NODE_ENV !== 'production') return

  try {
    Sentry.init({
      release: GIT_SHA,
      dsn: SENTRY_DSN,
    })

    isSentryInitialized = true
  } catch (error) {
    console.error('Failed to initialize Sentry', error)
  }
}

interface _QueryMeta {
  notifyOnSuccess?: boolean | ((data: unknown, query: Query<unknown, unknown, unknown>) => ToastArgs) | ToastArgs
  notifyOnError?: boolean | { title: string; description?: string }
}

interface _MutationMeta {
  notifyOnSuccess?:
    | boolean
    | ((
        data: unknown,
        variables: unknown,
        context: unknown,
        mutation: Mutation<unknown, unknown, unknown>
      ) => ToastArgs)
    | ToastArgs
  notifyOnError?: boolean | { title: string; description?: string }
}

declare module '@tanstack/react-query' {
  interface MutationMeta extends _MutationMeta {}
  interface QueryMeta extends _QueryMeta {}
}

// posthog init
posthog.init(POSTHOG, {
  api_host: POSTHOG_APIHOST,
  capture_pageview: 'history_change',
})

// Tag scripts are loaded as external scripts (no inline snippet) to comply with the CSP
if (GTM) {
  loadGoogleTagManager(GTM)
  // Snitcher was previously injected by a GTM Custom HTML tag, so it keeps following the GTM setup
  loadSnitcher(SNITCHER_PROFILE_ID)
}

configureQueryOnlineManager()

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
    },
  },
  mutationCache: new MutationCache({
    onSuccess(data, variables, context, mutation) {
      if (mutation.meta?.notifyOnSuccess) {
        if (mutation.meta.notifyOnSuccess === true) {
          toast('success', JSON.stringify(data))
        } else {
          const {
            status = 'success',
            title,
            description,
            callback,
            labelAction,
          } = typeof mutation.meta.notifyOnSuccess === 'function'
            ? mutation.meta.notifyOnSuccess(data, variables, context, mutation)
            : mutation.meta.notifyOnSuccess
          toast(status, title, description, callback, labelAction)
        }
      }
    },
    onError(error, _variables, _context, mutation) {
      const notifyError = () => {
        if (mutation.meta?.notifyOnError === true) {
          toastError(error as Error)
        } else if (mutation.meta?.notifyOnError) {
          toastError(error as Error, mutation.meta.notifyOnError.title, mutation.meta.notifyOnError.description)
        }
      }
      if (!offerPaywallFromError(error, notifyError)) notifyError()
    },
  }),
  queryCache: new QueryCache({
    onSuccess(data, query) {
      if (query.meta?.notifyOnSuccess) {
        if (query.meta.notifyOnSuccess === true) {
          toast('success', JSON.stringify(data))
        } else {
          const {
            status = 'success',
            title,
            description,
            callback,
            labelAction,
          } = typeof query.meta.notifyOnSuccess === 'function'
            ? query.meta.notifyOnSuccess(data, query)
            : query.meta.notifyOnSuccess
          toast(status, title, description, callback, labelAction)
        }
      }
    },
    onError(error, query) {
      if (query.meta?.notifyOnError) {
        if (query.meta.notifyOnError === true) {
          toastError(error as Error)
        } else {
          toastError(error as Error, query.meta.notifyOnError.title, query.meta.notifyOnError.description)
        }
      }
    },
  }),
})

function App() {
  const auth = useAuth0Context()
  const routerRef = useRef<ReturnType<typeof createRouter> | null>(null)

  if (!routerRef.current) {
    routerRef.current = createRouter({
      routeTree,
      context: { auth, queryClient },
      defaultNotFoundComponent: NotFoundPage,
    })
  }

  const router = routerRef.current

  useEffect(() => {
    initSentry()
  }, [])

  useCaptureUtmParams()

  // Keep PostHog's identified user in sync once Auth0 resolves the session
  useEffect(() => {
    if (!auth.user?.sub) {
      Sentry.setUser(null)
      return
    }

    posthog.identify(auth.user.sub, {
      ...auth.user,
    })

    Sentry.setUser({
      id: auth.user.sub,
      email: auth.user.email,
      username: auth.user.name,
    })
  }, [auth.user])

  useAuthInterceptor(axios, QOVERY_API)
  useAuthInterceptor(devopsCopilotAxios, DEVOPS_COPILOT_API_BASE_URL)
  useAuthInterceptor(slackBotAxios, SLACK_BOT_API_URL)

  if (auth.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <LoaderSpinner />
      </div>
    )
  }

  return <RouterProvider router={router} context={{ auth, queryClient }} />
}

const root = ReactDOM.createRoot(document.getElementById('root') as HTMLElement)

root.render(
  <StrictMode>
    <FlatProviders
      providers={[
        ThemeProvider,
        SkeletonProvider,
        TooltipProvider,
        Auth0Wrapper,
        makeProvider(QueryClientProvider, { client: queryClient }),
      ]}
    >
      <App />
    </FlatProviders>
  </StrictMode>
)
