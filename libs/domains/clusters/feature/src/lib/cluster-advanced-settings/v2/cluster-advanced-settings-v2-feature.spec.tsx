import { QueryClient, QueryObserver, onlineManager, useQuery, useQueryClient } from '@tanstack/react-query'
import { MotionGlobalConfig } from 'framer-motion'
import {
  type AdvancedSettingsContextResponse,
  type Cluster,
  type ClusterAdvancedSettingDefinition,
  type ClusterAdvancedSettingsDefinitionsResponse,
  type ClusterStatus,
  ClustersApi,
} from 'qovery-typescript-axios'
import { useState } from 'react'
import { Section, SettingsCatalog, useModal } from '@qovery/shared/ui'
import { act, renderWithProviders, screen, waitFor, within } from '@qovery/shared/util-tests'
import { queries } from '@qovery/state/util-queries'
import { useDeployCluster } from '../../hooks/use-deploy-cluster/use-deploy-cluster'
import { ClusterAdvancedSettingsV2Feature } from './cluster-advanced-settings-v2-feature'
import { CPU_THRESHOLD, IMAGE_RETENTION, MAX_INSTANCES, MIN_INSTANCES } from './number-fixtures'
import { KAPSULE_ONLY_REASON, MIRRORING_MODE, RETRY_ON, STATUS_CODES } from './setting-choices.fixtures'
import { TERRAFORM_PROVIDER } from './setting-notes'
import { REVEAL_DELAY_MS } from './setting-number-field'
import { SCROLL_START_WAIT_MS } from './when-scroll-lands'

interface MockLocation {
  hash: string
  search: Record<string, unknown>
}

const mockNavigate = jest.fn()
const mockUseBlocker = jest.fn()
let mockClusterId = 'cluster-id'
let mockLocation: MockLocation = { hash: '', search: {} }
const mockListeners = new Set<() => void>()
// Resolved unless a test says otherwise: the router has then already scrolled to the hash.
const mockRouter = {
  state: { location: { href: '/page' }, resolvedLocation: { href: '/page' } as { href: string } | undefined },
  resolvedListeners: new Set<(event: { toLocation: { href: string } }) => void>(),
  subscribe: (_: 'onResolved', listener: (event: { toLocation: { href: string } }) => void) => {
    mockRouter.resolvedListeners.add(listener)
    return () => {
      mockRouter.resolvedListeners.delete(listener)
    }
  },
}

function mockSubscribe(listener: () => void) {
  mockListeners.add(listener)
  return () => {
    mockListeners.delete(listener)
  }
}

function setLocation(location: Partial<MockLocation>) {
  mockLocation = { ...mockLocation, ...location }
  mockListeners.forEach((listener) => listener())
}

// Applies a navigation the way the router does, so the page reads the new hash and search.
function navigateLikeTheRouter({
  hash,
  search,
}: {
  hash?: string | true
  search?: true | ((search: Record<string, unknown>) => Record<string, unknown>)
}) {
  const nextSearch = search === true ? mockLocation.search : search ? search(mockLocation.search) : {}
  setLocation({
    hash: hash === true ? mockLocation.hash : hash ?? '',
    search: Object.fromEntries(Object.entries(nextSearch).filter(([, value]) => value !== undefined)),
  })
}

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: 'organization-id', clusterId: mockClusterId }),
  useNavigate: () => mockNavigate,
  useRouter: () => mockRouter,
  useLocation: ({ select }: { select: (location: MockLocation) => unknown }) =>
    select(jest.requireActual('react').useSyncExternalStore(mockSubscribe, () => mockLocation)),
  useSearch: ({ select }: { select: (search: Record<string, unknown>) => unknown }) =>
    select(jest.requireActual('react').useSyncExternalStore(mockSubscribe, () => mockLocation).search),
  useBlocker: (options: unknown) => mockUseBlocker(options),
}))

const mockToast = jest.fn()
jest.mock('@qovery/shared/ui', () => ({
  ...jest.requireActual('@qovery/shared/ui'),
  toast: (...args: unknown[]) => mockToast(...args),
}))

const mockCaptureException = jest.fn()
jest.mock('@sentry/react', () => ({
  ...jest.requireActual('@sentry/react'),
  captureException: (...args: unknown[]) => mockCaptureException(...args),
}))

const mockMutate = jest.fn()
let mockIsSaving = false
jest.mock('../../hooks/use-patch-cluster-advanced-settings/use-patch-cluster-advanced-settings', () => ({
  usePatchClusterAdvancedSettings: () => ({ mutate: mockMutate, isLoading: mockIsSaving }),
}))

const mockUseClusterAdvancedSettings = jest.fn()
const mockUseClusterAdvancedSettingsDefinitions = jest.fn()
const mockUseClusterAdvancedSettingsContext = jest.fn()
const mockUseCluster = jest.fn()

jest.mock('../../hooks/use-cluster-advanced-settings/use-cluster-advanced-settings', () => ({
  useClusterAdvancedSettings: (props: unknown) => mockUseClusterAdvancedSettings(props),
}))
jest.mock('../../hooks/use-cluster-advanced-settings-definitions/use-cluster-advanced-settings-definitions', () => ({
  useClusterAdvancedSettingsDefinitions: () => mockUseClusterAdvancedSettingsDefinitions(),
}))
jest.mock('../../hooks/use-cluster-advanced-settings-context/use-cluster-advanced-settings-context', () => ({
  useClusterAdvancedSettingsContext: () => mockUseClusterAdvancedSettingsContext(),
}))
jest.mock('../../hooks/use-cluster/use-cluster', () => ({
  useCluster: (props: unknown) => mockUseCluster(props),
}))

const mockUseClusterStatus = jest.fn()
jest.mock('../../hooks/use-cluster-status/use-cluster-status', () => ({
  useClusterStatus: (props: unknown) => mockUseClusterStatus(props),
}))

const mockOpenInstructions = jest.fn()
jest.mock('../../hooks/use-wide-credentials-instructions/use-wide-credentials-instructions', () => ({
  useWideCredentialsInstructions: () => ({ isRequired: false, openInstructions: mockOpenInstructions }),
}))

const mockDeployCluster = jest.fn()
jest.mock('@qovery/domains/clusters/data-access', () => {
  const actual = jest.requireActual('@qovery/domains/clusters/data-access')
  return {
    ...actual,
    mutations: { ...actual.mutations, deployCluster: (...args: unknown[]) => mockDeployCluster(...args) },
  }
})
jest.mock('../cluster-advanced-settings-feature', () => ({
  ClusterAdvancedSettingsFeature: () => <div>Today's advanced settings</div>,
}))
jest.mock('@monaco-editor/react', () => jest.requireActual('./test-fixtures/monaco-editor-mock'))

function definition(
  key: string,
  overrides: Partial<ClusterAdvancedSettingDefinition> = {}
): ClusterAdvancedSettingDefinition {
  return {
    key,
    label: `Label of ${key}`,
    summary: `Summary of ${key}`,
    category: 'traffic',
    topic: 'timeouts',
    position: 1,
    default: null,
    cluster_kinds: [],
    secret_fields: [],
    docs_url: null,
    ...overrides,
  }
}

const DEFINITIONS: ClusterAdvancedSettingsDefinitionsResponse = {
  categories: [
    {
      id: 'traffic',
      title: 'Traffic',
      topics: [{ id: 'timeouts', title: 'Timeouts', description: 'How long requests wait.' }],
    },
    {
      id: 'security_and_access',
      title: 'Security and access',
      topics: [{ id: 'network_isolation', title: 'Network isolation', description: 'Who reaches what.' }],
    },
  ],
  settings: [
    definition('traffic.timeout', {
      unit: 'seconds',
      default: 60,
      docs_url: 'https://docs.example.com/timeout',
      details: 'How long a request waits.\n\nApplies to every route.',
      use_case: 'Raise it for slow uploads.',
    }),
    definition('traffic.retries', { position: 2, default: 3 }),
    definition('security.isolation', { category: 'security_and_access', topic: 'network_isolation', docs_url: '' }),
    definition('security.mtls', {
      category: 'security_and_access',
      topic: 'network_isolation',
      position: 2,
      default: false,
    }),
  ],
}

const CONTEXT: AdvancedSettingsContextResponse = {
  settings: [{ key: 'security.mtls', supported: false, unsupported_reason: 'Needs a newer cluster version.' }],
}

const VALUES = { 'traffic.timeout': 30, 'security.mtls': true, 'registry.mirroring_mode': 'service' }

const CLUSTER: Pick<Cluster, 'id' | 'cloud_provider' | 'kubernetes'> = {
  id: 'cluster-id',
  cloud_provider: 'AWS',
  kubernetes: 'MANAGED',
}

const UPDATABLE_CLUSTER = {
  ...CLUSTER,
  name: 'production',
  organization: { id: 'organization-id' },
  deployment_status: 'OUT_OF_DATE',
} as Cluster

const DEPLOYED_STATUS: Pick<ClusterStatus, 'cluster_id' | 'status' | 'is_deployed'> = {
  cluster_id: 'cluster-id',
  status: 'DEPLOYED',
  is_deployed: true,
}

function query({
  data,
  error,
  isLoading = false,
  isFetching = false,
  errorUpdateCount = error === undefined ? 0 : 1,
}: { data?: unknown; error?: unknown; isLoading?: boolean; isFetching?: boolean; errorUpdateCount?: number } = {}) {
  return {
    data,
    error,
    isLoading,
    isError: error !== undefined,
    isLoadingError: error !== undefined && data === undefined,
    isFetching,
    errorUpdateCount,
    refetch: jest.fn().mockResolvedValue({ data, isError: error !== undefined }),
  }
}

// Refetching a query that never had data: react-query sets it back to `loading` and clears its error.
const retrying = () => query({ isLoading: true, isFetching: true, errorUpdateCount: 1 })

const forbidden = { response: { status: 403 } }
const serverError = { response: { status: 500 } }

const scrolls: { id: string; options?: ScrollIntoViewOptions | boolean }[] = []

function renderPage() {
  return renderWithProviders(
    <Section>
      <ClusterAdvancedSettingsV2Feature />
    </Section>
  )
}

// `rerender` remounts the test providers: a state change re-renders the page without unmounting it.
function PageWithRerender() {
  const [, setRenderCount] = useState(0)
  return (
    <>
      <button onClick={() => setRenderCount((count) => count + 1)}>Re-render</button>
      <Section>
        <ClusterAdvancedSettingsV2Feature />
      </Section>
    </>
  )
}

// Answers the save sent as call `call` of the mutation, as react-query would.
function answerSave(error: unknown, call = 0) {
  const [, callbacks] = mockMutate.mock.calls[call] as [
    unknown,
    { onError: (error: unknown) => void; onSettled: () => void },
  ]
  act(() => {
    callbacks.onError(error)
    callbacks.onSettled()
  })
}

const refusal = (errors: unknown[]) => ({ response: { status: 400, data: { detail: 'Nothing was saved.', errors } } })
const conflictOn = (conflicts: unknown[]) => ({ response: { status: 409, data: { conflicts } } })

function isLoadingButton(button: HTMLElement) {
  return within(button).queryByTestId('spinner') !== null
}

function rowOf(label: string) {
  return screen.getByText(label).closest('li') as HTMLElement
}

describe('ClusterAdvancedSettingsV2Feature', () => {
  // The bar's exit sets `pointer-events: none`: a bar hidden and shown again at once stays unclickable until it ends.
  beforeAll(() => {
    MotionGlobalConfig.skipAnimations = true
  })

  afterAll(() => {
    MotionGlobalConfig.skipAnimations = false
  })

  beforeEach(() => {
    mockClusterId = 'cluster-id'
    mockLocation = { hash: '', search: {} }
    mockListeners.clear()
    mockRouter.state.resolvedLocation = { href: '/page' }
    mockRouter.resolvedListeners.clear()
    window.location.hash = ''
    mockNavigate.mockReset()
    mockUseBlocker.mockReset()
    mockToast.mockReset()
    mockMutate.mockReset()
    mockIsSaving = false
    mockCaptureException.mockReset()
    scrolls.length = 0
    Element.prototype.scrollIntoView = function (this: Element, options?: ScrollIntoViewOptions | boolean) {
      scrolls.push({ id: this.id, options })
    }
    mockUseClusterAdvancedSettings.mockReturnValue(query({ data: VALUES }))
    mockUseClusterAdvancedSettingsDefinitions.mockReturnValue(query({ data: DEFINITIONS }))
    mockUseClusterAdvancedSettingsContext.mockReturnValue(query({ data: CONTEXT }))
    mockUseCluster.mockReturnValue(query({ data: CLUSTER }))
    mockUseClusterStatus.mockReturnValue(query({ data: DEPLOYED_STATUS }))
    mockOpenInstructions.mockReset()
    mockDeployCluster.mockReset()
  })

  it('shows every category with its tab, topics and rows', () => {
    renderPage()

    const tabs = within(screen.getByRole('navigation', { name: 'Setting categories' })).getAllByRole('link')
    expect(tabs.map((tab) => [tab.textContent, tab.getAttribute('href')])).toEqual([
      ['Traffic, 2 settings', '#traffic'],
      ['Security and access, 2 settings', '#security-and-access'],
      ['Other, 1 setting', '#other'],
    ])
    expect(screen.getAllByRole('heading', { level: 2 }).map(({ textContent }) => textContent)).toEqual([
      'Traffic',
      'Security and access',
      'Other',
    ])
    expect(screen.getByRole('heading', { level: 3, name: 'Timeouts' })).toBeInTheDocument()
    expect(screen.getByText('30 seconds')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Copy traffic.timeout' })).toHaveTextContent('traffic.timeout')
  })

  it('flags an unsupported setting with the API reason, in a grey note', () => {
    renderPage()

    const row = rowOf('Label of security.mtls')
    expect(within(row).getByText('Not supported')).toBeInTheDocument()
    expect(within(row).getByText('Needs a newer cluster version.').closest('[data-accent-color]')).toHaveAttribute(
      'data-accent-color',
      'neutral'
    )
    expect(within(row).getByText('On')).toBeInTheDocument()
  })

  it('lists the settings with no category under "Other" by key, without a copy key button', () => {
    renderPage()

    const other = screen.getByRole('region', { name: 'Other' })
    expect(within(other).getByText('No description yet. Each one is listed by its key.')).toBeInTheDocument()
    expect(within(other).getAllByText('registry.mirroring_mode')).toHaveLength(1)
    expect(within(other).queryByRole('button', { name: /^Copy/ })).not.toBeInTheDocument()
    expect(within(other).getByText('service')).toBeInTheDocument()
  })

  it('shows the details, the use case and the docs link of a setting under Details', async () => {
    const { userEvent } = renderPage()
    const row = rowOf('Label of traffic.timeout')

    await userEvent.click(within(row).getByRole('button', { name: 'Details' }))

    expect(within(row).getByText('How long a request waits.')).toBeVisible()
    expect(within(row).getByText('Applies to every route.')).toBeVisible()
    expect(within(row).getByText('When to change it')).toBeVisible()
    expect(within(row).getByText('Raise it for slow uploads.')).toBeVisible()
    expect(within(row).getByRole('link', { name: 'Open the documentation' })).toHaveAttribute(
      'href',
      'https://docs.example.com/timeout'
    )
  })

  it('has no Details button for a setting without details and use case', () => {
    renderPage()

    expect(within(rowOf('Label of traffic.retries')).queryByRole('button', { name: 'Details' })).not.toBeInTheDocument()
  })

  describe('docs link', () => {
    it.each([
      [
        'the generated URL when the API sends none',
        'Label of traffic.retries',
        'https://www.qovery.com/docs/configuration/cluster-advanced-settings#traffic-retries',
      ],
      [
        'the generated URL when the API sends an empty one',
        'Label of security.isolation',
        'https://www.qovery.com/docs/configuration/cluster-advanced-settings#security-isolation',
      ],
    ])('opens %s in a new tab, in place of Details', (_, label, href) => {
      renderPage()

      const link = within(rowOf(label)).getByRole('link', { name: 'Open the documentation' })
      expect(link).toHaveAttribute('href', href)
      expect(link).toHaveAttribute('target', '_blank')
    })

    it('has no icon link on the label line', () => {
      renderPage()

      expect(screen.queryByRole('link', { name: /^Documentation for/ })).not.toBeInTheDocument()
    })
  })

  it('scrolls to the category on a tab click, writes its hash with replace and focuses its heading', async () => {
    const { userEvent } = renderPage()

    await userEvent.click(screen.getByRole('link', { name: /^Security and access/ }))

    expect(scrolls).toEqual([{ id: 'security-and-access', options: { behavior: 'smooth', block: 'start' } }])
    expect(mockNavigate).toHaveBeenCalledWith({
      hash: 'security-and-access',
      search: true,
      replace: true,
      hashScrollIntoView: false,
      resetScroll: false,
    })
    expect(screen.getByRole('heading', { level: 2, name: 'Security and access' })).toHaveFocus()
    expect(screen.getByRole('link', { name: /^Security and access/ })).toHaveAttribute('aria-current', 'location')
    expect(window.location.hash).toBe('')
  })

  it.each([
    ['values', mockUseClusterAdvancedSettings, VALUES],
    ['definitions', mockUseClusterAdvancedSettingsDefinitions, DEFINITIONS],
    ['context', mockUseClusterAdvancedSettingsContext, CONTEXT],
    ['cluster', mockUseCluster, CLUSTER],
  ])('keeps the page when a background refetch of the %s fails', (_, mockQuery: jest.Mock, data: unknown) => {
    mockQuery.mockReturnValue(query({ data, error: serverError }))

    renderPage()

    expect(screen.getByRole('navigation', { name: 'Setting categories' })).toBeInTheDocument()
    expect(screen.queryByText("Advanced settings couldn't load")).not.toBeInTheDocument()
    expect(screen.queryByText(/new layout couldn't load/)).not.toBeInTheDocument()
  })

  describe('deep link', () => {
    it('scrolls once, instantly, to the category in the hash', async () => {
      mockLocation.hash = 'security-and-access'
      // New values on each render rebuild the categories, as a refetch does.
      mockUseClusterAdvancedSettings.mockImplementation(() => query({ data: { ...VALUES } }))
      const { userEvent } = renderWithProviders(<PageWithRerender />)

      await userEvent.click(screen.getByRole('button', { name: 'Re-render' }))

      expect(scrolls).toEqual([{ id: 'security-and-access', options: { behavior: 'instant', block: 'start' } }])
    })

    it('does nothing for an unknown hash', () => {
      mockLocation.hash = 'unknown-category'
      renderPage()

      expect(scrolls).toEqual([])
    })
  })

  describe('Popular', () => {
    const TOGGLE = { kind: 'TOGGLE', stored_as: 'BOOLEAN', boolean_texts: null, can_be_unset: false } as const

    const POPULAR_DEFINITIONS: ClusterAdvancedSettingsDefinitionsResponse = {
      categories: DEFINITIONS.categories,
      settings: [
        definition('traffic.timeout', { default: 60, popular_rank: 2 }),
        definition('traffic.retries', { position: 2, default: 3, popular_rank: 3 }),
        definition('traffic.buffering', { position: 3, default: false, ...TOGGLE }),
        definition('security.isolation', {
          category: 'security_and_access',
          topic: 'network_isolation',
          default: false,
          popular_rank: 1,
          ...TOGGLE,
        }),
      ],
    }

    const popularSection = () => within(screen.getByRole('region', { name: 'Popular' }))
    const categorySection = (name: string) => within(screen.getByRole('region', { name }))
    const ISOLATION = 'Label of security.isolation'

    beforeEach(() => {
      mockUseClusterAdvancedSettings.mockReturnValue(
        query({ data: { 'traffic.timeout': 30, 'security.isolation': false } })
      )
      mockUseClusterAdvancedSettingsDefinitions.mockReturnValue(query({ data: POPULAR_DEFINITIONS }))
      mockUseClusterAdvancedSettingsContext.mockReturnValue(query({ data: { settings: [] } }))
    })

    it('comes first in the tabs and on the page, with its sentence and the ranked rows in rank order', () => {
      renderPage()

      const tabs = within(screen.getByRole('navigation', { name: 'Setting categories' })).getAllByRole('link')
      expect(tabs.map((tab) => [tab.textContent, tab.getAttribute('href')])).toEqual([
        ['Popular, 3 settings', '#popular'],
        ['Traffic, 3 settings', '#traffic'],
        ['Security and access, 1 setting', '#security-and-access'],
      ])
      expect(tabs[0]).toHaveAttribute('aria-current', 'location')
      expect(screen.getAllByRole('heading', { level: 2 }).map(({ textContent }) => textContent)).toEqual([
        'Popular',
        'Traffic',
        'Security and access',
      ])
      expect(popularSection().getByText('What Qovery customers change most often.')).toBeInTheDocument()
      expect(popularSection().queryByRole('heading', { level: 3 })).not.toBeInTheDocument()
      expect(
        popularSection()
          .getAllByRole('listitem')
          .map((item) => within(item).getByRole('button', { name: /^Copy/ }).textContent)
      ).toEqual(['security.isolation', 'traffic.timeout', 'traffic.retries'])
      expect(scrolls).toEqual([])
    })

    it('shows the topic name on the Popular copy of a row only', () => {
      renderPage()

      const popularRow = popularSection().getByText('Label of traffic.timeout').closest('li') as HTMLElement
      expect(within(popularRow).getByText('Timeouts')).toHaveClass('text-neutral-subtle')
      const categoryRow = categorySection('Traffic').getByText('Label of traffic.timeout').closest('li') as HTMLElement
      expect(within(categoryRow).queryByText('Timeouts')).not.toBeInTheDocument()
      expect(popularSection().getByRole('switch', { name: `${ISOLATION}, in Network isolation` })).toBeInTheDocument()
      expect(categorySection('Security and access').getByRole('switch', { name: ISOLATION })).toBeInTheDocument()
      expect(popularSection().getByRole('button', { name: 'Copy traffic.timeout, in Timeouts' })).toBeInTheDocument()
      expect(categorySection('Traffic').getByRole('button', { name: 'Copy traffic.timeout' })).toBeInTheDocument()
    })

    it('has no section or tab while the Customized filter is on', () => {
      mockLocation.search = { customized: true }

      renderPage()

      expect(screen.queryByRole('region', { name: 'Popular' })).not.toBeInTheDocument()
      const tabs = within(screen.getByRole('navigation', { name: 'Setting categories' })).getAllByRole('link')
      expect(tabs.map(({ textContent }) => textContent)).toEqual(['All, 1 setting', 'Traffic, 1 setting'])
    })

    it('marks a switch turned on in Popular as Unsaved in its category at once', async () => {
      const { userEvent } = renderPage()

      await userEvent.click(popularSection().getByRole('switch', { name: `${ISOLATION}, in Network isolation` }))

      const categorySwitch = categorySection('Security and access').getByRole('switch', { name: ISOLATION })
      const categoryRow = categorySwitch.closest('li') as HTMLElement
      expect(categorySwitch).toBeChecked()
      expect(within(categoryRow).getByText('Unsaved')).toBeInTheDocument()
      expect(popularSection().getByText('Unsaved')).toBeInTheDocument()
    })

    it('marks a switch turned on in its category as Unsaved in Popular at once', async () => {
      const { userEvent } = renderPage()

      await userEvent.click(categorySection('Security and access').getByRole('switch', { name: ISOLATION }))

      expect(popularSection().getByRole('switch', { name: `${ISOLATION}, in Network isolation` })).toBeChecked()
      expect(popularSection().getByText('Unsaved')).toBeInTheDocument()
    })

    it('has no section or tab with two ranked rows, and the first tab is the first category', () => {
      mockUseClusterAdvancedSettingsDefinitions.mockReturnValue(
        query({
          data: {
            ...POPULAR_DEFINITIONS,
            settings: POPULAR_DEFINITIONS.settings?.map((setting) =>
              setting.key === 'traffic.retries' ? { ...setting, popular_rank: null } : setting
            ),
          },
        })
      )

      renderPage()

      expect(screen.queryByRole('region', { name: 'Popular' })).not.toBeInTheDocument()
      const tabs = within(screen.getByRole('navigation', { name: 'Setting categories' })).getAllByRole('link')
      expect(tabs.map(({ textContent }) => textContent)).toEqual([
        'Traffic, 3 settings',
        'Security and access, 1 setting',
      ])
      expect(tabs[0]).toHaveAttribute('aria-current', 'location')
    })

    it('still scrolls to the category in the hash', () => {
      mockLocation.hash = 'security-and-access'

      renderPage()

      expect(scrolls).toEqual([{ id: 'security-and-access', options: { behavior: 'instant', block: 'start' } }])
    })

    it('shows a refused setting in every copy and focuses its first copy on the page, in Popular', async () => {
      const { userEvent } = renderPage()
      await userEvent.click(categorySection('Traffic').getByRole('switch', { name: 'Label of traffic.buffering' }))
      await userEvent.click(popularSection().getByRole('switch', { name: `${ISOLATION}, in Network isolation` }))
      await userEvent.click(screen.getByRole('button', { name: 'Save' }))

      answerSave(
        refusal([
          { key: 'traffic.buffering', message: 'Buffering refused.', source: 'REQUEST' },
          { key: 'security.isolation', message: 'Isolation refused.', source: 'REQUEST' },
        ])
      )

      expect(popularSection().getByText('Isolation refused.')).toBeInTheDocument()
      expect(categorySection('Security and access').getByText('Isolation refused.')).toBeInTheDocument()
      expect(categorySection('Traffic').getByText('Buffering refused.')).toBeInTheDocument()
      expect(popularSection().getByRole('switch', { name: `${ISOLATION}, in Network isolation` })).toHaveFocus()
    })

    describe('on a number field', () => {
      const TIMEOUT_LABEL = 'Label of traffic.timeout'
      const popularField = () => popularSection().getByRole('textbox', { name: `${TIMEOUT_LABEL}, in Timeouts` })
      const categoryField = () => categorySection('Traffic').getByRole('textbox', { name: TIMEOUT_LABEL })

      beforeEach(() => {
        mockUseClusterAdvancedSettingsDefinitions.mockReturnValue(
          query({
            data: {
              ...POPULAR_DEFINITIONS,
              settings: POPULAR_DEFINITIONS.settings?.map((setting) =>
                setting.key === 'traffic.timeout'
                  ? { ...setting, kind: 'DURATION', stored_as: 'NUMBER', unit: 'seconds', can_be_unset: false }
                  : setting
              ),
            },
          })
        )
      })

      async function saveTimeout(userEvent: ReturnType<typeof renderPage>['userEvent'], answer: unknown) {
        await userEvent.clear(categoryField())
        await userEvent.type(categoryField(), '50')
        await userEvent.click(screen.getByRole('button', { name: 'Save' }))
        answerSave(answer)
      }

      it('shows a refused value under the field in every copy, next to its meaning and Was lines', async () => {
        const { userEvent } = renderPage()

        await saveTimeout(
          userEvent,
          refusal([{ key: 'traffic.timeout', message: 'Timeout refused.', source: 'REQUEST' }])
        )

        for (const field of [popularField(), categoryField()]) {
          const row = field.closest('li') as HTMLElement
          expect(within(row).getByText('Timeout refused.')).toHaveClass('text-negative')
          expect(within(row).getByText('Was: 30 seconds')).toBeInTheDocument()
          expect(field).toHaveAttribute('aria-invalid', 'true')
        }
        expect(popularField()).toHaveFocus()
      })

      it('shows the conflict, in seconds, and its choices in every copy', async () => {
        const { userEvent } = renderPage()

        await saveTimeout(
          userEvent,
          conflictOn([{ key: 'traffic.timeout', current_value: 45, changed_at: null, origin: 'TERRAFORM_PROVIDER' }])
        )

        for (const field of [popularField(), categoryField()]) {
          const row = field.closest('li') as HTMLElement
          expect(within(row).getByText('Changed to 45 seconds by Terraform.').closest('p')).toHaveClass('text-warning')
          expect(within(row).getByRole('button', { name: 'Keep mine' })).toBeInTheDocument()
          expect(within(row).getByRole('button', { name: 'Use theirs' })).toBeInTheDocument()
          expect(field).toHaveAttribute('aria-invalid', 'true')
          expect(field).toHaveAccessibleDescription(/Changed to 45 seconds by Terraform\.$/)
        }
      })
    })

    describe('with a conflict', () => {
      const ISOLATION_CHANGED = 'Changed to On by Terraform.'
      const popularSwitch = () => popularSection().getByRole('switch', { name: `${ISOLATION}, in Network isolation` })
      const categorySwitch = () => categorySection('Security and access').getByRole('switch', { name: ISOLATION })
      const popularRow = () => popularSwitch().closest('li') as HTMLElement
      const categoryRow = () => categorySwitch().closest('li') as HTMLElement

      async function saveIsolationIntoConflict(userEvent: ReturnType<typeof renderPage>['userEvent']) {
        await userEvent.click(categorySwitch())
        await userEvent.click(screen.getByRole('button', { name: 'Save' }))
        answerSave(
          conflictOn([
            { key: 'security.isolation', current_value: true, changed_at: null, origin: 'TERRAFORM_PROVIDER' },
          ])
        )
      }

      it('shows the conflict and its choices in every copy, and focuses its first copy on the page, in Popular', async () => {
        const { userEvent } = renderPage()

        await saveIsolationIntoConflict(userEvent)

        for (const row of [popularRow(), categoryRow()]) {
          expect(within(row).getByText(ISOLATION_CHANGED)).toBeInTheDocument()
          expect(within(row).getByRole('button', { name: 'Keep mine' })).toBeInTheDocument()
          expect(within(row).getByRole('button', { name: 'Use theirs' })).toBeInTheDocument()
        }
        expect(popularSwitch()).toHaveAttribute('aria-invalid', 'true')
        expect(categorySwitch()).toHaveAttribute('aria-invalid', 'true')
        expect(popularSwitch()).toHaveFocus()
      })

      it('with Use theirs on the Popular copy, clears it in both and keeps the focus on that copy', async () => {
        const { userEvent } = renderPage()
        await saveIsolationIntoConflict(userEvent)

        await userEvent.click(within(popularRow()).getByRole('button', { name: 'Use theirs' }))

        expect(screen.queryByText(ISOLATION_CHANGED)).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Keep mine' })).not.toBeInTheDocument()
        expect(screen.queryByText('Unsaved')).not.toBeInTheDocument()
        expect(popularSwitch()).not.toHaveAttribute('aria-invalid')
        expect(categorySwitch()).not.toHaveAttribute('aria-invalid')
        expect(popularSwitch()).toHaveFocus()
      })

      it('with Keep mine on the category copy, clears it in both and keeps the focus on that copy', async () => {
        const { userEvent } = renderPage()
        await saveIsolationIntoConflict(userEvent)

        await userEvent.click(within(categoryRow()).getByRole('button', { name: 'Keep mine' }))

        expect(screen.queryByText(ISOLATION_CHANGED)).not.toBeInTheDocument()
        expect(within(popularRow()).getByText('Unsaved')).toBeInTheDocument()
        expect(within(categoryRow()).getByText('Unsaved')).toBeInTheDocument()
        expect(categorySwitch()).toHaveFocus()
      })

      it('turns the Customized filter off to show a conflict its tab hides, then focuses the Popular copy', async () => {
        mockNavigate.mockImplementation(navigateLikeTheRouter)
        const { userEvent } = renderPage()
        await userEvent.click(categorySection('Traffic').getByRole('switch', { name: 'Label of traffic.buffering' }))
        await userEvent.click(categorySwitch())
        await userEvent.click(screen.getByRole('button', { name: /^Customized/ }))
        await userEvent.click(screen.getByRole('link', { name: /^Traffic/ }))
        expect(screen.queryByText(ISOLATION)).not.toBeInTheDocument()
        await userEvent.click(screen.getByRole('button', { name: 'Save' }))

        answerSave(conflictOn([{ key: 'security.isolation', current_value: true, changed_at: null, origin: 'CLI' }]))

        expect(mockLocation.search).toEqual({})
        expect(popularSwitch()).toHaveFocus()
        expect(screen.getAllByText('Changed to On by the Qovery CLI.')).toHaveLength(2)
      })
    })

    it('scrolls to Popular on its tab click', async () => {
      const { userEvent } = renderPage()

      await userEvent.click(screen.getByRole('link', { name: /^Popular/ }))

      expect(scrolls).toEqual([{ id: 'popular', options: { behavior: 'smooth', block: 'start' } }])
      expect(screen.getByRole('heading', { level: 2, name: 'Popular' })).toHaveFocus()
    })
  })

  describe('Customized filter', () => {
    const toggle = (key: string, overrides: Partial<ClusterAdvancedSettingDefinition> = {}) =>
      definition(key, { kind: 'TOGGLE', stored_as: 'BOOLEAN', boolean_texts: null, can_be_unset: false, ...overrides })

    const BUFFERING = 'traffic.buffering'
    const RETRIES = 'traffic.retries'
    const MTLS = 'security.mtls'
    const ISOLATION = 'security.isolation'
    const NGINX_CPU = 'nginx.vcpu.request_in_milli_cpu'
    const label = (key: string) => `Label of ${key}`

    const CUSTOMIZED_DEFINITIONS: ClusterAdvancedSettingsDefinitionsResponse = {
      categories: DEFINITIONS.categories,
      settings: [
        toggle(BUFFERING, { default: false }),
        definition(RETRIES, { position: 2, kind: 'NUMBER', stored_as: 'NUMBER', default: 3, can_be_unset: false }),
        definition(NGINX_CPU, { position: 3, kind: 'NUMBER', stored_as: 'NUMBER', default: 100, can_be_unset: false }),
        toggle(MTLS, { category: 'security_and_access', topic: 'network_isolation', default: false }),
        toggle(ISOLATION, { category: 'security_and_access', topic: 'network_isolation', position: 2, default: false }),
      ],
    }

    const CUSTOMIZED_CONTEXT: AdvancedSettingsContextResponse = {
      settings: [
        { key: MTLS, supported: false, unsupported_reason: 'Needs a newer cluster version.' },
        { key: NGINX_CPU, default: 100, default_uncertain: true },
      ],
    }

    const DEFAULT_VALUES = { [BUFFERING]: false, [RETRIES]: 3, [NGINX_CPU]: 100, [MTLS]: false, [ISOLATION]: false }
    const CUSTOMIZED_VALUES = {
      ...DEFAULT_VALUES,
      [BUFFERING]: true,
      [MTLS]: true,
      'registry.mirroring_mode': 'service',
    }

    const isShown = (key: string) => screen.queryAllByText(label(key)).length > 0
    const customizedRow = (key: string) => screen.getAllByText(label(key))[0].closest('li') as HTMLElement
    const customizedButton = () => screen.getByRole('button', { name: /^Customized/ })
    const tabs = () => within(screen.getByRole('navigation', { name: 'Setting categories' })).getAllByRole('link')
    const tabTexts = () => tabs().map(({ textContent }) => textContent)
    const categoryTitles = () => screen.queryAllByRole('heading', { level: 2 }).map(({ textContent }) => textContent)

    // The catalog's top has scrolled past the stuck header's.
    const stickHeader = () =>
      jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
        return { top: this.classList.contains('sticky') ? 45 : -600 } as DOMRect
      })

    beforeEach(() => {
      mockNavigate.mockImplementation(navigateLikeTheRouter)
      mockUseClusterAdvancedSettings.mockReturnValue(query({ data: CUSTOMIZED_VALUES }))
      mockUseClusterAdvancedSettingsDefinitions.mockReturnValue(query({ data: CUSTOMIZED_DEFINITIONS }))
      mockUseClusterAdvancedSettingsContext.mockReturnValue(query({ data: CUSTOMIZED_CONTEXT }))
    })

    afterEach(() => {
      jest.restoreAllMocks()
    })

    it('counts the saved settings that differ from the default, an unsupported one included', () => {
      renderPage()

      // jsdom spaces every span out as a block; a browser reads the inline spans as this text.
      const button = customizedButton()
      expect(button).toHaveTextContent('Customized, 2 settings', { normalizeWhitespace: false })
      expect(button).toHaveAttribute('aria-pressed', 'false')
      expect(button).toBeEnabled()
      expect(Array.from(button.querySelectorAll('.sr-only'), ({ textContent }) => textContent)).toEqual([
        ', ',
        ' settings',
      ])
      expect(within(button).getByText('2', { exact: false })).toHaveClass('text-neutral-subtle')
    })

    it.each([
      ['0 settings', DEFAULT_VALUES],
      ['1 setting', { ...DEFAULT_VALUES, [BUFFERING]: true }],
    ])('says %s, still enabled', (name, values) => {
      mockUseClusterAdvancedSettings.mockReturnValue(query({ data: values }))

      renderPage()

      expect(customizedButton()).toHaveTextContent(`Customized, ${name}`, { normalizeWhitespace: false })
      expect(customizedButton()).toBeEnabled()
    })

    it("doesn't count an unsaved change", async () => {
      const { userEvent } = renderPage()

      await userEvent.click(screen.getByRole('switch', { name: label(ISOLATION) }))

      expect(customizedButton()).toHaveTextContent('Customized, 2 settings', { normalizeWhitespace: false })
    })

    it('shows only the customized settings in their categories once on, and puts it in the URL', async () => {
      const { userEvent } = renderPage()

      await userEvent.click(customizedButton())

      expect(mockNavigate).toHaveBeenCalledWith(
        expect.objectContaining({ replace: true, hashScrollIntoView: false, resetScroll: false })
      )
      expect(mockLocation.search).toEqual({ customized: true })
      expect(customizedButton()).toHaveAttribute('aria-pressed', 'true')
      expect(customizedButton()).toHaveFocus()
      expect(tabTexts()).toEqual(['All, 2 settings', 'Traffic, 1 setting', 'Security and access, 1 setting'])
      expect(tabs()[0]).toHaveAttribute('aria-current', 'true')
      expect(categoryTitles()).toEqual(['Traffic', 'Security and access'])
      expect(isShown(BUFFERING)).toBe(true)
      expect(isShown(MTLS)).toBe(true)
      expect(isShown(RETRIES)).toBe(false)
      expect(isShown(ISOLATION)).toBe(false)
      expect(isShown(NGINX_CPU)).toBe(false)
      expect(screen.queryByRole('region', { name: 'Other' })).not.toBeInTheDocument()
      expect(pageStatus()).toHaveTextContent('2 customized settings shown')
    })

    describe('with a refusal', () => {
      const saveButton = () => screen.getByRole('button', { name: 'Save' })
      const retriesInput = () => screen.getByRole('textbox', { name: label(RETRIES) })

      it('turns the filter off to show a refused setting it hides, then focuses it', async () => {
        mockLocation.search = { customized: true }
        const { userEvent } = renderPage()
        await userEvent.click(screen.getByRole('switch', { name: label(BUFFERING) }))
        await userEvent.click(saveButton())
        expect(isShown(RETRIES)).toBe(false)

        answerSave(refusal([{ key: RETRIES, message: 'Must be below the timeout.', source: 'REQUEST' }]))

        expect(mockLocation.search).toEqual({})
        expect(customizedButton()).toHaveAttribute('aria-pressed', 'false')
        expect(within(customizedRow(RETRIES)).getByText('Must be below the timeout.')).toBeInTheDocument()
        expect(retriesInput()).toHaveFocus()
      })

      it('leaves the filter on when the refused setting is shown', async () => {
        mockLocation.search = { customized: true }
        const { userEvent } = renderPage()
        await userEvent.click(screen.getByRole('switch', { name: label(BUFFERING) }))
        await userEvent.click(saveButton())

        answerSave(refusal([{ key: BUFFERING, message: 'Buffering refused.', source: 'REQUEST' }]))

        expect(mockLocation.search).toEqual({ customized: true })
        expect(screen.getByRole('switch', { name: label(BUFFERING) })).toHaveFocus()
      })

      it('turns the filter off when Save goes to a refused setting its tab hides', async () => {
        const { userEvent } = renderPage()
        await userEvent.click(screen.getByRole('switch', { name: label(BUFFERING) }))
        await userEvent.click(screen.getByRole('switch', { name: label(ISOLATION) }))
        await userEvent.click(customizedButton())
        await userEvent.click(saveButton())
        answerSave(refusal([{ key: BUFFERING, message: 'Buffering refused.', source: 'REQUEST' }]))
        await userEvent.click(screen.getByRole('link', { name: /^Security and access/ }))
        expect(isShown(BUFFERING)).toBe(false)

        await userEvent.click(saveButton())

        expect(mockMutate).toHaveBeenCalledTimes(1)
        expect(mockLocation.search).toEqual({})
        expect(screen.getByRole('switch', { name: label(BUFFERING) })).toHaveFocus()
      })

      it('sends every change, those its tab hides included', async () => {
        const { userEvent } = renderPage()
        await userEvent.click(screen.getByRole('switch', { name: label(BUFFERING) }))
        await userEvent.click(screen.getByRole('switch', { name: label(ISOLATION) }))
        await userEvent.click(customizedButton())
        await userEvent.click(screen.getByRole('link', { name: /^Security and access/ }))
        expect(isShown(BUFFERING)).toBe(false)

        await userEvent.click(saveButton())

        expect(mockMutate.mock.calls[0][0]).toMatchObject({
          patchRequest: {
            changes: { [BUFFERING]: false, [ISOLATION]: true },
            expected: { [BUFFERING]: true, [ISOLATION]: false },
          },
        })
      })
    })

    describe('with a conflict', () => {
      const saveButton = () => screen.getByRole('button', { name: 'Save' })
      const bufferingConflict = { key: BUFFERING, current_value: false, changed_at: null, origin: 'API' }

      async function editTwoAndFilter(userEvent: ReturnType<typeof renderPage>['userEvent']) {
        await userEvent.click(screen.getByRole('switch', { name: label(BUFFERING) }))
        await userEvent.click(screen.getByRole('switch', { name: label(ISOLATION) }))
        await userEvent.click(customizedButton())
      }

      it('turns the filter off to show a conflict its tab hides, then focuses it', async () => {
        const { userEvent } = renderPage()
        await editTwoAndFilter(userEvent)
        await userEvent.click(screen.getByRole('link', { name: /^Security and access/ }))
        expect(isShown(BUFFERING)).toBe(false)
        await userEvent.click(saveButton())

        answerSave(conflictOn([bufferingConflict]))

        expect(mockLocation.search).toEqual({})
        expect(customizedButton()).toHaveAttribute('aria-pressed', 'false')
        expect(within(customizedRow(BUFFERING)).getByText('Changed to Off by the API.')).toBeInTheDocument()
        expect(screen.getByRole('switch', { name: label(BUFFERING) })).toHaveFocus()
      })

      it('turns the filter off when Save goes to an unanswered conflict its tab hides, and sends nothing', async () => {
        const { userEvent } = renderPage()
        await editTwoAndFilter(userEvent)
        await userEvent.click(saveButton())
        answerSave(conflictOn([bufferingConflict]))
        expect(mockLocation.search).toEqual({ customized: true })
        await userEvent.click(screen.getByRole('link', { name: /^Security and access/ }))
        expect(isShown(BUFFERING)).toBe(false)

        await userEvent.click(saveButton())

        expect(mockMutate).toHaveBeenCalledTimes(1)
        expect(mockLocation.search).toEqual({})
        expect(screen.getByRole('switch', { name: label(BUFFERING) })).toHaveFocus()
      })
    })

    it('opens filtered from ?customized=true', () => {
      mockLocation.search = { customized: true }

      renderPage()

      expect(customizedButton()).toHaveAttribute('aria-pressed', 'true')
      expect(tabTexts()).toEqual(['All, 2 settings', 'Traffic, 1 setting', 'Security and access, 1 setting'])
      expect(isShown(RETRIES)).toBe(false)
    })

    it('shows every setting again once off, removes the parameter and the hash, and keeps the focus', async () => {
      mockLocation.search = { customized: true }
      mockLocation.hash = 'traffic'
      const { userEvent } = renderPage()

      await userEvent.click(customizedButton())

      expect(mockLocation).toEqual({ hash: '', search: {} })
      expect(customizedButton()).toHaveAttribute('aria-pressed', 'false')
      expect(customizedButton()).toHaveFocus()
      expect(tabTexts()).toEqual(['Traffic, 3 settings', 'Security and access, 2 settings', 'Other, 1 setting'])
      expect(tabs()[0]).toHaveAttribute('aria-current', 'location')
      expect(isShown(RETRIES)).toBe(true)
      expect(pageStatus()).toHaveTextContent('All settings shown')
    })

    it('drops a category hash when it turns on, and selects All', async () => {
      mockLocation.hash = 'security-and-access'
      const { userEvent } = renderPage()

      await userEvent.click(customizedButton())

      expect(mockLocation.hash).toBe('')
      expect(tabs()[0]).toHaveAttribute('aria-current', 'true')
      expect(categoryTitles()).toEqual(['Traffic', 'Security and access'])
    })

    it('narrows to a category on its tab click, with the hash in the URL', async () => {
      mockLocation.search = { customized: true }
      const { userEvent } = renderPage()

      await userEvent.click(screen.getByRole('link', { name: /^Security and access/ }))

      expect(mockNavigate).toHaveBeenCalledWith({
        hash: 'security-and-access',
        search: true,
        replace: true,
        hashScrollIntoView: false,
        resetScroll: false,
      })
      expect(mockLocation).toEqual({ hash: 'security-and-access', search: { customized: true } })
      expect(categoryTitles()).toEqual(['Security and access'])
      expect(screen.getByRole('link', { name: /^Security and access/ })).toHaveAttribute('aria-current', 'true')
      expect(screen.getByRole('link', { name: /^All/ })).not.toHaveAttribute('aria-current')
      expect(scrolls).toEqual([])

      await userEvent.click(screen.getByRole('link', { name: /^All/ }))

      expect(categoryTitles()).toEqual(['Traffic', 'Security and access'])
    })

    it('focuses the heading of the category a tab shows, and of the first category for All', async () => {
      mockLocation.search = { customized: true }
      const { userEvent } = renderPage()

      await userEvent.click(screen.getByRole('link', { name: /^Security and access/ }))

      expect(screen.getByRole('heading', { level: 2, name: 'Security and access' })).toHaveFocus()

      await userEvent.click(screen.getByRole('link', { name: /^All/ }))

      expect(screen.getByRole('heading', { level: 2, name: 'Traffic' })).toHaveFocus()
    })

    describe('a heading still to come when another action follows', () => {
      beforeEach(() => {
        mockLocation.search = { customized: true }
        mockLocation.hash = 'security-and-access'
      })

      // The router hasn't rendered "All" yet, so the Traffic heading waits to be focused.
      const clickAllBeforeTheRouterRenders = async (userEvent: ReturnType<typeof renderPage>['userEvent']) => {
        mockNavigate.mockImplementationOnce(() => undefined)
        await userEvent.click(screen.getByRole('link', { name: /^All/ }))
        expect(screen.queryByRole('heading', { level: 2, name: 'Traffic' })).not.toBeInTheDocument()
      }

      it('loses its focus to a later tab click', async () => {
        const { userEvent } = renderPage()
        await clickAllBeforeTheRouterRenders(userEvent)

        await userEvent.click(screen.getByRole('link', { name: /^Security and access/ }))
        act(() => setLocation({ hash: '' }))

        expect(screen.getByRole('heading', { level: 2, name: 'Traffic' })).toBeInTheDocument()
        expect(screen.getByRole('heading', { level: 2, name: 'Security and access' })).toHaveFocus()
      })

      it('loses its focus when the filter turns off', async () => {
        const { userEvent } = renderPage()
        await clickAllBeforeTheRouterRenders(userEvent)

        await userEvent.click(customizedButton())

        expect(screen.getByRole('heading', { level: 2, name: 'Traffic' })).toBeInTheDocument()
        expect(customizedButton()).toHaveFocus()
      })
    })

    it('leaves the focus on All when nothing is customized', async () => {
      mockLocation.search = { customized: true }
      mockUseClusterAdvancedSettings.mockReturnValue(query({ data: DEFAULT_VALUES }))
      const { userEvent } = renderPage()

      await userEvent.click(screen.getByRole('link', { name: /^All/ }))

      expect(screen.getByRole('link', { name: /^All/ })).toHaveFocus()
    })

    it('keeps the other search parameters when it turns on and off', async () => {
      mockLocation.search = { q: 'timeout' }
      const { userEvent } = renderPage()

      await userEvent.click(customizedButton())

      expect(mockLocation.search).toEqual({ q: 'timeout', customized: true })

      await userEvent.click(customizedButton())

      expect(mockLocation.search).toEqual({ q: 'timeout' })
    })

    it('opens on a category from the hash', () => {
      mockLocation.search = { customized: true }
      mockLocation.hash = 'traffic'

      renderPage()

      expect(categoryTitles()).toEqual(['Traffic'])
      expect(screen.getByRole('link', { name: /^Traffic/ })).toHaveAttribute('aria-current', 'true')
      expect(mockNavigate).not.toHaveBeenCalled()
      expect(scrolls).toEqual([])
    })

    it.each([
      ['Popular', 'popular'],
      ['an unknown hash', 'unknown-category'],
      ['a category with no match', 'other'],
    ])('falls back to All and drops the hash for %s', (_, hash) => {
      mockLocation.search = { customized: true }
      mockLocation.hash = hash

      renderPage()

      expect(tabs()[0]).toHaveTextContent('All')
      expect(tabs()[0]).toHaveAttribute('aria-current', 'true')
      expect(categoryTitles()).toEqual(['Traffic', 'Security and access'])
      expect(mockNavigate).toHaveBeenCalledWith({
        search: true,
        replace: true,
        hashScrollIntoView: false,
        resetScroll: false,
      })
      expect(mockLocation).toEqual({ hash: '', search: { customized: true } })
    })

    it('keeps a row reset while on, with Undo, until the filter is off', async () => {
      mockLocation.search = { customized: true }
      const { userEvent } = renderPage()
      const row = customizedRow(BUFFERING)

      await userEvent.click(within(row).getByRole('button', { name: 'Reset' }))

      expect(within(customizedRow(BUFFERING)).getByText('Unsaved')).toBeInTheDocument()
      expect(within(customizedRow(BUFFERING)).getByRole('button', { name: 'Undo' })).toBeInTheDocument()
      expect(screen.getByRole('switch', { name: label(BUFFERING) })).not.toBeChecked()
      expect(customizedButton()).toHaveTextContent('Customized, 2 settings', { normalizeWhitespace: false })
      expect(tabTexts()[0]).toBe('All, 2 settings')
    })

    it('shows a row with an unsaved change once on', async () => {
      const { userEvent } = renderPage()

      await userEvent.click(screen.getByRole('switch', { name: label(ISOLATION) }))
      await userEvent.click(customizedButton())

      expect(within(customizedRow(ISOLATION)).getByText('Unsaved')).toBeInTheDocument()
      expect(tabTexts()).toEqual(['All, 3 settings', 'Traffic, 1 setting', 'Security and access, 2 settings'])
      expect(pageStatus()).toHaveTextContent('3 customized settings shown')
      expect(customizedButton()).toHaveTextContent('Customized, 2 settings', { normalizeWhitespace: false })
    })

    it.each([
      ['no uncertain default differs', DEFAULT_VALUES, 'Every setting has its default value.'],
      [
        'one uncertain default differs',
        { ...DEFAULT_VALUES, [NGINX_CPU]: 200 },
        "No setting differs from this cluster's default. 1 setting differs from the default for new clusters.",
      ],
    ])('shows the empty state when nothing is customized and %s', async (_, values, description) => {
      mockUseClusterAdvancedSettings.mockReturnValue(query({ data: values }))
      const { userEvent } = renderPage()

      await userEvent.click(customizedButton())

      expect(tabTexts()).toEqual(['All, 0 settings'])
      expect(screen.getByText('No customized setting')).toBeInTheDocument()
      expect(screen.getByText(description)).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Turn off the filter' })).not.toBeInTheDocument()
      expect(categoryTitles()).toEqual([])
      expect(pageStatus()).toHaveTextContent('0 customized settings shown')
    })

    it('scrolls back to the top of the catalog when it turns on with the header stuck', async () => {
      stickHeader()
      const { userEvent } = renderPage()

      await userEvent.click(customizedButton())

      expect(scrolls).toEqual([{ id: '', options: { behavior: 'smooth', block: 'start' } }])
    })

    it('scrolls back to the top of the catalog when it turns off with the header stuck', async () => {
      mockLocation.search = { customized: true }
      stickHeader()
      const { userEvent } = renderPage()

      await userEvent.click(customizedButton())

      expect(scrolls).toEqual([{ id: '', options: { behavior: 'smooth', block: 'start' } }])
    })

    it('scrolls back to the top of the catalog on a tab click while narrowed with the header stuck', async () => {
      mockLocation.search = { customized: true }
      stickHeader()
      const { userEvent } = renderPage()

      await userEvent.click(screen.getByRole('link', { name: /^Security and access/ }))

      expect(scrolls).toEqual([{ id: '', options: { behavior: 'smooth', block: 'start' } }])
      expect(categoryTitles()).toEqual(['Security and access'])
    })

    it("doesn't scroll when the catalog's top is in view", async () => {
      const { userEvent } = renderPage()

      await userEvent.click(customizedButton())

      expect(scrolls).toEqual([])
    })
  })

  describe('search', () => {
    const TIMEOUT = 'traffic.timeout'
    const RETRIES = 'traffic.retries'
    const BUFFERING = 'traffic.buffering'
    const ISOLATION = 'security.isolation'
    const RETENTION = 'registry.image_retention_time'
    const NUMBER = { kind: 'NUMBER', stored_as: 'NUMBER', can_be_unset: false } as const
    const TOGGLE = { kind: 'TOGGLE', stored_as: 'BOOLEAN', boolean_texts: null, can_be_unset: false } as const
    const DOCS = 'https://www.qovery.com/docs/configuration/cluster-advanced-settings'

    const SEARCH_DEFINITIONS: ClusterAdvancedSettingsDefinitionsResponse = {
      categories: [
        {
          id: 'traffic',
          title: 'Traffic',
          topics: [
            { id: 'timeouts', title: 'Timeouts', description: 'How long requests wait.', search_words: ['latency'] },
          ],
        },
        {
          id: 'security_and_access',
          title: 'Security and access',
          topics: [{ id: 'network_isolation', title: 'Network isolation', description: 'Who reaches what.' }],
        },
        {
          id: 'registry',
          title: 'Registry',
          topics: [{ id: 'images', title: 'Images', description: 'Stored images.' }],
        },
      ],
      common_needs: [
        { text: 'My requests time out', search: '504' },
        { text: 'Uploads are refused', search: '413' },
      ],
      settings: [
        definition(TIMEOUT, {
          ...NUMBER,
          label: 'Request timeout',
          summary: 'How long the gateway waits for your service.',
          search_words: ['504'],
          default: 60,
          popular_rank: 1,
        }),
        definition(RETRIES, {
          ...NUMBER,
          position: 2,
          label: 'Retries',
          summary: 'How many times a failed request is tried again.',
          details: 'Only idempotent methods are tried again.',
          default: 3,
          popular_rank: 2,
        }),
        definition(BUFFERING, {
          ...TOGGLE,
          position: 3,
          label: 'Request buffering',
          summary: 'Holds the request body before it reaches your service.',
          default: false,
          popular_rank: 3,
        }),
        definition(ISOLATION, {
          ...TOGGLE,
          category: 'security_and_access',
          topic: 'network_isolation',
          label: 'Namespace isolation',
          summary: 'Blocks traffic between namespaces.',
          default: false,
          popular_rank: 4,
        }),
        definition(RETENTION, {
          ...NUMBER,
          category: 'registry',
          topic: 'images',
          label: 'Image retention',
          summary: 'Days an image is kept.',
          default: 30,
          popular_rank: 5,
        }),
      ],
    }

    const SEARCH_VALUES = { [TIMEOUT]: 30, [RETRIES]: 3, [BUFFERING]: false, [ISOLATION]: false, [RETENTION]: 60 }

    const searchField = () => screen.getByRole('combobox', { name: 'Search settings' })
    const nav = () => screen.getByRole('navigation', { name: 'Setting categories' })
    const tab = (name: RegExp) => within(nav()).getByRole('link', { name })
    const tabTexts = () =>
      within(nav())
        .getAllByRole('link')
        .map(({ textContent }) => textContent)
    const categoryTitles = () => screen.queryAllByRole('heading', { level: 2 }).map(({ textContent }) => textContent)
    const row = (key: string) => document.getElementById(`setting-${key}`)
    const shownKeys = () =>
      Array.from(document.querySelectorAll<HTMLElement>('li[id^="setting-"]'), ({ id }) => id.slice('setting-'.length))
    const switchOf = (name: string) => screen.getByRole('switch', { name })
    const summary = (text: string) => screen.getByText(text, { selector: 'p' })
    // The block the page scrolls to: it holds the summary line and has the header's scroll margin.
    const resultsLine = (text: string) => summary(text).parentElement?.parentElement
    const recordScrolledElements = () => {
      const scrolled: Element[] = []
      Element.prototype.scrollIntoView = function (this: Element) {
        scrolled.push(this)
      }
      return scrolled
    }
    const waitForTheTypingPause = () =>
      act(() => new Promise((resolve) => setTimeout(resolve, SettingsCatalog.SEARCH_PAUSE_MS)))
    const navigations = () => mockNavigate.mock.calls.map(([options]) => options)
    const searchWrites = () =>
      navigations()
        .filter((options) => typeof options.search === 'function')
        .map(({ search, replace, hash }) => {
          const next = search({ customized: true })
          if (next.customized !== true) throw new Error('A search write dropped the other search params')
          return { q: next.q, replace, hash }
        })

    beforeEach(() => {
      mockNavigate.mockImplementation(navigateLikeTheRouter)
      mockUseClusterAdvancedSettings.mockReturnValue(query({ data: SEARCH_VALUES }))
      mockUseClusterAdvancedSettingsDefinitions.mockReturnValue(query({ data: SEARCH_DEFINITIONS }))
      mockUseClusterAdvancedSettingsContext.mockReturnValue(query({ data: { settings: [] } }))
    })

    afterEach(() => {
      jest.useRealTimers()
    })

    it('shows the field, its placeholder and the "/" shortcut in the toolbar, left of Customized', () => {
      renderPage()

      const field = searchField()
      expect(field).toHaveAttribute('placeholder', 'Describe what you need, or paste an error or a key')
      expect(field).toHaveValue('')
      const toolbar = field.closest('.flex.items-center') as HTMLElement
      expect(within(toolbar).getByRole('button', { name: /^Customized/ })).toBeInTheDocument()
    })

    it('filters in place as you type, with the count, and hides Popular', async () => {
      const { userEvent } = renderPage()
      expect(screen.getByRole('region', { name: 'Popular' })).toBeInTheDocument()

      await userEvent.type(searchField(), 'retries')

      expect(shownKeys()).toEqual([RETRIES])
      expect(summary('1 setting matches')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Clear' })).toBeInTheDocument()
      expect(screen.queryByRole('region', { name: 'Popular' })).not.toBeInTheDocument()
      expect(categoryTitles()).toEqual(['Traffic'])
      expect(searchField()).toHaveFocus()
    })

    it('says how many settings match, in both forms, outside the sticky header', async () => {
      const { userEvent } = renderPage()

      await userEvent.type(searchField(), 'request')

      const line = summary('3 settings match')
      expect(line.closest('.sticky')).toBeNull()
      const results = resultsLine('3 settings match') as HTMLElement
      expect(results).toHaveClass('gap-4')
      expect(within(results).getByRole('region', { name: 'Traffic' })).toBeInTheDocument()
    })

    it('ranks the rows inside their topic, and keeps categories in page order', async () => {
      const { userEvent } = renderPage()

      await userEvent.type(searchField(), 'request')

      expect(shownKeys()).toEqual([TIMEOUT, BUFFERING, RETRIES])
    })

    it('says "some of your words" for the closest matches', async () => {
      const { userEvent } = renderPage()

      await userEvent.type(searchField(), 'request buffering body upload')

      expect(shownKeys()).toEqual([BUFFERING])
      expect(summary('1 setting matches some of your words')).toBeInTheDocument()
    })

    it('marks the words found in the label, the key and the sentence', async () => {
      const { userEvent } = renderPage()

      await userEvent.type(searchField(), 'request')

      const timeout = row(TIMEOUT) as HTMLElement
      expect(Array.from(timeout.querySelectorAll('mark'), ({ textContent }) => textContent)).toEqual(['Request'])
      const retries = row(RETRIES) as HTMLElement
      expect(Array.from(retries.querySelectorAll('mark'), ({ textContent }) => textContent)).toEqual(['request'])
    })

    it('marks the topic heading of rows found through its topic words alone', async () => {
      const { userEvent } = renderPage()

      await userEvent.type(searchField(), 'latency')

      expect(shownKeys()).toEqual([TIMEOUT, RETRIES, BUFFERING])
      const heading = screen.getByRole('heading', { level: 3, name: 'Timeouts' })
      expect(heading.querySelector('mark')).toHaveTextContent('Timeouts')
    })

    it('gives every category row an id and the scroll margin, and none to its Popular copy', () => {
      renderPage()

      expect(row(TIMEOUT)).toHaveClass(SettingsCatalog.SCROLL_MARGIN_CLASS_NAME)
      expect(within(screen.getByRole('region', { name: 'Traffic' })).getAllByRole('listitem')[0]).toBe(row(TIMEOUT))
      expect(
        within(screen.getByRole('region', { name: 'Popular' }))
          .getAllByRole('listitem')
          .some(({ id }) => id !== '')
      ).toBe(false)
    })

    describe('tabs', () => {
      it('shows All first, then every category with its count, disabled at 0', async () => {
        const { userEvent } = renderPage()

        await userEvent.type(searchField(), 'request')

        expect(tabTexts()).toEqual([
          'All, 3 settings',
          'Traffic, 3 settings',
          'Security and access, 0 settings',
          'Registry, 0 settings',
        ])
        expect(tab(/^All/)).toHaveAttribute('aria-current', 'true')
        expect(tab(/^Security and access/)).toHaveAttribute('aria-disabled', 'true')
        expect(tab(/^Traffic/)).not.toHaveAttribute('aria-disabled')
      })

      it('narrows to a category on its tab click, and does nothing on a disabled one', async () => {
        const { userEvent } = renderPage()
        await userEvent.type(searchField(), 'request')
        mockNavigate.mockClear()

        await userEvent.click(tab(/^Security and access/))
        expect(mockNavigate).not.toHaveBeenCalled()
        expect(categoryTitles()).toEqual(['Traffic'])

        await userEvent.click(tab(/^Traffic/))
        expect(mockLocation.hash).toBe('traffic')
        expect(mockLocation.search).toEqual({ q: 'request' })
        expect(tab(/^Traffic/)).toHaveAttribute('aria-current', 'true')
        expect(screen.getByRole('heading', { level: 2, name: 'Traffic' })).toHaveFocus()
      })

      it('brings the results line into view on a tab pick, clear of the sticky header', async () => {
        const { userEvent } = renderPage()
        await userEvent.type(searchField(), 'request')
        await waitForTheTypingPause()
        const scrolled = recordScrolledElements()

        await userEvent.click(tab(/^Traffic/))

        expect(scrolled).toEqual([resultsLine('3 settings match')])
        expect(resultsLine('3 settings match')).toHaveClass(SettingsCatalog.SCROLL_MARGIN_CLASS_NAME)
      })

      it('keeps the narrowed tab from a link with the search, with the results line in view, not the category', () => {
        mockLocation = { hash: 'security-and-access', search: { q: 'isolation' } }
        const scrolled = recordScrolledElements()

        renderPage()

        expect(categoryTitles()).toEqual(['Security and access'])
        expect(tab(/^Security and access/)).toHaveAttribute('aria-current', 'true')
        expect(scrolled).toEqual([resultsLine('1 setting matches')])
      })

      it("brings the results line back into view after the router's own scroll to the link's hash", async () => {
        mockLocation = { hash: 'security-and-access', search: { q: 'isolation' } }
        mockRouter.state.resolvedLocation = undefined
        const scrolled = recordScrolledElements()
        renderPage()

        // What the router does once it resolves the link, after the page's first render: emit, then scroll to the hash.
        await act(async () => {
          mockRouter.resolvedListeners.forEach((listener) => listener({ toLocation: mockRouter.state.location }))
          document.getElementById('security-and-access')?.scrollIntoView()
        })

        const results = resultsLine('1 setting matches')
        expect(scrolled).toEqual([results, document.getElementById('security-and-access'), results])
        expect(mockRouter.resolvedListeners.size).toBe(0)
      })

      it("leaves the scroll to a link's hash as it is outside a search, whenever the router resolves", () => {
        mockLocation = { hash: 'security-and-access', search: {} }
        mockRouter.state.resolvedLocation = undefined

        renderPage()

        expect(mockRouter.resolvedListeners.size).toBe(0)
        expect(scrolls).toEqual([{ id: 'security-and-access', options: { behavior: 'instant', block: 'start' } }])
      })

      it('scrolls to nothing from a link with a search and no hash', () => {
        mockLocation.search = { q: 'isolation' }

        renderPage()

        expect(scrolls).toEqual([])
      })

      it('never filters outside a search: a tab click scrolls and every category stays', async () => {
        const { userEvent } = renderPage()

        await userEvent.click(tab(/^Security and access/))

        expect(categoryTitles()).toEqual(['Popular', 'Traffic', 'Security and access', 'Registry'])
        expect(tab(/^Security and access/)).toHaveAttribute('aria-current', 'location')
        expect(scrolls).toContainEqual({ id: 'security-and-access', options: { behavior: 'smooth', block: 'start' } })
      })
    })

    describe('URL', () => {
      it('pushes the first character of a search, replaces the next ones, and Clear replaces and drops it', async () => {
        const { userEvent } = renderPage()

        await userEvent.type(searchField(), 'ret')
        await userEvent.click(screen.getByRole('button', { name: 'Clear' }))

        expect(searchWrites()).toEqual([
          { q: 'r', replace: false, hash: undefined },
          { q: 're', replace: true, hash: true },
          { q: 'ret', replace: true, hash: true },
          { q: undefined, replace: true, hash: undefined },
        ])
        expect(mockLocation.search).toEqual({})
        expect(searchField()).toHaveValue('')
        expect(searchField()).toHaveFocus()
        expect(searchField()).toHaveAttribute('aria-expanded', 'false')
      })

      it('opens with the search of a link', () => {
        mockLocation.search = { q: '504' }

        renderPage()

        expect(searchField()).toHaveValue('504')
        expect(shownKeys()).toEqual([TIMEOUT])
        expect(summary('1 setting matches')).toBeInTheDocument()
      })

      it.each([
        ['empty', ''],
        ['spaces', '   '],
        ['separators', ' @#&.- '],
      ])('is no search with a %s q', (_, q) => {
        mockLocation.search = { q }

        renderPage()

        expect(screen.queryByText(/^\d+ settings? match/)).not.toBeInTheDocument()
        expect(screen.getByRole('region', { name: 'Popular' })).toBeInTheDocument()
        expect(tabTexts()[0]).toBe('Popular, 5 settings')
        expect(tab(/^Popular/)).toHaveAttribute('aria-current', 'location')
        expect(shownKeys()).toEqual([TIMEOUT, RETRIES, BUFFERING, ISOLATION, RETENTION])
      })

      it('keeps the hash the browser restores when Back leaves the search', async () => {
        mockLocation.hash = 'security-and-access'
        const { userEvent } = renderPage()
        await userEvent.type(searchField(), 'ret')
        expect(mockLocation.hash).toBe('')
        mockNavigate.mockClear()

        act(() => setLocation({ hash: 'security-and-access', search: {} }))

        expect(mockLocation.hash).toBe('security-and-access')
        expect(mockNavigate).not.toHaveBeenCalled()
        expect(searchField()).toHaveValue('')
      })

      it('follows Back and Forward', async () => {
        renderPage()

        act(() => setLocation({ search: { q: 'isolation' } }))
        expect(searchField()).toHaveValue('isolation')
        expect(shownKeys()).toEqual([ISOLATION])

        act(() => setLocation({ search: {} }))
        expect(searchField()).toHaveValue('')
        expect(shownKeys()).toEqual([TIMEOUT, RETRIES, BUFFERING, ISOLATION, RETENTION])
      })

      it('restores the hash and the scroll position on Clear', async () => {
        mockLocation.hash = 'security-and-access'
        const { userEvent } = renderWithProviders(
          <div style={{ overflowY: 'auto' }} data-testid="scroller">
            <Section>
              <ClusterAdvancedSettingsV2Feature />
            </Section>
          </div>
        )
        const scroller = screen.getByTestId('scroller')
        let scrollTop = 420
        Object.defineProperty(scroller, 'scrollTop', {
          configurable: true,
          get: () => scrollTop,
          set: (value: number) => {
            scrollTop = value
          },
        })

        await userEvent.type(searchField(), 'retries')
        expect(mockLocation.hash).toBe('')
        scrollTop = 0

        await userEvent.click(screen.getByRole('button', { name: 'Clear' }))

        expect(mockLocation.hash).toBe('security-and-access')
        expect(scrollTop).toBe(420)
      })
    })

    describe('suggestions', () => {
      it('lists the first popular settings and the common needs when the empty field takes focus', async () => {
        const { userEvent } = renderPage()

        await userEvent.click(searchField())

        const popular = within(screen.getByRole('group', { name: 'Popular settings' })).getAllByRole('option')
        expect(popular.map(({ textContent }) => textContent)).toEqual([
          `Request timeout${TIMEOUT}`,
          `Retries${RETRIES}`,
          `Request buffering${BUFFERING}`,
          `Namespace isolation${ISOLATION}`,
          `Image retention${RETENTION}`,
        ])
        const needs = within(screen.getByRole('group', { name: 'Common needs' })).getAllByRole('option')
        expect(needs.map(({ textContent }) => textContent)).toEqual(['My requests time out', 'Uploads are refused'])
      })

      it('never offers a setting the cluster does not support, as the image retention on Scaleway', async () => {
        mockUseCluster.mockReturnValue(query({ data: { ...CLUSTER, cloud_provider: 'SCW', kubernetes: 'MANAGED' } }))
        mockUseClusterAdvancedSettingsContext.mockReturnValue(
          query({ data: { settings: [{ key: RETENTION, supported: false, unsupported_reason: 'Not on Scaleway.' }] } })
        )
        const { userEvent } = renderPage()

        await userEvent.click(searchField())

        expect(row(RETENTION)).toBeInTheDocument()
        expect(screen.queryByRole('option', { name: /Image retention/ })).not.toBeInTheDocument()
      })

      it('has no Common needs group without any', async () => {
        mockUseClusterAdvancedSettingsDefinitions.mockReturnValue(
          query({ data: { ...SEARCH_DEFINITIONS, common_needs: undefined } })
        )
        const { userEvent } = renderPage()

        await userEvent.click(searchField())

        expect(screen.queryByRole('group', { name: 'Common needs' })).not.toBeInTheDocument()
      })

      it('scrolls to a picked popular setting in its category, flashes it and focuses its label', async () => {
        const { userEvent } = renderPage()

        await userEvent.click(searchField())
        await userEvent.click(screen.getByRole('option', { name: /Request buffering/ }))

        expect(scrolls).toContainEqual({ id: `setting-${BUFFERING}`, options: { behavior: 'smooth', block: 'start' } })
        expect(document.getElementById(`setting-${BUFFERING}-label`)).toHaveFocus()
        await waitFor(() => expect(row(BUFFERING)).toHaveClass('bg-surface-brand-subtle'))
        const popularCopy = within(screen.getByRole('region', { name: 'Popular' }))
          .getByText('Request buffering')
          .closest('li')
        expect(popularCopy).not.toHaveClass('bg-surface-brand-subtle')
        expect(searchField()).toHaveValue('')
      })

      it('fades the flash after two seconds', async () => {
        jest.useFakeTimers()
        const { userEvent } = renderPage()
        await userEvent.click(searchField())
        await userEvent.click(screen.getByRole('option', { name: /Request buffering/ }))
        act(() => jest.advanceTimersByTime(SCROLL_START_WAIT_MS))
        expect(row(BUFFERING)).toHaveClass('bg-surface-brand-subtle')

        act(() => jest.advanceTimersByTime(SettingsCatalog.FLASH_DURATION_MS))

        expect(row(BUFFERING)).not.toHaveClass('bg-surface-brand-subtle')
      })

      it('starts the flash once the scroll to the row lands, for the full two seconds', async () => {
        jest.useFakeTimers()
        const { userEvent } = renderPage()
        await userEvent.click(searchField())
        await userEvent.click(screen.getByRole('option', { name: /Request buffering/ }))

        act(() => {
          document.dispatchEvent(new Event('scroll'))
          jest.advanceTimersByTime(SCROLL_START_WAIT_MS)
        })
        expect(row(BUFFERING)).not.toHaveClass('bg-surface-brand-subtle')

        act(() => {
          document.dispatchEvent(new Event('scrollend'))
        })
        expect(row(BUFFERING)).toHaveClass('bg-surface-brand-subtle')
        act(() => jest.advanceTimersByTime(SettingsCatalog.FLASH_DURATION_MS - 1))
        expect(row(BUFFERING)).toHaveClass('bg-surface-brand-subtle')
      })

      it('turns the Customized filter off to show a picked setting it hides', async () => {
        mockLocation.search = { customized: true }
        const { userEvent } = renderPage()
        expect(row(BUFFERING)).toBeNull()

        await userEvent.click(searchField())
        await userEvent.click(screen.getByRole('option', { name: /Request buffering/ }))

        expect(mockLocation.search).toEqual({})
        expect(document.getElementById(`setting-${BUFFERING}-label`)).toHaveFocus()
        await waitFor(() => expect(row(BUFFERING)).toHaveClass('bg-surface-brand-subtle'))
      })

      it('fills the field with a common need and keeps the focus there', async () => {
        const { userEvent } = renderPage()

        await userEvent.click(searchField())
        await userEvent.click(screen.getByRole('option', { name: 'My requests time out' }))

        expect(searchField()).toHaveValue('504')
        expect(searchField()).toHaveFocus()
        expect(shownKeys()).toEqual([TIMEOUT])
        expect(mockLocation.search).toEqual({ q: '504' })
      })
    })

    describe('"/" shortcut', () => {
      it('focuses the field from the page', async () => {
        const { userEvent } = renderPage()

        await userEvent.keyboard('/')

        expect(searchField()).toHaveFocus()
        expect(searchField()).toHaveValue('')
      })

      it('types the character in a setting field', async () => {
        const { userEvent } = renderPage()
        const retries = within(row(RETRIES) as HTMLElement).getByRole('textbox')
        await userEvent.clear(retries)

        await userEvent.type(retries, '/')

        expect(retries).toHaveFocus()
        expect(retries).toHaveValue('/')
        expect(searchField()).not.toHaveFocus()
      })
    })

    describe('unsaved changes', () => {
      it('keeps a change on a row the search hides, in the count and in the save', async () => {
        const { userEvent } = renderPage()
        await userEvent.click(switchOf('Request buffering, in Timeouts'))

        await userEvent.type(searchField(), 'isolation')

        expect(row(BUFFERING)).toBeNull()
        expect(screen.getByTestId('sticky-action-form-toaster')).toHaveTextContent('1 unsaved change')
        await userEvent.click(screen.getByRole('button', { name: 'Save' }))
        expect(mockMutate).toHaveBeenCalledWith(
          expect.objectContaining({ patchRequest: expect.objectContaining({ changes: { [BUFFERING]: true } }) }),
          expect.anything()
        )
      })

      it('keeps a row edited during the search until the query changes', async () => {
        const { userEvent } = renderPage()
        await userEvent.type(searchField(), 'buffering')
        await userEvent.click(switchOf('Request buffering'))
        await userEvent.click(screen.getByRole('button', { name: /^Customized/ }))
        expect(shownKeys()).toEqual([BUFFERING])

        await userEvent.click(within(row(BUFFERING) as HTMLElement).getByRole('button', { name: 'Undo' }))

        expect(shownKeys()).toEqual([BUFFERING])

        await userEvent.type(searchField(), ' request')

        expect(shownKeys()).toEqual([])
        expect(screen.getByText('No customized setting matches your search')).toBeInTheDocument()
      })

      it('shows a kept row the Customized filter no longer finds without counting it as a match', async () => {
        const { userEvent } = renderPage()
        await userEvent.type(searchField(), 'buffering')
        await userEvent.click(switchOf('Request buffering'))
        await userEvent.click(screen.getByRole('button', { name: /^Customized/ }))
        expect(summary('1 setting matches')).toBeInTheDocument()

        await userEvent.click(within(row(BUFFERING) as HTMLElement).getByRole('button', { name: 'Undo' }))

        expect(shownKeys()).toEqual([BUFFERING])
        expect(screen.getByText('No customized setting matches your search')).toBeInTheDocument()
        expect(screen.queryByText('1 setting matches')).not.toBeInTheDocument()
        expect(tabTexts()).toEqual([
          'All, 0 settings',
          'Traffic, 0 settings',
          'Security and access, 0 settings',
          'Registry, 0 settings',
        ])
        expect(tab(/^Traffic/)).not.toHaveAttribute('aria-disabled')
        expect(tab(/^Registry/)).toHaveAttribute('aria-disabled', 'true')
      })

      it('moves the focus to the field when the row it was in leaves the results', async () => {
        const { userEvent } = renderPage()
        await userEvent.type(searchField(), 'retries')
        const retries = within(row(RETRIES) as HTMLElement).getByRole('textbox')
        await userEvent.click(retries)

        act(() => setLocation({ search: { q: 'isolation' } }))

        expect(row(RETRIES)).toBeNull()
        expect(searchField()).toHaveFocus()
        expect(searchField()).toHaveAttribute('aria-expanded', 'false')
      })

      it('clears the search to show a refused setting it hides, then focuses its first copy', async () => {
        const { userEvent } = renderPage()
        await userEvent.click(switchOf('Request buffering, in Timeouts'))
        await userEvent.click(switchOf('Namespace isolation, in Network isolation'))
        await userEvent.type(searchField(), 'isolation')
        await userEvent.click(screen.getByRole('button', { name: 'Save' }))

        answerSave(refusal([{ key: BUFFERING, message: 'Needs the gateway.', source: 'REQUEST' }]))

        expect(searchField()).toHaveValue('')
        expect(mockLocation.search).toEqual({})
        expect(switchOf('Request buffering, in Timeouts')).toHaveFocus()
      })
    })

    describe('details', () => {
      it('opens the Details of a row found in them, and closes them on Clear', async () => {
        const { userEvent } = renderPage()

        await userEvent.type(searchField(), 'idempotent')

        const retries = row(RETRIES) as HTMLElement
        expect(within(retries).getByRole('button', { name: 'Hide details' })).toHaveAttribute('aria-expanded', 'true')
        expect(within(retries).getByText('idempotent', { selector: 'mark' })).toBeVisible()

        await userEvent.click(screen.getByRole('button', { name: 'Clear' }))

        expect(within(row(RETRIES) as HTMLElement).getByRole('button', { name: 'Details' })).toHaveAttribute(
          'aria-expanded',
          'false'
        )
      })

      it('closes them once the query changes, and leaves a row found in its label closed', async () => {
        const { userEvent } = renderPage()
        await userEvent.type(searchField(), 'idempotent')

        await userEvent.clear(searchField())
        await userEvent.type(searchField(), 'retries')

        expect(within(row(RETRIES) as HTMLElement).getByRole('button', { name: 'Details' })).toHaveAttribute(
          'aria-expanded',
          'false'
        )
      })

      it('lets a row opened by the search be closed', async () => {
        const { userEvent } = renderPage()
        await userEvent.type(searchField(), 'idempotent')

        await userEvent.click(within(row(RETRIES) as HTMLElement).getByRole('button', { name: 'Hide details' }))

        expect(within(row(RETRIES) as HTMLElement).getByRole('button', { name: 'Details' })).toBeInTheDocument()
      })
    })

    describe('announcement', () => {
      it('announces the count in its own region once typing pauses', async () => {
        jest.useFakeTimers()
        const { userEvent } = renderPage()
        const scrolled: Element[] = []
        Element.prototype.scrollIntoView = function (this: Element) {
          scrolled.push(this)
        }

        await userEvent.type(searchField(), 'request')
        expect(searchStatus()).toBeEmptyDOMElement()
        expect(pageStatus()).toBeEmptyDOMElement()

        act(() => jest.advanceTimersByTime(SettingsCatalog.SEARCH_PAUSE_MS))

        expect(searchStatus()).toHaveTextContent('3 settings match')
        expect(pageStatus()).toBeEmptyDOMElement()
        expect(scrolled).toHaveLength(1)
        expect(scrolled[0]).toContainElement(summary('3 settings match'))
      })

      it('says when nothing matches', async () => {
        jest.useFakeTimers()
        const { userEvent } = renderPage()

        await userEvent.type(searchField(), 'kubernetes')
        act(() => jest.advanceTimersByTime(SettingsCatalog.SEARCH_PAUSE_MS))

        expect(searchStatus()).toHaveTextContent('No setting matches your search')
      })
    })

    describe('no result', () => {
      it('says nothing matches, with a way forward and the documentation', async () => {
        const { userEvent } = renderPage()

        await userEvent.type(searchField(), 'kubernetes')

        expect(screen.getByText('No setting matches your search')).toBeInTheDocument()
        expect(screen.getByText('Try the error you see, or fewer words.')).toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'Open the documentation' })).toHaveAttribute('href', DOCS)
        expect(screen.queryByRole('button', { name: 'Turn off the filter' })).not.toBeInTheDocument()
        expect(screen.queryByText(/^\d+ settings? match/)).not.toBeInTheDocument()
        expect(shownKeys()).toEqual([])
      })

      it('offers to turn the Customized filter off when it is on', async () => {
        mockLocation.search = { customized: true }
        const { userEvent } = renderPage()

        await userEvent.type(searchField(), 'buffering')

        expect(screen.getByText('No customized setting matches your search')).toBeInTheDocument()
        expect(screen.queryByText('No customized setting')).not.toBeInTheDocument()

        await userEvent.click(screen.getByRole('button', { name: 'Turn off the filter' }))

        expect(mockLocation.search).toEqual({ q: 'buffering' })
        expect(shownKeys()).toEqual([BUFFERING])
        expect(searchField()).toHaveFocus()
      })

      it('applies the search and the Customized filter together', async () => {
        mockLocation.search = { customized: true }
        const { userEvent } = renderPage()

        await userEvent.type(searchField(), 'request')

        expect(shownKeys()).toEqual([TIMEOUT])
        expect(tabTexts()).toEqual([
          'All, 1 setting',
          'Traffic, 1 setting',
          'Security and access, 0 settings',
          'Registry, 0 settings',
        ])
      })
    })
  })

  describe('failure matrix', () => {
    it.each([
      ['values', mockUseClusterAdvancedSettings],
      ['definitions', mockUseClusterAdvancedSettingsDefinitions],
      ['context', mockUseClusterAdvancedSettingsContext],
      ['cluster', mockUseCluster],
    ])('shows the skeleton while the %s load', (_, mockQuery) => {
      mockQuery.mockReturnValue(query({ isLoading: true }))

      renderPage()

      expect(screen.getByTestId('settings-catalog-skeleton')).toBeInTheDocument()
      expect(screen.queryByRole('navigation', { name: 'Setting categories' })).not.toBeInTheDocument()
    })

    it("shows today's page without a callout when the values are forbidden", () => {
      mockUseClusterAdvancedSettings.mockReturnValue(query({ error: forbidden }))

      renderPage()

      expect(screen.getByText("Today's advanced settings")).toBeInTheDocument()
      expect(screen.queryByText(/new layout couldn't load/)).not.toBeInTheDocument()
      expect(screen.queryByRole('navigation', { name: 'Setting categories' })).not.toBeInTheDocument()
    })

    it("shows today's page without a callout when the values are forbidden and the rest fails too", () => {
      mockUseClusterAdvancedSettings.mockReturnValue(query({ error: forbidden }))
      mockUseClusterAdvancedSettingsDefinitions.mockReturnValue(query({ error: serverError }))
      mockUseClusterAdvancedSettingsContext.mockReturnValue(query({ error: forbidden }))

      renderPage()

      expect(screen.getByText("Today's advanced settings")).toBeInTheDocument()
      expect(screen.queryByText(/new layout couldn't load/)).not.toBeInTheDocument()
    })

    it('shows an error state that refetches what failed when the values fail for another reason', async () => {
      const values = query({ error: serverError })
      const context = query({ error: serverError })
      const definitions = query({ data: DEFINITIONS })
      mockUseClusterAdvancedSettings.mockReturnValue(values)
      mockUseClusterAdvancedSettingsContext.mockReturnValue(context)
      mockUseClusterAdvancedSettingsDefinitions.mockReturnValue(definitions)
      const { userEvent } = renderPage()

      expect(screen.getByText("Advanced settings couldn't load")).toBeInTheDocument()
      expect(screen.getByText('Your settings are safe. Try again in a moment.')).toBeInTheDocument()
      expect(screen.queryByRole('navigation', { name: 'Setting categories' })).not.toBeInTheDocument()
      expect(screen.queryByText("Today's advanced settings")).not.toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'Try again' }))

      expect(values.refetch).toHaveBeenCalledTimes(1)
      expect(context.refetch).toHaveBeenCalledTimes(1)
      expect(definitions.refetch).not.toHaveBeenCalled()
    })

    it('keeps the error state, its button loading, while the values are fetched again', async () => {
      const values = query({ error: serverError })
      values.refetch.mockImplementation(() => mockUseClusterAdvancedSettings.mockReturnValue(retrying()))
      mockUseClusterAdvancedSettings.mockReturnValue(values)
      const { userEvent } = renderWithProviders(<PageWithRerender />)
      expect(isLoadingButton(screen.getByRole('button', { name: 'Try again' }))).toBe(false)

      await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
      await userEvent.click(screen.getByRole('button', { name: 'Re-render' }))

      expect(screen.getByText("Advanced settings couldn't load")).toBeInTheDocument()
      expect(screen.queryByTestId('settings-catalog-skeleton')).not.toBeInTheDocument()
      expect(isLoadingButton(screen.getByRole('button', { name: 'Try again' }))).toBe(true)
    })

    it.each([
      ['definitions', mockUseClusterAdvancedSettingsDefinitions, serverError],
      ['definitions', mockUseClusterAdvancedSettingsDefinitions, forbidden],
      ['context', mockUseClusterAdvancedSettingsContext, serverError],
      ['context', mockUseClusterAdvancedSettingsContext, forbidden],
      ['cluster', mockUseCluster, serverError],
      ['cluster', mockUseCluster, forbidden],
    ])(
      "shows the error state, never today's page, when the %s fail (%o)",
      async (_, mockQuery: jest.Mock, error: unknown) => {
        const failed = query({ error })
        mockQuery.mockReturnValue(failed)
        const values = query({ data: VALUES })
        mockUseClusterAdvancedSettings.mockReturnValue(values)
        const { userEvent } = renderPage()

        expect(screen.getByText("Advanced settings couldn't load")).toBeInTheDocument()
        expect(screen.queryByText("Today's advanced settings")).not.toBeInTheDocument()
        expect(screen.queryByRole('navigation', { name: 'Setting categories' })).not.toBeInTheDocument()

        await userEvent.click(screen.getByRole('button', { name: 'Try again' }))

        expect(failed.refetch).toHaveBeenCalledTimes(1)
        expect(values.refetch).not.toHaveBeenCalled()
      }
    )

    it.each([
      ['definitions', mockUseClusterAdvancedSettingsDefinitions],
      ['context', mockUseClusterAdvancedSettingsContext],
      ['cluster', mockUseCluster],
    ])('keeps the error state, its button loading, while the %s are fetched again', async (_, mockQuery: jest.Mock) => {
      const failed = query({ error: serverError })
      failed.refetch.mockImplementation(() => mockQuery.mockReturnValue(retrying()))
      mockQuery.mockReturnValue(failed)
      const { userEvent } = renderWithProviders(<PageWithRerender />)

      await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
      await userEvent.click(screen.getByRole('button', { name: 'Re-render' }))

      expect(screen.getByText("Advanced settings couldn't load")).toBeInTheDocument()
      expect(screen.queryByText("Today's advanced settings")).not.toBeInTheDocument()
      expect(screen.queryByTestId('settings-catalog-skeleton')).not.toBeInTheDocument()
      expect(isLoadingButton(screen.getByRole('button', { name: 'Try again' }))).toBe(true)
    })

    it("doesn't show the Try again button loading while the definitions refetch in the background", () => {
      mockUseClusterAdvancedSettingsDefinitions.mockReturnValue(query({ data: DEFINITIONS, isFetching: true }))
      mockUseCluster.mockReturnValue(query({ error: serverError }))

      renderPage()

      expect(isLoadingButton(screen.getByRole('button', { name: 'Try again' }))).toBe(false)
    })

    it("shows the error state, never today's page, when the cluster isn't in the list", async () => {
      const cluster = query({ data: undefined })
      mockUseCluster.mockReturnValue(cluster)
      const { userEvent } = renderPage()

      expect(screen.getByText("Advanced settings couldn't load")).toBeInTheDocument()
      expect(screen.queryByText("Today's advanced settings")).not.toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'Try again' }))

      expect(cluster.refetch).toHaveBeenCalledTimes(1)
    })

    it('has the status region, empty, while the layout failed and after a retry', async () => {
      const cluster = query({ data: undefined })
      cluster.refetch.mockImplementation(() => mockUseCluster.mockReturnValue(query({ data: CLUSTER })))
      mockUseCluster.mockReturnValue(cluster)
      const { userEvent } = renderWithProviders(<PageWithRerender />)
      const region = pageStatus()
      expect(region).toBeEmptyDOMElement()

      await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
      await userEvent.click(screen.getByRole('button', { name: 'Re-render' }))

      expect(screen.getByRole('navigation', { name: 'Setting categories' })).toBeInTheDocument()
      expect(pageStatus()).toBe(region)
      expect(region).toBeEmptyDOMElement()
    })

    it('shows an empty state without tabs when there is nothing to show', () => {
      mockUseClusterAdvancedSettings.mockReturnValue(query({ data: {} }))
      mockUseClusterAdvancedSettingsDefinitions.mockReturnValue(query({ data: { categories: [], settings: [] } }))

      renderPage()

      expect(screen.getByText('No advanced settings for this cluster')).toBeInTheDocument()
      expect(screen.queryByRole('navigation', { name: 'Setting categories' })).not.toBeInTheDocument()
    })
  })

  describe('cluster update line', () => {
    const WAITING = 'Saved changes are waiting for the next cluster update.'
    const UPDATING = 'A cluster update is running. Changes saved after it started wait for the next one.'
    const NEVER_DEPLOYED = 'Applied when the cluster is installed.'
    const STOPPED = 'Applied when the cluster is started.'
    const FAILED = 'The last cluster update failed, so saved changes may not be applied.'
    const DEPLOY_FORBIDDEN = 'Someone with the right to deploy must update the cluster.'
    const updateButton = () => screen.queryByRole('button', { name: 'Update cluster' })
    const withStatus = (status: Partial<ClusterStatus>) =>
      mockUseClusterStatus.mockReturnValue(query({ data: { ...DEPLOYED_STATUS, ...status } }))

    beforeEach(() => {
      mockUseCluster.mockReturnValue(query({ data: UPDATABLE_CLUSTER }))
    })

    async function openAndConfirm(userEvent: ReturnType<typeof renderPage>['userEvent']) {
      await userEvent.click(updateButton() as HTMLElement)
      await userEvent.type(await screen.findByPlaceholderText('Enter the current name'), 'production')
      await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    }

    it('shows after a reload on an OUT_OF_DATE cluster, first in the column, with Update cluster', () => {
      renderPage()

      const line = screen.getByText(WAITING)
      expect(screen.getByText('Some settings also reach your services at their next deploy.')).toBeInTheDocument()
      expect(updateButton()).toBeInTheDocument()
      expect(
        line.compareDocumentPosition(screen.getByRole('navigation', { name: 'Setting categories' })) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy()
    })

    it.each<[string, Partial<Cluster>, Partial<ClusterStatus>, string | undefined, boolean]>([
      ['OUT_OF_DATE and final', {}, {}, WAITING, true],
      ['an update running', {}, { status: 'DEPLOYING' }, UPDATING, false],
      ['an update building', {}, { status: 'BUILDING' }, UPDATING, false],
      ['a dry run running', {}, { status: 'DRY_RUN' }, WAITING, false],
      ['last update failed at its build', {}, { status: 'BUILD_ERROR' }, FAILED, true],
      [
        'never deployed',
        { deployment_status: 'NEVER_DEPLOYED' },
        { status: 'READY', is_deployed: false },
        NEVER_DEPLOYED,
        false,
      ],
      ['stopped', {}, { status: 'STOPPED' }, STOPPED, false],
      ['last update failed', {}, { status: 'DEPLOYMENT_ERROR' }, FAILED, true],
      ['UP_TO_DATE', { deployment_status: 'UP_TO_DATE' }, {}, undefined, false],
    ])('%s', (_, cluster, status, text, hasButton) => {
      mockUseCluster.mockReturnValue(query({ data: { ...UPDATABLE_CLUSTER, ...cluster } }))
      withStatus(status)

      renderPage()

      const shown = [WAITING, UPDATING, NEVER_DEPLOYED, STOPPED, FAILED].filter((line) => screen.queryByText(line))
      expect(shown).toEqual(text === undefined ? [] : [text])
      expect(updateButton() !== null).toBe(hasButton)
    })

    it('has no Update cluster where the header offers no Update, on a self-managed cluster', () => {
      mockUseCluster.mockReturnValue(query({ data: { ...UPDATABLE_CLUSTER, kubernetes: 'SELF_MANAGED' } }))

      renderPage()

      expect(screen.getByText(WAITING)).toBeInTheDocument()
      expect(updateButton()).not.toBeInTheDocument()
    })

    it('Update cluster reads the cluster again and opens the header confirmation', async () => {
      const refetch = jest.fn().mockResolvedValue({ data: UPDATABLE_CLUSTER })
      mockUseCluster.mockReturnValue({ ...query({ data: UPDATABLE_CLUSTER }), refetch })
      const { userEvent } = renderPage()

      await userEvent.click(updateButton() as HTMLElement)

      expect(refetch).toHaveBeenCalled()
      expect(await screen.findByText('Confirm update')).toBeInTheDocument()
      expect(screen.getByText('Dry-run')).toBeInTheDocument()
      expect(mockDeployCluster).not.toHaveBeenCalled()
      expect(mockOpenInstructions).not.toHaveBeenCalled()
    })

    it('opens the instructions instead when the cluster read at click time requires wide credentials', async () => {
      const refetch = jest.fn().mockResolvedValue({
        data: { ...UPDATABLE_CLUSTER, wide_permissions: { require_wide_access_to_deploy: true } },
      })
      mockUseCluster.mockReturnValue({ ...query({ data: UPDATABLE_CLUSTER }), refetch })
      const { userEvent } = renderPage()

      await userEvent.click(updateButton() as HTMLElement)

      await waitFor(() => expect(mockOpenInstructions).toHaveBeenCalledTimes(1))
      expect(screen.queryByText('Confirm update')).not.toBeInTheDocument()
    })

    it('opens nothing when the cluster read at click time is gone', async () => {
      const refetch = jest.fn().mockResolvedValue({ data: undefined, isError: false })
      mockUseCluster.mockReturnValue({ ...query({ data: UPDATABLE_CLUSTER }), refetch })
      const { userEvent } = renderPage()

      await userEvent.click(updateButton() as HTMLElement)

      await waitFor(() => expect(refetch).toHaveBeenCalled())
      await act(() => Promise.resolve())
      expect(screen.queryByText('Confirm update')).not.toBeInTheDocument()
      expect(mockOpenInstructions).not.toHaveBeenCalled()
    })

    it('opens the confirmation for the cluster shown when the read at click time fails', async () => {
      const refetch = jest.fn().mockResolvedValue({ data: undefined, isError: true })
      mockUseCluster.mockReturnValue({ ...query({ data: UPDATABLE_CLUSTER }), refetch })
      const { userEvent } = renderPage()

      await userEvent.click(updateButton() as HTMLElement)

      expect(await screen.findByText('Confirm update')).toBeInTheDocument()
    })

    describe('deploy answers', () => {
      beforeEach(() => {
        jest.spyOn(console, 'error').mockImplementation(() => undefined)
      })

      afterEach(() => {
        jest.restoreAllMocks()
      })

      it('closes the confirmation and says who must update the cluster after a 403, with focus on it', async () => {
        mockDeployCluster.mockRejectedValue({ response: { status: 403, data: { detail: 'Forbidden' } } })
        const { userEvent } = renderPage()

        await openAndConfirm(userEvent)

        const alert = await screen.findByRole('alert')
        expect(alert).toHaveTextContent(DEPLOY_FORBIDDEN)
        expect(alert).toHaveFocus()
        expect(screen.queryByText('Confirm update')).not.toBeInTheDocument()
        expect(mockDeployCluster).toHaveBeenCalledTimes(1)
        expect(mockDeployCluster).toHaveBeenCalledWith(
          expect.objectContaining({ organizationId: 'organization-id', clusterId: 'cluster-id' })
        )
      })

      it('shows the message of a 400 as text, with the confirmation closed', async () => {
        mockDeployCluster.mockRejectedValue({ response: { status: 400, data: { detail: 'Cluster <b>locked</b>' } } })
        const { userEvent } = renderPage()

        await openAndConfirm(userEvent)

        const alert = await screen.findByRole('alert')
        expect(alert).toHaveTextContent('Cluster <b>locked</b>')
        expect(alert.querySelector('b')).toBeNull()
        expect(alert).toHaveFocus()
        expect(screen.queryByText('Confirm update')).not.toBeInTheDocument()
      })

      it('keeps the confirmation open, as the header does, after a failure with no message of its own', async () => {
        mockDeployCluster.mockRejectedValue({ response: { status: 500 } })
        const { userEvent } = renderPage()

        await openAndConfirm(userEvent)

        await waitFor(() => expect(mockDeployCluster).toHaveBeenCalledTimes(1))
        expect(screen.getByText('Confirm update')).toBeInTheDocument()
        expect(screen.queryByRole('alert', { hidden: true })).not.toBeInTheDocument()
      })

      it('still answers a second Confirm from the confirmation left open by a failure with no message', async () => {
        mockDeployCluster.mockRejectedValueOnce({ response: { status: 500 } })
        mockDeployCluster.mockRejectedValueOnce({ response: { status: 403 } })
        const { userEvent } = renderPage()
        await openAndConfirm(userEvent)
        await waitFor(() => expect(mockDeployCluster).toHaveBeenCalledTimes(1))

        await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

        expect(await screen.findByRole('alert')).toHaveTextContent(DEPLOY_FORBIDDEN)
        expect(screen.queryByText('Confirm update')).not.toBeInTheDocument()
      })

      it('drops the deploy answer once the page shows another cluster', async () => {
        mockDeployCluster.mockRejectedValue({ response: { status: 403 } })
        const { userEvent } = renderWithProviders(<PageWithRerender />)
        await openAndConfirm(userEvent)
        await screen.findByText(DEPLOY_FORBIDDEN)

        mockClusterId = 'other-cluster-id'
        await userEvent.click(screen.getByRole('button', { name: 'Re-render' }))
        expect(screen.queryByText(DEPLOY_FORBIDDEN)).not.toBeInTheDocument()
        mockClusterId = 'cluster-id'
        await userEvent.click(screen.getByRole('button', { name: 'Re-render' }))

        expect(screen.queryByText(DEPLOY_FORBIDDEN)).not.toBeInTheDocument()
      })

      it('fetches the cluster list again after the deploy succeeds, with focus on the line, not <body>', async () => {
        const invalidate = jest.spyOn(QueryClient.prototype, 'invalidateQueries')
        mockDeployCluster.mockResolvedValue({})
        const { userEvent } = renderPage()

        await openAndConfirm(userEvent)

        await waitFor(() =>
          expect(invalidate).toHaveBeenCalledWith({
            queryKey: queries.clusters.list({ organizationId: 'organization-id' }).queryKey,
          })
        )
        await waitFor(() => expect(screen.queryByText('Confirm update')).not.toBeInTheDocument())
        expect(screen.getByText(WAITING).closest('[data-cluster-update-line]')).toHaveFocus()
        expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      })

      it('puts focus on the first heading after the deploy succeeds once the line is gone, not <body>', async () => {
        mockDeployCluster.mockImplementation(async () => {
          mockUseCluster.mockReturnValue(query({ data: { ...UPDATABLE_CLUSTER, deployment_status: 'UP_TO_DATE' } }))
          return {}
        })
        const { userEvent } = renderPage()

        await openAndConfirm(userEvent)

        await waitFor(() => expect(screen.queryByText('Confirm update')).not.toBeInTheDocument())
        expect(screen.queryByText(WAITING)).not.toBeInTheDocument()
        await waitFor(() => expect(document.getElementById('traffic-heading')).toHaveFocus())
      })

      describe('a deploy from the header', () => {
        function HeaderDeploy() {
          const { mutate } = useDeployCluster()
          return (
            <button onClick={() => mutate({ organizationId: 'organization-id', clusterId: 'cluster-id' })}>
              Header deploy
            </button>
          )
        }

        type UserEvent = ReturnType<typeof renderPage>['userEvent']

        it.each([
          ['Cancel', (userEvent: UserEvent) => userEvent.click(screen.getByRole('button', { name: 'Cancel' }))],
          ['Escape', (userEvent: UserEvent) => userEvent.keyboard('{Escape}')],
        ])('is not the page one after the page confirmation closed with %s', async (_, close) => {
          mockDeployCluster.mockRejectedValue({ response: { status: 403 } })
          const { userEvent } = renderWithProviders(
            <>
              <Section>
                <ClusterAdvancedSettingsV2Feature />
              </Section>
              <HeaderDeploy />
            </>
          )
          await userEvent.click(updateButton() as HTMLElement)
          await screen.findByText('Confirm update')
          await close(userEvent)
          await waitFor(() => expect(screen.queryByText('Confirm update')).not.toBeInTheDocument())

          await userEvent.click(screen.getByRole('button', { name: 'Header deploy' }))

          await waitFor(() => expect(mockDeployCluster).toHaveBeenCalledTimes(1))
          await act(() => Promise.resolve())
          expect(screen.queryByText(DEPLOY_FORBIDDEN)).not.toBeInTheDocument()
          expect(screen.queryByRole('alert')).not.toBeInTheDocument()
        })
      })

      describe('once the confirmation is dismissed during its deploy and another modal opened', () => {
        function OtherModal() {
          const { openModal } = useModal()
          return <button onClick={() => openModal({ content: <p>Other modal</p> })}>Open other modal</button>
        }

        async function dismissDuringDeployAndOpenOther() {
          let settle: { resolve: (value: unknown) => void; reject: (reason: unknown) => void } | undefined
          mockDeployCluster.mockImplementation(() => new Promise((resolve, reject) => (settle = { resolve, reject })))
          const { userEvent } = renderWithProviders(
            <>
              <Section>
                <ClusterAdvancedSettingsV2Feature />
              </Section>
              <OtherModal />
            </>
          )
          await openAndConfirm(userEvent)
          await waitFor(() => expect(mockDeployCluster).toHaveBeenCalledTimes(1))
          await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
          await waitFor(() => expect(screen.queryByText('Confirm update')).not.toBeInTheDocument())
          await userEvent.click(screen.getByRole('button', { name: 'Open other modal' }))
          await screen.findByText('Other modal')
          return settle as NonNullable<typeof settle>
        }

        it('leaves it open after a success, and fetches the cluster list again', async () => {
          const invalidate = jest.spyOn(QueryClient.prototype, 'invalidateQueries')
          const settle = await dismissDuringDeployAndOpenOther()
          const focused = document.activeElement as HTMLElement
          expect(focused.closest('[role="dialog"]')).toHaveTextContent('Other modal')

          await act(async () => settle.resolve({}))

          await waitFor(() =>
            expect(invalidate).toHaveBeenCalledWith({
              queryKey: queries.clusters.list({ organizationId: 'organization-id' }).queryKey,
            })
          )
          await act(() => new Promise((resolve) => setTimeout(resolve)))
          expect(screen.getByText('Other modal')).toBeInTheDocument()
          expect(focused).toHaveFocus()
        })

        it('leaves it open after a 403, and the page still says who must update the cluster', async () => {
          const settle = await dismissDuringDeployAndOpenOther()

          await act(async () => settle.reject({ response: { status: 403 } }))

          expect(await screen.findByText(DEPLOY_FORBIDDEN)).toBeInTheDocument()
          await act(() => new Promise((resolve) => setTimeout(resolve)))
          expect(screen.getByText('Other modal')).toBeInTheDocument()
        })
      })
    })

    describe('refresh', () => {
      type StatusOptions = { refetchInterval: (status?: Partial<ClusterStatus>) => number | false }
      const statusOptions = () => mockUseClusterStatus.mock.calls.at(-1)?.[0] as StatusOptions

      afterEach(() => {
        jest.restoreAllMocks()
      })

      it('polls the live status every 4 s only while it is not final', () => {
        renderPage()

        const { refetchInterval } = statusOptions()
        expect(refetchInterval({ status: 'DEPLOYING' })).toBe(4000)
        expect(refetchInterval({ status: 'DEPLOYMENT_QUEUED' })).toBe(4000)
        expect(refetchInterval({ status: 'DRY_RUN' })).toBe(4000)
        expect(refetchInterval({ status: 'DEPLOYED' })).toBe(false)
        expect(refetchInterval({ status: 'DEPLOYMENT_ERROR' })).toBe(false)
        expect(refetchInterval(undefined)).toBe(false)
      })

      it('never polls the cluster list, on a real query client', async () => {
        const listKey = queries.clusters.list({ organizationId: 'organization-id' }).queryKey
        jest
          .spyOn(ClustersApi.prototype, 'listOrganizationCluster')
          .mockResolvedValue({ data: { results: [UPDATABLE_CLUSTER] } } as Awaited<
            ReturnType<ClustersApi['listOrganizationCluster']>
          >)
        const setOptions = jest.spyOn(QueryObserver.prototype, 'setOptions')
        const { useCluster } = jest.requireActual('../../hooks/use-cluster/use-cluster')
        mockUseCluster.mockImplementation((props: unknown) => useCluster(props))
        // The poll that matters is the live status one: it stays on, as an update is running.
        withStatus({ status: 'DEPLOYING' })

        renderPage()

        await screen.findByText(UPDATING)
        const listOptions = setOptions.mock.calls
          .map(([options]) => options)
          .filter((options) => JSON.stringify(options?.queryKey) === JSON.stringify(listKey))
        expect(listOptions.length).toBeGreaterThan(0)
        for (const options of listOptions) expect(options?.refetchInterval).toBeFalsy()
      })

      it('fetches the cluster list again once the status turns final, and not before', async () => {
        const invalidate = jest.spyOn(QueryClient.prototype, 'invalidateQueries')
        const listKey = { queryKey: queries.clusters.list({ organizationId: 'organization-id' }).queryKey }
        withStatus({ status: 'DEPLOYING' })
        const { userEvent } = renderWithProviders(<PageWithRerender />)
        await userEvent.click(screen.getByRole('button', { name: 'Re-render' }))
        expect(invalidate).not.toHaveBeenCalledWith(listKey)

        withStatus({ status: 'DEPLOYED' })
        await userEvent.click(screen.getByRole('button', { name: 'Re-render' }))

        expect(invalidate).toHaveBeenCalledWith(listKey)
        invalidate.mockRestore()
      })
    })
  })

  describe('editing', () => {
    const toggle = (key: string, overrides: Partial<ClusterAdvancedSettingDefinition> = {}) =>
      definition(key, { kind: 'TOGGLE', stored_as: 'BOOLEAN', boolean_texts: null, can_be_unset: false, ...overrides })

    const POLICY_EVENT_LOGS = 'aws.eks.vpc_cni.enable_policy_event_logs'
    const DEFAULT_BACKEND = 'nginx.default_backend.enabled'
    const API_GATEWAY = 'k8s.use_api_gateway'
    const KARPENTER = 'karpenter.enabled'
    const PROXY_BUFFERING = 'network.ingress.proxy_buffering'
    const TIMEOUT = 'envoy.timeout'

    const EDITING_DEFINITIONS: ClusterAdvancedSettingsDefinitionsResponse = {
      categories: DEFINITIONS.categories,
      settings: [
        toggle(POLICY_EVENT_LOGS, { stored_as: 'BOOLEAN_TEXT', boolean_texts: { on: 'true', off: 'false' } }),
        toggle(DEFAULT_BACKEND, { position: 2, can_be_unset: true }),
        toggle(API_GATEWAY, { position: 3, default: false }),
        toggle(KARPENTER, { position: 4, default: false }),
        toggle(PROXY_BUFFERING, {
          position: 5,
          stored_as: 'BOOLEAN_TEXT',
          boolean_texts: { on: 'on', off: 'off' },
          default: 'off',
        }),
        definition(TIMEOUT, { position: 6, kind: 'NUMBER', stored_as: 'NUMBER', default: 60, can_be_unset: false }),
      ],
    }

    const EDITING_CONTEXT: AdvancedSettingsContextResponse = {
      settings: [
        { key: POLICY_EVENT_LOGS, default: 'false' },
        { key: API_GATEWAY, default: true, default_uncertain: true },
        { key: KARPENTER, editable: false, locked_reason: 'Set when the cluster was created.' },
      ],
    }

    const EDITING_VALUES = {
      [POLICY_EVENT_LOGS]: 'false',
      [DEFAULT_BACKEND]: true,
      [API_GATEWAY]: false,
      [KARPENTER]: true,
      [PROXY_BUFFERING]: 'auto',
      [TIMEOUT]: 60,
    }

    const label = (key: string) => `Label of ${key}`
    const editingRow = (key: string) => screen.getAllByText(label(key))[0].closest('li') as HTMLElement
    const switchOf = (key: string) => screen.getByRole('switch', { name: label(key) })

    beforeEach(() => {
      mockUseClusterAdvancedSettings.mockReturnValue(query({ data: EDITING_VALUES }))
      mockUseClusterAdvancedSettingsDefinitions.mockReturnValue(query({ data: EDITING_DEFINITIONS }))
      mockUseClusterAdvancedSettingsContext.mockReturnValue(query({ data: EDITING_CONTEXT }))
    })

    it('has the page status region first and the search one apart, both outside the rows', () => {
      renderPage()

      const regions = screen.getAllByRole('status').filter((status) => !status.closest('li'))
      expect(regions).toEqual([pageStatus(), searchStatus()])
      expect(pageStatus()).not.toBe(searchStatus())
      expect(pageStatus()).toBeEmptyDOMElement()
      expect(searchStatus()).toBeEmptyDOMElement()
    })

    describe('in the editor', () => {
      const HTTP_ERRORS = 'nginx.controller.custom_http_errors'
      const LOG_FORMAT = 'envoy.log_format'
      const EXTRA_CONFIG = 'dns.coredns.extra_config'
      const SAVED_LOG_FORMAT = '{"path":"%REQ(:PATH)%","code":"%RESPONSE_CODE%"}'
      const REFORMATTED_LOG_FORMAT = '{\n  "code": "%RESPONSE_CODE%",\n  "path": "%REQ(:PATH)%"\n}'
      const COREFILE = 'example.com:53 {\n  forward . 10.0.0.10\n}'

      const bar = () => screen.queryByTestId('sticky-action-form-toaster')
      const editorOf = (key: string) => screen.getByRole('dialog', { name: label(key) })
      const editorTextOf = (key: string) => within(editorOf(key)).getByRole('textbox', { name: label(key) })
      const confirmOf = (key: string) => within(editorOf(key)).getByRole('button', { name: 'Confirm' })
      const openEditor = (userEvent: ReturnType<typeof renderPage>['userEvent'], key: string) =>
        userEvent.click(screen.getByRole('button', { name: new RegExp(`^Open editor for ${label(key)}`) }))

      beforeEach(() => {
        mockUseClusterAdvancedSettingsDefinitions.mockReturnValue(
          query({
            data: {
              ...EDITING_DEFINITIONS,
              settings: [
                ...(EDITING_DEFINITIONS.settings ?? []),
                definition(HTTP_ERRORS, {
                  position: 7,
                  kind: 'STATUS_CODES',
                  stored_as: 'COMMA_TEXT',
                  boolean_texts: null,
                  can_be_unset: true,
                  min: 100,
                  max: 599,
                }),
                definition(LOG_FORMAT, {
                  position: 8,
                  kind: 'LONG_TEXT',
                  stored_as: 'TEXT',
                  boolean_texts: null,
                  can_be_unset: true,
                }),
                definition(EXTRA_CONFIG, {
                  position: 9,
                  kind: 'LONG_TEXT',
                  stored_as: 'TEXT',
                  boolean_texts: null,
                  can_be_unset: true,
                }),
              ],
            },
          })
        )
        mockUseClusterAdvancedSettingsContext.mockReturnValue(
          query({
            data: {
              settings: [
                ...(EDITING_CONTEXT.settings ?? []),
                { key: EXTRA_CONFIG, editable: false, locked_reason: 'Managed by Qovery on this cluster.' },
              ],
            },
          })
        )
        mockUseClusterAdvancedSettings.mockReturnValue(
          query({ data: { ...EDITING_VALUES, [LOG_FORMAT]: SAVED_LOG_FORMAT, [EXTRA_CONFIG]: COREFILE } })
        )
      })

      it('turns pasted status codes into an unsaved change, with no request sent', async () => {
        const { userEvent } = renderPage()

        await openEditor(userEvent, HTTP_ERRORS)
        await userEvent.click(editorTextOf(HTTP_ERRORS))
        await userEvent.paste('502, 503 504')

        expect(editorOf(HTTP_ERRORS)).toHaveTextContent('3 status codes')

        await userEvent.click(confirmOf(HTTP_ERRORS))

        const row = editingRow(HTTP_ERRORS)
        expect(within(row).getByRole('textbox', { name: label(HTTP_ERRORS) })).toHaveValue('502,503,504')
        expect(within(row).getByText('Unsaved')).toBeInTheDocument()
        expect(bar()).toHaveTextContent('1 unsaved change')
        expect(mockMutate).not.toHaveBeenCalled()
      })

      it('keeps Confirm disabled while a line is not a status code', async () => {
        const { userEvent } = renderPage()

        await openEditor(userEvent, HTTP_ERRORS)
        await userEvent.click(editorTextOf(HTTP_ERRORS))
        await userEvent.paste('502\n6000')

        expect(editorOf(HTTP_ERRORS)).toHaveTextContent('6000 is not a status code.')
        expect(confirmOf(HTTP_ERRORS)).toBeDisabled()
      })

      it.each([
        ['an unset', null, '{Enter}50'],
        ['a saved', '502,503', '{Enter}# retry'],
      ])('asks before discarding a line that is not a status code on %s row, on Escape', async (_, saved, typed) => {
        mockUseClusterAdvancedSettings.mockReturnValue(
          query({
            data: { ...EDITING_VALUES, [LOG_FORMAT]: SAVED_LOG_FORMAT, [EXTRA_CONFIG]: COREFILE, [HTTP_ERRORS]: saved },
          })
        )
        const { userEvent } = renderPage()

        await openEditor(userEvent, HTTP_ERRORS)
        await userEvent.type(editorTextOf(HTTP_ERRORS), typed)
        await userEvent.keyboard('{Escape}')

        expect(await screen.findByRole('dialog', { name: 'Discard your edits?' })).toBeInTheDocument()
      })

      it('leaves no unsaved change after an untouched Confirm', async () => {
        const { userEvent } = renderPage()

        await openEditor(userEvent, LOG_FORMAT)
        expect(editorTextOf(LOG_FORMAT)).toHaveValue(SAVED_LOG_FORMAT)
        await userEvent.click(confirmOf(LOG_FORMAT))

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(within(editingRow(LOG_FORMAT)).queryByText('Unsaved')).not.toBeInTheDocument()
        expect(bar()).not.toBeInTheDocument()
      })

      it('counts the log format reformatted with its keys reordered as no change', async () => {
        const { userEvent } = renderPage()

        await openEditor(userEvent, LOG_FORMAT)
        await userEvent.clear(editorTextOf(LOG_FORMAT))
        await userEvent.paste(REFORMATTED_LOG_FORMAT)

        expect(editorOf(LOG_FORMAT)).toHaveTextContent('Valid JSON')

        await userEvent.click(confirmOf(LOG_FORMAT))

        expect(within(editingRow(LOG_FORMAT)).queryByText('Unsaved')).not.toBeInTheDocument()
        expect(bar()).not.toBeInTheDocument()
        expect(mockMutate).not.toHaveBeenCalled()
      })

      it('closes on Cancel with no discard prompt once the log format is only reformatted', async () => {
        const { userEvent } = renderPage()

        await openEditor(userEvent, LOG_FORMAT)
        await userEvent.clear(editorTextOf(LOG_FORMAT))
        await userEvent.paste(REFORMATTED_LOG_FORMAT)
        await userEvent.click(within(editorOf(LOG_FORMAT)).getByRole('button', { name: 'Cancel' }))

        expect(screen.queryByRole('dialog', { name: 'Discard your edits?' })).not.toBeInTheDocument()
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(within(editingRow(LOG_FORMAT)).queryByText('Unsaved')).not.toBeInTheDocument()
      })

      it('opens a locked setting in View, with no Confirm', async () => {
        const { userEvent } = renderPage()
        const row = editingRow(EXTRA_CONFIG)

        expect(within(row).getByText('Managed by Qovery on this cluster.')).toBeInTheDocument()
        expect(row).not.toHaveTextContent('forward . 10.0.0.10')

        await userEvent.click(within(row).getByRole('button', { name: `View ${label(EXTRA_CONFIG)}` }))

        expect(editorTextOf(EXTRA_CONFIG)).toHaveValue(COREFILE)
        expect(within(editorOf(EXTRA_CONFIG)).queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument()
        expect(within(editorOf(EXTRA_CONFIG)).getByRole('button', { name: 'Close' })).toBeInTheDocument()
      })
    })

    it('names the switch after the label and hides its On/Off text from screen readers', () => {
      renderPage()

      const row = editingRow(POLICY_EVENT_LOGS)
      expect(switchOf(POLICY_EVENT_LOGS)).not.toBeChecked()
      expect(switchOf(POLICY_EVENT_LOGS)).not.toHaveAccessibleDescription()
      expect(within(row).getByText('Off')).toHaveAttribute('aria-hidden', 'true')
      expect(within(row).queryByText('Unsaved')).not.toBeInTheDocument()
      expect(within(row).queryByText('Customized')).not.toBeInTheDocument()
    })

    it('marks a switch turned on as Unsaved, and Undo restores it and focuses the switch', async () => {
      const { userEvent } = renderPage()
      const row = editingRow(POLICY_EVENT_LOGS)

      await userEvent.click(switchOf(POLICY_EVENT_LOGS))

      expect(switchOf(POLICY_EVENT_LOGS)).toBeChecked()
      expect(within(row).getByText('On')).toHaveAttribute('aria-hidden', 'true')
      expect(within(row).getByText('Unsaved')).toBeInTheDocument()
      expect(within(row).getByText('Was: Off')).toBeInTheDocument()
      expect(pageStatus()).toHaveTextContent(`${label(POLICY_EVENT_LOGS)}: unsaved change`)

      const undo = within(row).getByRole('button', { name: 'Undo' })
      expect(undo).toHaveAccessibleDescription(`Was: Off ${label(POLICY_EVENT_LOGS)}`)
      await userEvent.click(undo)

      expect(switchOf(POLICY_EVENT_LOGS)).not.toBeChecked()
      expect(switchOf(POLICY_EVENT_LOGS)).toHaveFocus()
      expect(within(row).queryByText('Unsaved')).not.toBeInTheDocument()
      expect(within(row).queryByText('Was: Off')).not.toBeInTheDocument()
      expect(pageStatus()).toHaveTextContent(`${label(POLICY_EVENT_LOGS)}: back to Off`)
    })

    it('leaves nothing after turning a switch on then off', async () => {
      const { userEvent } = renderPage()
      const row = editingRow(POLICY_EVENT_LOGS)

      await userEvent.click(switchOf(POLICY_EVENT_LOGS))
      await userEvent.click(switchOf(POLICY_EVENT_LOGS))

      expect(switchOf(POLICY_EVENT_LOGS)).not.toBeChecked()
      expect(within(row).queryByText('Unsaved')).not.toBeInTheDocument()
      expect(within(row).queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
      expect(pageStatus()).toHaveTextContent(`${label(POLICY_EVENT_LOGS)}: back to Off`)
    })

    it('resets a customized nullable switch to not set, as an unsaved change', async () => {
      const { userEvent } = renderPage()
      const row = editingRow(DEFAULT_BACKEND)
      expect(within(row).getByText('Customized')).toBeInTheDocument()
      expect(within(row).getByText('Default: Not set')).toBeInTheDocument()

      await userEvent.click(within(row).getByRole('button', { name: 'Reset' }))

      expect(switchOf(DEFAULT_BACKEND)).not.toBeChecked()
      expect(switchOf(DEFAULT_BACKEND)).toHaveFocus()
      expect(within(row).getByText('Unsaved')).toBeInTheDocument()
      expect(within(row).queryByText('Customized')).not.toBeInTheDocument()
      expect(within(row).getByText('Was: On')).toBeInTheDocument()
      expect(within(row).queryByRole('button', { name: 'Reset' })).not.toBeInTheDocument()
      expect(within(row).getByRole('button', { name: 'Undo' })).toBeInTheDocument()
      expect(pageStatus()).toHaveTextContent(`${label(DEFAULT_BACKEND)}: reset to Not set, unsaved`)
    })

    it('shows only Undo for an unsaved change on a customized setting', async () => {
      const { userEvent } = renderPage()
      const row = editingRow(DEFAULT_BACKEND)

      await userEvent.click(switchOf(DEFAULT_BACKEND))

      expect(within(row).getByText('Unsaved')).toBeInTheDocument()
      expect(within(row).queryByText('Customized')).not.toBeInTheDocument()
      expect(within(row).getByText('Was: On')).toBeInTheDocument()
      expect(within(row).queryByText(/^Default:/)).not.toBeInTheDocument()
      expect(within(row).queryByRole('button', { name: 'Reset' })).not.toBeInTheDocument()
    })

    it('shows "Default for new clusters" without Customized or Reset when the default is uncertain', () => {
      renderPage()

      const row = editingRow(API_GATEWAY)
      expect(within(row).getByText('Default for new clusters: On')).toBeInTheDocument()
      expect(within(row).queryByText('Customized')).not.toBeInTheDocument()
      expect(within(row).queryByRole('button', { name: 'Reset' })).not.toBeInTheDocument()
    })

    it('shows a read-only setting as text with its reason, never as a switch', () => {
      renderPage()

      const row = editingRow(KARPENTER)
      expect(within(row).queryByRole('switch')).not.toBeInTheDocument()
      expect(within(row).getByText('On')).toBeInTheDocument()
      expect(within(row).getByText('Set when the cluster was created.')).toHaveClass('text-ssm', 'text-neutral-subtle')
      expect(within(row).getByText('Customized')).toBeInTheDocument()
      expect(within(row).queryByText(/^Default:/)).not.toBeInTheDocument()
      expect(within(row).queryByRole('button', { name: /^(Reset|Undo)$/ })).not.toBeInTheDocument()
    })

    it('shows an unknown stored value beside an off switch, and on then off still counts as a change', async () => {
      const { userEvent } = renderPage()
      const row = editingRow(PROXY_BUFFERING)

      expect(switchOf(PROXY_BUFFERING)).not.toBeChecked()
      expect(within(row).getByText('auto')).not.toHaveAttribute('aria-hidden')
      expect(switchOf(PROXY_BUFFERING)).toHaveAccessibleDescription('auto')
      expect(within(row).queryByText('Unsaved')).not.toBeInTheDocument()
      expect(within(row).queryByText(/^Enter/)).not.toBeInTheDocument()

      await userEvent.click(switchOf(PROXY_BUFFERING))
      await userEvent.click(switchOf(PROXY_BUFFERING))

      expect(switchOf(PROXY_BUFFERING)).not.toBeChecked()
      expect(within(row).getByText('Off')).toHaveAttribute('aria-hidden', 'true')
      expect(within(row).getByText('Unsaved')).toBeInTheDocument()
      expect(within(row).getByText('Was: auto')).toBeInTheDocument()
    })

    it('keeps an invalid number as typed, with its error under the field once the field is left', async () => {
      const { userEvent } = renderPage()
      const row = editingRow(TIMEOUT)
      const input = within(row).getByRole('textbox', { name: label(TIMEOUT) })

      await userEvent.clear(input)
      await userEvent.type(input, '6O')
      expect(within(row).queryByText('Enter a number.')).not.toBeInTheDocument()
      await userEvent.tab()

      expect(input).toHaveValue('6O')
      expect(input).toHaveAttribute('aria-invalid', 'true')
      expect(input).toHaveAccessibleDescription('Enter a number.')
      expect(within(row).getByText('Enter a number.')).toHaveClass('text-negative')
      expect(within(row).getByText('Unsaved')).toBeInTheDocument()
      expect(within(row).getByText('Was: 60')).toBeInTheDocument()
    })

    it.each([
      ['read-only', { editable: false }, 'is now read-only'],
      ['unsupported', { supported: false }, 'is no longer supported'],
    ])(
      'discards a change whose setting turns %s, says so, and brings no change back',
      async (_, timeoutContext, reason) => {
        let context = EDITING_CONTEXT
        mockUseClusterAdvancedSettingsContext.mockImplementation(() => query({ data: context }))
        const { userEvent } = renderWithProviders(<PageWithRerender />)
        const input = within(editingRow(TIMEOUT)).getByRole('textbox', { name: label(TIMEOUT) })
        await userEvent.clear(input)
        await userEvent.type(input, '90')
        expect(within(editingRow(TIMEOUT)).getByText('Unsaved')).toBeInTheDocument()

        context = { settings: [...(EDITING_CONTEXT.settings ?? []), { key: TIMEOUT, ...timeoutContext }] }
        await userEvent.click(screen.getByRole('button', { name: 'Re-render' }))

        expect(pageStatus()).toHaveTextContent(`${label(TIMEOUT)}: change discarded, the setting ${reason}`)
        expect(screen.queryByText('Unsaved')).not.toBeInTheDocument()

        context = EDITING_CONTEXT
        await userEvent.click(screen.getByRole('button', { name: 'Re-render' }))

        const editableAgain = within(editingRow(TIMEOUT)).getByRole('textbox', { name: label(TIMEOUT) })
        expect(editableAgain).toHaveValue('60')
        expect(within(editingRow(TIMEOUT)).queryByText('Unsaved')).not.toBeInTheDocument()
      }
    )

    it('says a change is discarded when its setting was the last one shown and leaves the page', async () => {
      const onlyTimeout = { ...EDITING_DEFINITIONS, settings: EDITING_DEFINITIONS.settings.slice(-1) }
      mockUseClusterAdvancedSettingsDefinitions.mockReturnValue(query({ data: onlyTimeout }))
      mockUseClusterAdvancedSettings.mockReturnValue(query({ data: { [TIMEOUT]: 60 } }))
      let context: AdvancedSettingsContextResponse = { settings: [] }
      mockUseClusterAdvancedSettingsContext.mockImplementation(() => query({ data: context }))
      const { userEvent } = renderWithProviders(<PageWithRerender />)
      const region = pageStatus()
      const input = within(editingRow(TIMEOUT)).getByRole('textbox', { name: label(TIMEOUT) })
      await userEvent.clear(input)
      await userEvent.type(input, '90')

      context = { settings: [{ key: TIMEOUT, supported: false }] }
      await userEvent.click(screen.getByRole('button', { name: 'Re-render' }))

      expect(screen.getByText('No advanced settings for this cluster')).toBeInTheDocument()
      expect(pageStatus()).toBe(region)
      expect(region).toHaveTextContent(`${label(TIMEOUT)}: change discarded, the setting is no longer supported`)

      context = { settings: [] }
      await userEvent.click(screen.getByRole('button', { name: 'Re-render' }))

      expect(within(editingRow(TIMEOUT)).getByRole('textbox', { name: label(TIMEOUT) })).toHaveValue('60')
      expect(region).toBeEmptyDOMElement()
    })

    it('says a change is discarded when the page comes back from a failed layout with its setting read-only', async () => {
      let cluster = query({ data: CLUSTER })
      let context = EDITING_CONTEXT
      mockUseCluster.mockImplementation(() => cluster)
      mockUseClusterAdvancedSettingsContext.mockImplementation(() => query({ data: context }))
      const { userEvent } = renderWithProviders(<PageWithRerender />)
      const region = pageStatus()
      const input = within(editingRow(TIMEOUT)).getByRole('textbox', { name: label(TIMEOUT) })
      await userEvent.clear(input)
      await userEvent.type(input, '90')

      cluster = query({ data: undefined })
      context = { settings: [...(EDITING_CONTEXT.settings ?? []), { key: TIMEOUT, editable: false }] }
      await userEvent.click(screen.getByRole('button', { name: 'Re-render' }))

      expect(screen.getByText("Advanced settings couldn't load")).toBeInTheDocument()
      expect(pageStatus()).toBe(region)
      expect(region).not.toHaveTextContent('change discarded')

      cluster.refetch.mockImplementation(() => {
        cluster = query({ data: CLUSTER })
      })
      await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
      await userEvent.click(screen.getByRole('button', { name: 'Re-render' }))

      expect(pageStatus()).toBe(region)
      expect(region).toHaveTextContent(`${label(TIMEOUT)}: change discarded, the setting is now read-only`)
      expect(screen.queryByText('Unsaved')).not.toBeInTheDocument()
    })

    it('forgets the discard message on another cluster', async () => {
      let context = EDITING_CONTEXT
      mockUseClusterAdvancedSettingsContext.mockImplementation(() => query({ data: context }))
      const { userEvent } = renderWithProviders(<PageWithRerender />)
      const input = within(editingRow(TIMEOUT)).getByRole('textbox', { name: label(TIMEOUT) })
      await userEvent.clear(input)
      await userEvent.type(input, '90')
      context = { settings: [...(EDITING_CONTEXT.settings ?? []), { key: TIMEOUT, editable: false }] }
      await userEvent.click(screen.getByRole('button', { name: 'Re-render' }))
      expect(pageStatus()).toHaveTextContent('change discarded')

      mockClusterId = 'other-cluster-id'
      await userEvent.click(screen.getByRole('button', { name: 'Re-render' }))

      expect(pageStatus()).toBeEmptyDOMElement()
    })

    it("picks a choice from the dropdown, with the context's refused choices greyed and explained", async () => {
      const mirroring = { ...MIRRORING_MODE, category: 'traffic', topic: 'timeouts', position: 7 }
      mockUseClusterAdvancedSettingsDefinitions.mockReturnValue(
        query({ data: { ...EDITING_DEFINITIONS, settings: [...(EDITING_DEFINITIONS.settings ?? []), mirroring] } })
      )
      mockUseClusterAdvancedSettingsContext.mockReturnValue(
        query({
          data: {
            settings: [
              ...(EDITING_CONTEXT.settings ?? []),
              {
                key: mirroring.key,
                unsupported_choices: [{ value: 'Disabled', unsupported_reason: KAPSULE_ONLY_REASON }],
              },
            ],
          },
        })
      )
      mockUseClusterAdvancedSettings.mockReturnValue(query({ data: { ...EDITING_VALUES, [mirroring.key]: 'Service' } }))
      const { userEvent } = renderPage()

      await userEvent.click(screen.getByRole('button', { name: 'Image mirroring: One repository per service' }))
      const listbox = screen.getByRole('listbox', { name: 'Image mirroring' })
      const refused = within(listbox).getByRole('option', { name: /^No copy/ })
      expect(refused).toHaveAttribute('aria-disabled', 'true')
      expect(refused).toHaveAccessibleName(new RegExp(KAPSULE_ONLY_REASON))
      await userEvent.click(within(listbox).getByRole('option', { name: /^One repository for the cluster/ }))

      const row = screen.getAllByText('Image mirroring')[0].closest('li') as HTMLElement
      expect(screen.getByRole('button', { name: 'Image mirroring: One repository for the cluster' })).toHaveFocus()
      expect(within(row).getByText('Was: One repository per service')).toBeInTheDocument()
      expect(pageStatus()).toHaveTextContent('Image mirroring: unsaved change')
    })

    it('edits the retry conditions with check boxes, pointing to the status codes until codes are set', async () => {
      const inTimeouts = { category: 'traffic', topic: 'timeouts' }
      const retryOn = { ...RETRY_ON, ...inTimeouts, position: 7 }
      const statusCodes = { ...STATUS_CODES, ...inTimeouts, position: 8 }
      mockUseClusterAdvancedSettingsDefinitions.mockReturnValue(
        query({
          data: { ...EDITING_DEFINITIONS, settings: [...(EDITING_DEFINITIONS.settings ?? []), retryOn, statusCodes] },
        })
      )
      mockUseClusterAdvancedSettings.mockReturnValue(query({ data: { ...EDITING_VALUES, [retryOn.key]: 'reset' } }))
      const { userEvent } = renderPage()
      const note = 'Add the codes in Status codes to retry'

      await userEvent.click(screen.getByRole('button', { name: 'Retry when: reset' }))
      await userEvent.click(screen.getByRole('option', { name: /^retriable-status-codes\s/ }))

      expect(screen.getByRole('listbox', { name: 'Retry when' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Retry when: 2 of 13 selected' })).toBeInTheDocument()
      expect(screen.getByText(note)).toBeInTheDocument()

      await userEvent.keyboard('{Escape}')
      await userEvent.type(screen.getByRole('textbox', { name: 'Status codes to retry' }), '503')

      expect(screen.queryByText(note)).not.toBeInTheDocument()
    })

    describe('saving from the bar', () => {
      type MutateCallbacks = {
        onSuccess: (stored: Record<string, unknown>) => void
        onError: (error: unknown) => void
        onSettled: () => void
      }
      type BlockerOptions = {
        disabled: boolean
        enableBeforeUnload: boolean
        shouldBlockFn: (args: { next: { routeId: string; params: Record<string, string> } }) => boolean
      }

      const ROUTE_ID = '/_authenticated/organization/$organizationId/cluster/$clusterId/settings/advanced-settings'
      const LEAVE_MESSAGE = 'You have unsaved changes on these advanced settings. Leave the page and discard them?'
      const SAVE_FAILED = "Couldn't save. Your changes are still here."
      const saveButton = () => screen.getByRole('button', { name: 'Save' })
      const bar = () => screen.queryByTestId('sticky-action-form-toaster')
      const timeoutInput = () => within(editingRow(TIMEOUT)).getByRole('textbox', { name: label(TIMEOUT) })
      const sentRequests = () => mockMutate.mock.calls.map(([variables]) => variables)
      const callbacksOf = (call = 0) => mockMutate.mock.calls[call][1] as MutateCallbacks
      const blocker = () => mockUseBlocker.mock.calls.at(-1)?.[0] as BlockerOptions
      // The 200 body: every stored setting, the changes just sent included.
      const succeed = (call = 0) => {
        const stored = { ...EDITING_VALUES, ...sentRequests()[call].patchRequest.changes }
        mockUseClusterAdvancedSettings.mockReturnValue(query({ data: stored }))
        callbacksOf(call).onSuccess(stored)
      }

      const EXTRA_CONFIG = 'dns.extra_config'
      function withExtraConfig({ defaultValue, saved }: { defaultValue: string; saved: string }) {
        const extraConfig = definition(EXTRA_CONFIG, {
          position: 0,
          kind: 'TEXT',
          stored_as: 'TEXT',
          default: defaultValue,
        })
        mockUseClusterAdvancedSettingsDefinitions.mockReturnValue(
          query({ data: { ...EDITING_DEFINITIONS, settings: [extraConfig, ...(EDITING_DEFINITIONS.settings ?? [])] } })
        )
        mockUseClusterAdvancedSettings.mockReturnValue(query({ data: { ...EDITING_VALUES, [EXTRA_CONFIG]: saved } }))
      }

      function withCommonTimeouts() {
        const commonValues = [
          { value: 30, explanation: 'Short' },
          { value: 120, explanation: 'Long' },
        ]
        mockUseClusterAdvancedSettingsDefinitions.mockReturnValue(
          query({
            data: {
              ...EDITING_DEFINITIONS,
              settings: EDITING_DEFINITIONS.settings?.map((setting) =>
                setting.key === TIMEOUT ? { ...setting, common_values: commonValues } : setting
              ),
            },
          })
        )
      }
      const timeoutCombobox = () => within(editingRow(TIMEOUT)).getByRole('combobox', { name: label(TIMEOUT) })
      async function pickCommonTimeout(userEvent: ReturnType<typeof renderPage>['userEvent'], name: RegExp) {
        await userEvent.click(screen.getByRole('button', { name: `Common values for ${label(TIMEOUT)}` }))
        await userEvent.click(screen.getByRole('option', { name }))
      }

      async function editTwoSettings(userEvent: ReturnType<typeof renderPage>['userEvent']) {
        await userEvent.click(switchOf(POLICY_EVENT_LOGS))
        await userEvent.clear(timeoutInput())
        await userEvent.type(timeoutInput(), '90')
      }

      it('shows no bar without a change, then the count with Discard and Save', async () => {
        const { userEvent } = renderPage()
        expect(bar()).not.toBeInTheDocument()

        await userEvent.click(switchOf(POLICY_EVENT_LOGS))

        expect(bar()).toHaveTextContent('1 unsaved change')
        await userEvent.clear(timeoutInput())
        await userEvent.type(timeoutInput(), '90')

        expect(bar()).toHaveTextContent('2 unsaved changes')
        expect(screen.getByRole('button', { name: 'Discard' })).toBeEnabled()
        expect(saveButton()).toBeEnabled()
        expect(saveButton()).toHaveAttribute('aria-keyshortcuts', 'Control+S Meta+S')
        expect(bar()?.closest('[aria-live]')).toBeNull()
      })

      it('shows no bar and arms no leave prompt for "1 000" typed over a saved 1000, while the field keeps focus', async () => {
        mockUseClusterAdvancedSettings.mockReturnValue(query({ data: { ...EDITING_VALUES, [TIMEOUT]: 1000 } }))
        const { userEvent } = renderPage()

        await userEvent.clear(timeoutInput())
        await userEvent.type(timeoutInput(), '1 000')

        expect(timeoutInput()).toHaveFocus()
        expect(timeoutInput()).toHaveValue('1 000')
        expect(within(editingRow(TIMEOUT)).queryByText('Unsaved')).not.toBeInTheDocument()
        expect(bar()).not.toBeInTheDocument()
        expect(blocker()).toMatchObject({ disabled: true, enableBeforeUnload: false })
      })

      it('sends exactly the two changed settings, each with the value it started from, to this cluster', async () => {
        const { userEvent } = renderPage()
        await editTwoSettings(userEvent)

        await userEvent.click(saveButton())

        expect(sentRequests()).toEqual([
          {
            organizationId: 'organization-id',
            clusterId: 'cluster-id',
            patchRequest: {
              changes: { [POLICY_EVENT_LOGS]: 'true', [TIMEOUT]: 90 },
              expected: { [POLICY_EVENT_LOGS]: 'false', [TIMEOUT]: 60 },
            },
          },
        ])
      })

      it('sends a reset as a change to the default the page showed, never as a reset', async () => {
        const { userEvent } = renderPage()
        await userEvent.click(within(editingRow(DEFAULT_BACKEND)).getByRole('button', { name: 'Reset' }))

        await userEvent.click(saveButton())

        expect(sentRequests()).toEqual([
          expect.objectContaining({
            patchRequest: { changes: { [DEFAULT_BACKEND]: null }, expected: { [DEFAULT_BACKEND]: true } },
          }),
        ])
      })

      it('sends one request for a double click, Enter and Ctrl+S during a save, and saves again once it ends', async () => {
        const { userEvent } = renderPage()
        await editTwoSettings(userEvent)

        await userEvent.dblClick(saveButton())
        saveButton().focus()
        await userEvent.keyboard('{Enter}')
        await userEvent.keyboard('{Control>}s{/Control}')

        expect(mockMutate).toHaveBeenCalledTimes(1)

        act(() => {
          callbacksOf().onError({ response: { status: 500 } })
          callbacksOf().onSettled()
        })
        await userEvent.keyboard('{Control>}s{/Control}')

        expect(mockMutate).toHaveBeenCalledTimes(2)
      })

      it('after a 200, says how many settings were saved, clears them and keeps focus off <body>', async () => {
        const { userEvent } = renderPage()
        await editTwoSettings(userEvent)
        await userEvent.click(saveButton())

        act(() => {
          succeed()
          callbacksOf().onSettled()
        })

        expect(mockToast).toHaveBeenCalledWith(
          'success',
          '2 settings saved',
          'Applied at the next cluster update.',
          expect.any(Function),
          'Update cluster now'
        )
        expect(pageStatus()).toHaveTextContent('2 settings saved')
        expect(screen.queryByText('Unsaved')).not.toBeInTheDocument()
        expect(switchOf(POLICY_EVENT_LOGS)).toHaveFocus()
        await waitFor(() => expect(bar()).not.toBeInTheDocument())
        expect(switchOf(POLICY_EVENT_LOGS)).toHaveFocus()
      })

      it('says "Setting saved" for one setting', async () => {
        const { userEvent } = renderPage()
        await userEvent.click(switchOf(POLICY_EVENT_LOGS))
        await userEvent.click(saveButton())

        act(() => succeed())

        expect(mockToast).toHaveBeenCalledWith(
          'success',
          'Setting saved',
          'Applied at the next cluster update.',
          expect.any(Function),
          'Update cluster now'
        )
      })

      describe('the toast after a 200', () => {
        const SAVED_DURING_UPDATE = "The update running now doesn't include it. Update the cluster again once it ends."
        const toastCallback = () => mockToast.mock.calls[0][3] as () => Promise<void>

        async function saveOne(userEvent: ReturnType<typeof renderPage>['userEvent']) {
          await userEvent.click(switchOf(POLICY_EVENT_LOGS))
          await userEvent.click(saveButton())
          act(() => {
            succeed()
            callbacksOf().onSettled()
          })
        }

        it('Update cluster now opens the header confirmation for the cluster saved', async () => {
          mockUseCluster.mockReturnValue(query({ data: UPDATABLE_CLUSTER }))
          const { userEvent } = renderPage()
          await saveOne(userEvent)

          await act(() => toastCallback()())

          expect(await screen.findByText('Confirm update')).toBeInTheDocument()
        })

        it('says the running update does not include the change, with no button, when an update started during the save', async () => {
          const { userEvent } = renderWithProviders(<PageWithRerender />)
          await userEvent.click(switchOf(POLICY_EVENT_LOGS))
          await userEvent.click(saveButton())
          mockUseClusterStatus.mockReturnValue(query({ data: { ...DEPLOYED_STATUS, status: 'DEPLOYMENT_QUEUED' } }))
          await userEvent.click(screen.getByRole('button', { name: 'Re-render' }))

          act(() => succeed())

          expect(mockToast).toHaveBeenCalledWith('success', 'Setting saved', SAVED_DURING_UPDATE)
        })

        it.each([
          ['stopped', { ...DEPLOYED_STATUS, status: 'STOPPED' }],
          ['never deployed', { ...DEPLOYED_STATUS, status: 'READY', is_deployed: false }],
          ['running a dry run', { ...DEPLOYED_STATUS, status: 'DRY_RUN' }],
        ])('has no Update cluster now button when the cluster is %s', async (_, status) => {
          mockUseClusterStatus.mockReturnValue(query({ data: status }))
          const { userEvent } = renderPage()
          await saveOne(userEvent)

          expect(mockToast).toHaveBeenCalledWith('success', 'Setting saved', 'Applied at the next cluster update.')
        })

        it('has no Update cluster now button when the 200 arrives after a move to another cluster', async () => {
          mockUseCluster.mockReturnValue(query({ data: UPDATABLE_CLUSTER }))
          const { userEvent } = renderWithProviders(<PageWithRerender />)
          await userEvent.click(switchOf(POLICY_EVENT_LOGS))
          await userEvent.click(saveButton())
          mockClusterId = 'other-cluster-id'
          await userEvent.click(screen.getByRole('button', { name: 'Re-render' }))

          act(() => succeed())

          expect(mockToast).toHaveBeenCalledWith('success', 'Setting saved', 'Applied at the next cluster update.')
        })

        it('does nothing when Update cluster now is clicked after a move to another cluster', async () => {
          const refetch = jest.fn().mockResolvedValue({ data: UPDATABLE_CLUSTER })
          mockUseCluster.mockReturnValue({ ...query({ data: UPDATABLE_CLUSTER }), refetch })
          const { userEvent } = renderWithProviders(<PageWithRerender />)
          await saveOne(userEvent)
          mockClusterId = 'other-cluster-id'
          await userEvent.click(screen.getByRole('button', { name: 'Re-render' }))

          await act(() => toastCallback()())

          expect(refetch).not.toHaveBeenCalled()
          expect(screen.queryByText('Confirm update')).not.toBeInTheDocument()
          expect(mockOpenInstructions).not.toHaveBeenCalled()
        })
      })

      it('keeps a change made while the save was in flight', async () => {
        const { userEvent } = renderPage()
        await userEvent.click(switchOf(POLICY_EVENT_LOGS))
        await userEvent.click(saveButton())
        await userEvent.clear(timeoutInput())
        await userEvent.type(timeoutInput(), '90')

        act(() => succeed())

        expect(within(editingRow(POLICY_EVENT_LOGS)).queryByText('Unsaved')).not.toBeInTheDocument()
        expect(within(editingRow(TIMEOUT)).getByText('Unsaved')).toBeInTheDocument()
        expect(bar()).toHaveTextContent('1 unsaved change')
      })

      it('sends a setting edited again during its save with the value that save stored as expected', async () => {
        const { userEvent } = renderPage()
        await userEvent.clear(timeoutInput())
        await userEvent.type(timeoutInput(), '90')
        await userEvent.click(saveButton())
        await userEvent.clear(timeoutInput())
        await userEvent.type(timeoutInput(), '95')

        act(() => {
          succeed()
          callbacksOf().onSettled()
        })
        expect(within(editingRow(TIMEOUT)).getByText(/^Was: 90\b/)).toBeInTheDocument()
        await userEvent.click(saveButton())

        expect(sentRequests()[1]).toMatchObject({
          patchRequest: { changes: { [TIMEOUT]: 95 }, expected: { [TIMEOUT]: 90 } },
        })
      })

      it.each([
        ['a server error', { response: { status: 500 } }],
        ['a network failure', { message: 'Network Error' }],
        [
          'a conflict on no setting it sent',
          { response: { status: 409, data: { detail: 'Refused by the API', conflicts: [] } } },
        ],
      ])('after %s, keeps the changes and offers Try again, which sends them as they are now', async (_, error) => {
        const { userEvent } = renderPage()
        await userEvent.click(switchOf(POLICY_EVENT_LOGS))
        await userEvent.click(saveButton())

        act(() => {
          callbacksOf().onError(error)
          callbacksOf().onSettled()
        })

        expect(mockToast).toHaveBeenCalledWith('error', SAVE_FAILED, undefined, expect.any(Function), 'Try again')
        expect(pageStatus()).toHaveTextContent(SAVE_FAILED)
        expect(within(editingRow(POLICY_EVENT_LOGS)).getByText('Unsaved')).toBeInTheDocument()
        expect(screen.queryByText(/Refused by the API/)).not.toBeInTheDocument()

        await userEvent.clear(timeoutInput())
        await userEvent.type(timeoutInput(), '90')
        const tryAgain = mockToast.mock.calls[0][3] as () => void
        act(() => tryAgain())

        expect(sentRequests()[1]).toMatchObject({
          patchRequest: { changes: { [POLICY_EVENT_LOGS]: 'true', [TIMEOUT]: 90 } },
        })
      })

      it('does nothing on Try again once the page is gone', async () => {
        const { userEvent, unmount } = renderPage()
        await userEvent.click(switchOf(POLICY_EVENT_LOGS))
        await userEvent.click(saveButton())
        act(() => callbacksOf().onError({ response: { status: 500 } }))
        const tryAgain = mockToast.mock.calls[0][3] as () => void

        unmount()
        tryAgain()

        expect(mockMutate).toHaveBeenCalledTimes(1)
      })

      it('does nothing on Try again once the page shows another cluster, which still saves its own changes', async () => {
        const { userEvent } = renderWithProviders(<PageWithRerender />)
        await userEvent.click(switchOf(POLICY_EVENT_LOGS))
        await userEvent.click(saveButton())
        act(() => {
          callbacksOf().onError({ response: { status: 500 } })
          callbacksOf().onSettled()
        })
        const tryAgain = mockToast.mock.calls[0][3] as () => void

        mockClusterId = 'other-cluster-id'
        await userEvent.click(screen.getByRole('button', { name: 'Re-render' }))
        await userEvent.click(switchOf(POLICY_EVENT_LOGS))
        act(() => tryAgain())

        expect(mockMutate).toHaveBeenCalledTimes(1)

        await userEvent.click(saveButton())

        expect(sentRequests()[1]).toMatchObject({ clusterId: 'other-cluster-id' })
      })

      it('disables Discard while a save is in flight, and enables it once the save ends', async () => {
        const { userEvent } = renderWithProviders(<PageWithRerender />)
        mockMutate.mockImplementation(() => {
          mockIsSaving = true
        })
        await userEvent.click(switchOf(POLICY_EVENT_LOGS))
        expect(screen.getByRole('button', { name: 'Discard' })).toBeEnabled()

        await userEvent.click(saveButton())
        await userEvent.click(screen.getByRole('button', { name: 'Re-render' }))

        expect(screen.getByRole('button', { name: 'Discard' })).toBeDisabled()

        act(() => {
          mockIsSaving = false
          callbacksOf().onError({ response: { status: 500 } })
          callbacksOf().onSettled()
        })

        expect(screen.getByRole('button', { name: 'Discard' })).toBeEnabled()
      })

      it('sends nothing while a setting has a local error, and scrolls to it and focuses it', async () => {
        const { userEvent } = renderPage()
        await userEvent.click(switchOf(POLICY_EVENT_LOGS))
        await userEvent.clear(timeoutInput())
        await userEvent.type(timeoutInput(), '6O')
        scrolls.length = 0

        await userEvent.click(saveButton())

        expect(mockMutate).not.toHaveBeenCalled()
        expect(timeoutInput()).toHaveFocus()
        expect(scrolls).toEqual([{ id: timeoutInput().id, options: { behavior: 'smooth', block: 'center' } }])
      })

      it('discards every change, says so, and keeps focus off <body>', async () => {
        const { userEvent } = renderPage()
        await editTwoSettings(userEvent)

        await userEvent.click(screen.getByRole('button', { name: 'Discard' }))

        expect(screen.queryByText('Unsaved')).not.toBeInTheDocument()
        expect(timeoutInput()).toHaveValue('60')
        expect(pageStatus()).toHaveTextContent('Changes discarded')
        expect(switchOf(POLICY_EVENT_LOGS)).toHaveFocus()
        expect(mockMutate).not.toHaveBeenCalled()
      })

      describe('a first change reset to a default on several lines, which has no field', () => {
        beforeEach(() => withExtraConfig({ defaultValue: 'one\ntwo', saved: 'mine' }))

        async function resetExtraConfig(userEvent: ReturnType<typeof renderPage>['userEvent']) {
          await userEvent.click(within(editingRow(EXTRA_CONFIG)).getByRole('button', { name: 'Reset' }))
          expect(within(editingRow(EXTRA_CONFIG)).getByText('2 lines')).toBeInTheDocument()
        }

        it('after Discard, focuses the setting, back on its one-line value', async () => {
          const { userEvent } = renderPage()
          await resetExtraConfig(userEvent)

          await userEvent.click(screen.getByRole('button', { name: 'Discard' }))

          expect(within(editingRow(EXTRA_CONFIG)).getByRole('textbox')).toHaveFocus()
        })

        it('after a 200, focuses the next setting with a field', async () => {
          const { userEvent } = renderPage()
          await resetExtraConfig(userEvent)
          await userEvent.click(saveButton())

          act(() => {
            succeed()
            callbacksOf().onSettled()
          })

          await waitFor(() => expect(bar()).not.toBeInTheDocument())
          expect(switchOf(POLICY_EVENT_LOGS)).toHaveFocus()
        })
      })

      describe('a value saved on several lines, reset to a one-line default', () => {
        beforeEach(() => withExtraConfig({ defaultValue: 'mine', saved: 'one\ntwo' }))

        it('after Discard, which unmounts the field of the reset value, focuses the next setting with a field', async () => {
          const { userEvent } = renderPage()
          await userEvent.click(within(editingRow(EXTRA_CONFIG)).getByRole('button', { name: 'Reset' }))
          expect(within(editingRow(EXTRA_CONFIG)).getByRole('textbox')).toHaveValue('mine')

          await userEvent.click(screen.getByRole('button', { name: 'Discard' }))

          expect(within(editingRow(EXTRA_CONFIG)).queryByRole('textbox')).not.toBeInTheDocument()
          expect(switchOf(POLICY_EVENT_LOGS)).toHaveFocus()
        })
      })

      describe('a dropdown and check boxes', () => {
        const inTimeouts = { category: 'traffic', topic: 'timeouts' }
        const mirroring = { ...MIRRORING_MODE, ...inTimeouts, position: 7 }
        const retryOn = { ...RETRY_ON, ...inTimeouts, position: 8 }

        beforeEach(() => {
          mockUseClusterAdvancedSettingsDefinitions.mockReturnValue(
            query({
              data: { ...EDITING_DEFINITIONS, settings: [...(EDITING_DEFINITIONS.settings ?? []), mirroring, retryOn] },
            })
          )
          mockUseClusterAdvancedSettings.mockReturnValue(
            query({ data: { ...EDITING_VALUES, [mirroring.key]: 'Service', [retryOn.key]: 'reset' } })
          )
        })

        it('sends the picked choice and the picked check boxes, each with the value it started from', async () => {
          const { userEvent } = renderPage()
          await userEvent.click(screen.getByRole('button', { name: 'Image mirroring: One repository per service' }))
          await userEvent.click(screen.getByRole('option', { name: /^One repository for the cluster/ }))
          await userEvent.click(screen.getByRole('button', { name: 'Retry when: reset' }))
          await userEvent.click(screen.getByRole('option', { name: /^retriable-status-codes\s/ }))
          await userEvent.keyboard('{Escape}')

          await userEvent.click(saveButton())

          expect(sentRequests()).toEqual([
            expect.objectContaining({
              patchRequest: {
                changes: { [mirroring.key]: 'Cluster', [retryOn.key]: 'reset,retriable-status-codes' },
                expected: { [mirroring.key]: 'Service', [retryOn.key]: 'reset' },
              },
            }),
          ])
        })

        it.each([
          ['the dropdown', 'Image mirroring: One repository per service', 'Image mirroring'],
          ['the check boxes', 'Retry when: reset', 'Retry when'],
        ])('saves on Ctrl+S with %s open, in place of the browser', async (_, trigger, listbox) => {
          const { userEvent } = renderPage()
          await userEvent.click(switchOf(POLICY_EVENT_LOGS))
          await userEvent.click(screen.getByRole('button', { name: trigger }))
          expect(screen.getByRole('listbox', { name: listbox }).closest('[role="dialog"]')).not.toBeNull()
          const prevented: boolean[] = []
          const onKeyDown = (event: KeyboardEvent) => event.key === 's' && prevented.push(event.defaultPrevented)
          window.addEventListener('keydown', onKeyDown)

          await userEvent.keyboard('{Control>}s{/Control}')
          window.removeEventListener('keydown', onKeyDown)

          expect(mockMutate).toHaveBeenCalledTimes(1)
          expect(prevented).toEqual([true])
        })
      })

      describe('refused values', () => {
        const SAVE_BUSY = "Couldn't save: these settings are being saved elsewhere. Try again in a few seconds."
        const SAVE_FORBIDDEN = 'You no longer have the right to change these settings.'

        const refuse = (errors: unknown[], call = 0) =>
          act(() => {
            callbacksOf(call).onError({ response: { status: 400, data: { detail: 'Nothing was saved.', errors } } })
            callbacksOf(call).onSettled()
          })
        const fail = (error: unknown, call = 0) =>
          act(() => {
            callbacksOf(call).onError(error)
            callbacksOf(call).onSettled()
          })

        async function editAndSave(userEvent: ReturnType<typeof renderPage>['userEvent']) {
          await userEvent.click(switchOf(POLICY_EVENT_LOGS))
          await userEvent.click(saveButton())
        }

        it('shows each refused value under its own setting, as text, says how many to fix and focuses the first', async () => {
          const { userEvent } = renderPage()
          await editTwoSettings(userEvent)
          await userEvent.click(saveButton())
          const scrolled = jest.fn()
          switchOf(POLICY_EVENT_LOGS).scrollIntoView = scrolled

          refuse([
            { key: TIMEOUT, code: 'INVALID_VALUE', message: 'Must be at most <b>60</b>.', source: 'REQUEST' },
            { key: POLICY_EVENT_LOGS, code: 'INVALID_VALUE', message: 'Needs the VPC CNI.', source: 'REQUEST' },
          ])

          expect(within(editingRow(TIMEOUT)).getByText('Must be at most <b>60</b>.')).toBeInTheDocument()
          expect(within(editingRow(POLICY_EVENT_LOGS)).getByText('Needs the VPC CNI.')).toBeInTheDocument()
          expect(editingRow(TIMEOUT).querySelector('b')).toBeNull()
          expect(timeoutInput()).toHaveAttribute('aria-invalid', 'true')
          expect(switchOf(POLICY_EVENT_LOGS)).toHaveAttribute('aria-invalid', 'true')
          expect(bar()).toHaveTextContent('2 settings to fix')
          expect(pageStatus()).toHaveTextContent('2 settings to fix')
          expect(switchOf(POLICY_EVENT_LOGS)).toHaveFocus()
          expect(scrolled).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' })
          expect(screen.getAllByText('Unsaved')).toHaveLength(2)
          expect(screen.queryByRole('alert')).not.toBeInTheDocument()
          expect(mockToast).not.toHaveBeenCalled()
        })

        it('says "1 setting to fix" for one', async () => {
          const { userEvent } = renderPage()
          await editTwoSettings(userEvent)
          await userEvent.click(saveButton())

          refuse([{ key: TIMEOUT, message: 'Must be at most 60.', source: 'REQUEST' }])

          expect(bar()).toHaveTextContent('1 setting to fix')
          expect(timeoutInput()).toHaveFocus()
        })

        it('sends nothing while a refused value is unchanged, scrolls to it, and clears its error once edited', async () => {
          const { userEvent } = renderPage()
          await editTwoSettings(userEvent)
          await userEvent.click(saveButton())
          refuse([{ key: TIMEOUT, message: 'Must be at most 60.', source: 'REQUEST' }])
          act(() => switchOf(POLICY_EVENT_LOGS).focus())
          scrolls.length = 0

          await userEvent.click(saveButton())

          expect(mockMutate).toHaveBeenCalledTimes(1)
          expect(timeoutInput()).toHaveFocus()
          expect(scrolls).toEqual([{ id: timeoutInput().id, options: { behavior: 'smooth', block: 'center' } }])

          await userEvent.clear(timeoutInput())
          await userEvent.type(timeoutInput(), '45')

          expect(screen.queryByText('Must be at most 60.')).not.toBeInTheDocument()
          expect(timeoutInput()).not.toHaveAttribute('aria-invalid')
          expect(bar()).toHaveTextContent('2 unsaved changes')
          await userEvent.click(saveButton())
          expect(sentRequests()[1]).toMatchObject({
            patchRequest: { changes: { [POLICY_EVENT_LOGS]: 'true', [TIMEOUT]: 45 } },
          })
        })

        it('clears a refused value once a common value is picked, as for a typed one, and sends the stored number', async () => {
          const retention = { ...IMAGE_RETENTION, category: 'traffic', topic: 'timeouts', position: 7 }
          mockUseClusterAdvancedSettingsDefinitions.mockReturnValue(
            query({ data: { ...EDITING_DEFINITIONS, settings: [...(EDITING_DEFINITIONS.settings ?? []), retention] } })
          )
          mockUseClusterAdvancedSettings.mockReturnValue(
            query({ data: { ...EDITING_VALUES, [retention.key]: 31536000 } })
          )
          const retentionField = () => screen.getByRole('combobox', { name: retention.label })
          const { userEvent } = renderPage()
          await userEvent.clear(retentionField())
          await userEvent.type(retentionField(), '60')
          await userEvent.click(saveButton())
          refuse([{ key: retention.key, message: 'Must be at most 45 days.', source: 'REQUEST' }])
          expect(retentionField()).toHaveAttribute('aria-invalid', 'true')

          await userEvent.click(screen.getByRole('button', { name: `Common values for ${retention.label}` }))
          await userEvent.click(screen.getByRole('option', { name: /^30 days/ }))

          expect(retentionField()).toHaveValue('30')
          expect(screen.queryByText('Must be at most 45 days.')).not.toBeInTheDocument()
          expect(retentionField()).not.toHaveAttribute('aria-invalid')
          expect(bar()).toHaveTextContent('1 unsaved change')
          await userEvent.click(saveButton())
          expect(sentRequests()[1]).toMatchObject({ patchRequest: { changes: { [retention.key]: 2592000 } } })
        })

        it('shows a STORED error on its row as the saved value, and never blocks Save', async () => {
          const { userEvent } = renderPage()
          await editAndSave(userEvent)

          refuse([{ key: TIMEOUT, code: 'INVALID_VALUE', message: 'Must be at most 50.', source: 'STORED' }])

          expect(
            within(editingRow(TIMEOUT)).getByText('The saved value is invalid: Must be at most 50.')
          ).toBeInTheDocument()
          expect(bar()).toHaveTextContent('1 setting to fix')
          await userEvent.click(saveButton())
          expect(mockMutate).toHaveBeenCalledTimes(2)
        })

        it('shows a keyless error and a STORED error on a setting with no field above the bar, without blocking Save', async () => {
          const { userEvent } = renderPage()
          await editAndSave(userEvent)

          refuse([
            { key: '', code: 'INVALID_BODY', message: 'The body is not JSON.' },
            { key: KARPENTER, code: 'INVALID_VALUE', message: 'Must be false.', source: 'STORED' },
          ])

          const alert = screen.getByRole('alert')
          expect(alert).toHaveTextContent('The body is not JSON.')
          expect(alert).toHaveTextContent(
            `${label(KARPENTER)}: the saved value is invalid and blocks every save: Must be false. It isn't your change; change it with the Qovery API, CLI or Terraform.`
          )
          expect(alert.parentElement).toContainElement(bar())
          expect(bar()).toHaveTextContent('1 setting to fix')
          expect(switchOf(POLICY_EVENT_LOGS)).not.toHaveAttribute('aria-invalid')

          await userEvent.click(saveButton())
          expect(mockMutate).toHaveBeenCalledTimes(2)
        })

        it('clears what was refused on Discard and after a 200', async () => {
          const { userEvent } = renderPage()
          await editAndSave(userEvent)
          refuse([{ key: '', message: 'The body is not JSON.' }])
          await userEvent.click(screen.getByRole('button', { name: 'Discard' }))

          expect(screen.queryByRole('alert')).not.toBeInTheDocument()

          await editAndSave(userEvent)
          refuse([{ key: POLICY_EVENT_LOGS, message: 'Needs the VPC CNI.', source: 'STORED' }], 1)
          await userEvent.click(saveButton())
          act(() => succeed(2))

          expect(screen.queryByText(/Needs the VPC CNI/)).not.toBeInTheDocument()
        })

        it('says the settings are busy, and offers Try again only after 2 seconds', async () => {
          jest.useFakeTimers()
          try {
            const { userEvent } = renderPage()
            await editAndSave(userEvent)

            fail({ response: { status: 503, data: { detail: 'Busy.' } } })

            const alert = screen.getByRole('alert')
            expect(alert).toHaveTextContent(SAVE_BUSY)
            const tryAgain = within(alert).getByRole('button', { name: 'Try again' })
            expect(tryAgain).toBeDisabled()
            act(() => jest.advanceTimersByTime(1999))
            expect(tryAgain).toBeDisabled()
            act(() => jest.advanceTimersByTime(1))
            expect(tryAgain).toBeEnabled()
            expect(within(editingRow(POLICY_EVENT_LOGS)).getByText('Unsaved')).toBeInTheDocument()
            expect(mockToast).not.toHaveBeenCalled()

            await userEvent.click(tryAgain)

            expect(sentRequests()[1]).toEqual(sentRequests()[0])
          } finally {
            jest.useRealTimers()
          }
        })

        it('says the right to change them is gone, disables Save and offers no Try again, even after a Discard', async () => {
          const { userEvent } = renderPage()
          await editAndSave(userEvent)

          fail({ response: { status: 403, data: { detail: 'Forbidden.' } } })

          const alert = screen.getByRole('alert')
          expect(alert).toHaveTextContent(SAVE_FAILED)
          expect(alert).toHaveTextContent(SAVE_FORBIDDEN)
          expect(within(alert).queryByRole('button')).not.toBeInTheDocument()
          expect(saveButton()).toBeDisabled()
          expect(within(editingRow(POLICY_EVENT_LOGS)).getByText('Unsaved')).toBeInTheDocument()
          expect(mockToast).not.toHaveBeenCalled()
          await userEvent.keyboard('{Control>}s{/Control}')
          expect(mockMutate).toHaveBeenCalledTimes(1)

          await userEvent.click(screen.getByRole('button', { name: 'Discard' }))
          await userEvent.click(switchOf(POLICY_EVENT_LOGS))

          expect(screen.getByRole('alert')).toHaveTextContent(SAVE_FORBIDDEN)
          expect(saveButton()).toBeDisabled()
        })

        it('lets Save send once the sent value is fixed, while a refusal on a setting not sent only shows', async () => {
          const { userEvent } = renderPage()
          await userEvent.clear(timeoutInput())
          await userEvent.type(timeoutInput(), '5')
          await userEvent.click(saveButton())
          refuse([
            { key: PROXY_BUFFERING, message: 'Needs a timeout of at least 10.', source: 'REQUEST' },
            { key: TIMEOUT, message: 'Must be at least 10.', source: 'REQUEST' },
          ])

          await userEvent.clear(timeoutInput())
          await userEvent.type(timeoutInput(), '20')

          expect(within(editingRow(PROXY_BUFFERING)).getByText('Needs a timeout of at least 10.')).toBeInTheDocument()
          await userEvent.click(saveButton())
          expect(sentRequests()[1]).toMatchObject({ patchRequest: { changes: { [TIMEOUT]: 20 } } })
        })

        it('never blocks Save on errors about toString or __proto__, and shows both above the bar', async () => {
          const { userEvent } = renderPage()
          await editAndSave(userEvent)

          refuse([
            { key: 'toString', message: 'Unknown key.', source: 'REQUEST' },
            { key: '__proto__', message: 'Unknown key.', source: 'REQUEST' },
          ])

          expect(screen.getByRole('alert')).toHaveTextContent('toString: Unknown key.')
          expect(screen.getByRole('alert')).toHaveTextContent('__proto__: Unknown key.')
          expect(bar()).toHaveTextContent('2 settings to fix')
          await userEvent.click(saveButton())
          expect(mockMutate).toHaveBeenCalledTimes(2)
        })

        it.each([
          ['a REQUEST error on a text field', 'REQUEST', 'Must be at most 60.', 'Must be at most 60.'],
          [
            'a STORED error on a switch',
            'STORED',
            'Needs the VPC CNI.',
            'The saved value is invalid: Needs the VPC CNI.',
          ],
        ])('ties %s to its field with aria-describedby and aria-invalid', async (_, source, message, shown) => {
          const { userEvent } = renderPage()
          await editTwoSettings(userEvent)
          await userEvent.click(saveButton())
          const key = source === 'REQUEST' ? TIMEOUT : POLICY_EVENT_LOGS

          refuse([{ key, message, source }])

          const field = source === 'REQUEST' ? timeoutInput() : switchOf(POLICY_EVENT_LOGS)
          const error = within(editingRow(key)).getByText(shown)
          expect(error.id).not.toBe('')
          expect(field.getAttribute('aria-describedby')?.split(' ')).toContain(error.id)
          expect(field).toHaveAttribute('aria-invalid', 'true')
        })

        describe('on another cluster', () => {
          const rerender = (userEvent: ReturnType<typeof renderPage>['userEvent']) =>
            userEvent.click(screen.getByRole('button', { name: 'Re-render' }))

          it('keeps the answer while the page stays on its cluster', async () => {
            const { userEvent } = renderWithProviders(<PageWithRerender />)
            await editAndSave(userEvent)
            fail({ response: { status: 503 } })

            await rerender(userEvent)

            expect(screen.getByRole('alert')).toHaveTextContent(SAVE_BUSY)
          })

          it('drops the answer: nothing of it comes back on the way back', async () => {
            const { userEvent } = renderWithProviders(<PageWithRerender />)
            await editAndSave(userEvent)
            fail({ response: { status: 503 } })
            await userEvent.clear(timeoutInput())
            await userEvent.type(timeoutInput(), '90')
            await userEvent.click(saveButton())
            refuse(
              [
                { key: '', message: 'The body is not JSON.' },
                { key: TIMEOUT, message: 'Too long.' },
              ],
              1
            )

            mockClusterId = 'other-cluster-id'
            await rerender(userEvent)
            await userEvent.click(switchOf(POLICY_EVENT_LOGS))
            expect(screen.queryByRole('alert')).not.toBeInTheDocument()
            mockClusterId = 'cluster-id'
            await rerender(userEvent)
            await userEvent.click(switchOf(POLICY_EVENT_LOGS))

            expect(screen.queryByRole('alert')).not.toBeInTheDocument()
            expect(screen.queryByText('Too long.')).not.toBeInTheDocument()
            expect(bar()).toHaveTextContent('1 unsaved change')
          })

          it('announces nothing on the new cluster for a refusal that comes after the switch', async () => {
            const { userEvent } = renderWithProviders(<PageWithRerender />)
            await editAndSave(userEvent)
            mockClusterId = 'other-cluster-id'
            await rerender(userEvent)

            refuse([{ key: POLICY_EVENT_LOGS, message: 'Needs the VPC CNI.', source: 'REQUEST' }])

            expect(pageStatus()).not.toHaveTextContent('setting to fix')
            expect(screen.queryByText('Needs the VPC CNI.')).not.toBeInTheDocument()
          })

          it('keeps the failed toast, without announcing it, for a network failure that comes after the switch', async () => {
            const { userEvent } = renderWithProviders(<PageWithRerender />)
            await editAndSave(userEvent)
            mockClusterId = 'other-cluster-id'
            await rerender(userEvent)

            fail({ message: 'Network Error' })

            expect(mockToast).toHaveBeenCalledWith('error', SAVE_FAILED, undefined, expect.any(Function), 'Try again')
            expect(pageStatus()).not.toHaveTextContent(SAVE_FAILED)
          })

          it('shows nothing of an answer that comes after the switch', async () => {
            const { userEvent } = renderWithProviders(<PageWithRerender />)
            await editAndSave(userEvent)
            mockClusterId = 'other-cluster-id'
            await rerender(userEvent)
            await userEvent.click(switchOf(POLICY_EVENT_LOGS))

            fail({ response: { status: 403 } })

            expect(screen.queryByRole('alert')).not.toBeInTheDocument()
            expect(saveButton()).toBeEnabled()
          })
        })

        describe('focus after an answer', () => {
          const focused = () => document.activeElement

          it('goes to the callout when a lost right disables the Save just pressed', async () => {
            const { userEvent } = renderPage()
            await editAndSave(userEvent)
            expect(saveButton()).toHaveFocus()

            fail({ response: { status: 403 } })

            expect(focused()).not.toBe(document.body)
            expect(focused()).not.toBeNull()
            expect(focused()).toBe(screen.getByRole('alert'))
          })

          it.each([
            ['a second busy lock, which replaces the callout', { response: { status: 503 } }, 'alert'],
            ['a network failure, which removes it', { message: 'Network Error' }, 'Discard'],
            [
              'a refusal with only an error above the bar, which replaces it',
              { response: { status: 400, data: { errors: [{ key: '', message: 'The body is not JSON.' }] } } },
              'alert',
            ],
          ])('stays on the page after Try again and %s', async (_, error, target) => {
            jest.useFakeTimers()
            try {
              const { userEvent } = renderPage()
              await editAndSave(userEvent)
              fail({ response: { status: 503 } })
              act(() => jest.advanceTimersByTime(2000))
              await userEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Try again' }))

              fail(error, 1)

              expect(focused()).not.toBe(document.body)
              expect(focused()).not.toBeNull()
              expect(focused()).toBe(
                target === 'alert' ? screen.getByRole('alert') : screen.getByRole('button', { name: 'Discard' })
              )
            } finally {
              jest.useRealTimers()
            }
          })
        })

        it('wraps a long key inside the callout', async () => {
          const { userEvent } = renderPage()
          await editAndSave(userEvent)
          const longKey = 'aws.eks.alb_controller.vpa.vcpu.max_in_milli_cpu_without_any_break_point'

          refuse([{ key: longKey, message: 'Unknown key.' }])

          expect(within(screen.getByRole('alert')).getByText(`${longKey}: Unknown key.`).parentElement).toHaveClass(
            'min-w-0',
            '[overflow-wrap:anywhere]'
          )
        })

        it.each([
          [
            'a refusal',
            { status: 400, data: { detail: 'Nothing was saved.', errors: [{ key: '', message: 'Bad.' }] } },
          ],
          ['a lost right', { status: 403, data: { detail: 'Forbidden.' } }],
          [
            'a conflict',
            {
              status: 409,
              data: {
                detail: 'Conflict.',
                conflicts: [{ key: POLICY_EVENT_LOGS, current_value: null, changed_at: null, origin: 'UNKNOWN' }],
              },
            },
          ],
          ['a busy lock', { status: 503, data: { detail: 'Busy.' } }],
          ['a server error', { status: 500, data: { detail: 'Internal error.' } }],
          ['a network failure', undefined],
        ])('after %s, logs, captures and shows nothing of the request', async (_, response) => {
          const consoleError = jest.spyOn(console, 'error')
          try {
            const { userEvent } = renderPage()
            await editAndSave(userEvent)

            fail({
              message: 'request-marker',
              name: 'request-marker',
              config: { data: '{"changes":{"request-marker":true}}' },
              ...(response && { response: { ...response, config: { headers: { 'x-marker': 'request-marker' } } } }),
            })

            expect(consoleError).not.toHaveBeenCalled()
            expect(mockCaptureException).not.toHaveBeenCalled()
            expect(document.body).not.toHaveTextContent('request-marker')
            expect(JSON.stringify(mockToast.mock.calls)).not.toContain('request-marker')
          } finally {
            consoleError.mockRestore()
          }
        })
      })

      describe('conflicts', () => {
        const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()
        const conflict = (conflicts: unknown[], call = 0) =>
          act(() => {
            callbacksOf(call).onError({
              response: { status: 409, data: { detail: 'Someone else changed these settings.', conflicts } },
            })
            callbacksOf(call).onSettled()
          })
        const timeoutConflict = () => ({
          key: TIMEOUT,
          current_value: 75,
          changed_at: minutesAgo(2),
          origin: 'TERRAFORM_PROVIDER',
        })
        const policyConflict = { key: POLICY_EVENT_LOGS, current_value: null, changed_at: null, origin: 'MCP' }
        const TIMEOUT_CHANGED = 'Changed to 75 by Terraform, 2 minutes ago.'
        const POLICY_CHANGED = 'Changed to Not set by someone else.'
        const choice = (key: string, name: 'Keep mine' | 'Use theirs') =>
          within(editingRow(key)).getByRole('button', { name })
        const rerender = (userEvent: ReturnType<typeof renderPage>['userEvent']) =>
          userEvent.click(screen.getByRole('button', { name: 'Re-render' }))
        const focused = () => document.activeElement
        const expectFocusOnPage = () => {
          expect(focused()).not.toBeNull()
          expect(focused()).not.toBe(document.body)
        }

        async function editTimeoutAndSave(userEvent: ReturnType<typeof renderPage>['userEvent']) {
          await userEvent.clear(timeoutInput())
          await userEvent.type(timeoutInput(), '90')
          await userEvent.click(saveButton())
        }

        it('shows who changed each setting and when on its row, with the choices, and focuses the first field', async () => {
          const { userEvent } = renderPage()
          await editTwoSettings(userEvent)
          await userEvent.click(saveButton())
          const scrolled = jest.fn()
          switchOf(POLICY_EVENT_LOGS).scrollIntoView = scrolled

          conflict([timeoutConflict(), policyConflict])

          const timeoutRow = editingRow(TIMEOUT)
          expect(within(timeoutRow).getByText(TIMEOUT_CHANGED)).toBeInTheDocument()
          expect(within(editingRow(POLICY_EVENT_LOGS)).getByText(POLICY_CHANGED)).toBeInTheDocument()
          expect(timeoutInput()).toHaveAttribute('aria-invalid', 'true')
          expect(timeoutInput()).toHaveAccessibleDescription(TIMEOUT_CHANGED)
          expect(switchOf(POLICY_EVENT_LOGS)).toHaveAttribute('aria-invalid', 'true')
          expect(choice(TIMEOUT, 'Keep mine')).toHaveAccessibleDescription(`${TIMEOUT_CHANGED} ${label(TIMEOUT)}`)
          expect(choice(TIMEOUT, 'Use theirs')).toBeInTheDocument()
          expect(within(timeoutRow).queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
          expect(timeoutInput()).toHaveValue('90')
          expect(screen.getAllByText('Unsaved')).toHaveLength(2)
          expect(bar()).toHaveTextContent('2 settings to fix')
          expect(pageStatus()).toHaveTextContent('2 settings to fix')
          expect(switchOf(POLICY_EVENT_LOGS)).toHaveFocus()
          expect(scrolled).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' })
          expect(screen.queryByText(/Someone else changed these settings/)).not.toBeInTheDocument()
          expect(screen.queryByRole('alert')).not.toBeInTheDocument()
          expect(mockToast).not.toHaveBeenCalled()
        })

        it('renders the value found as text', async () => {
          withExtraConfig({ defaultValue: '', saved: 'mine' })
          const { userEvent } = renderPage()
          const extraConfig = () => within(editingRow(EXTRA_CONFIG)).getByRole('textbox')
          await userEvent.type(extraConfig(), '-too')
          await userEvent.click(saveButton())

          conflict([{ key: EXTRA_CONFIG, current_value: '<b>theirs</b>', changed_at: null, origin: 'API' }])

          expect(within(editingRow(EXTRA_CONFIG)).getByText('Changed to <b>theirs</b> by the API.')).toBeInTheDocument()
          expect(editingRow(EXTRA_CONFIG).querySelector('b')).toBeNull()
        })

        it('with Keep mine, keeps the change and sends the value found as the one it started from', async () => {
          const { userEvent } = renderPage()
          await editTimeoutAndSave(userEvent)
          conflict([timeoutConflict()])

          await userEvent.click(choice(TIMEOUT, 'Keep mine'))

          expect(screen.queryByText(TIMEOUT_CHANGED)).not.toBeInTheDocument()
          expect(timeoutInput()).not.toHaveAttribute('aria-invalid')
          expect(timeoutInput()).toHaveValue('90')
          expect(timeoutInput()).toHaveFocus()
          expectFocusOnPage()
          expect(within(editingRow(TIMEOUT)).getByText('Unsaved')).toBeInTheDocument()
          expect(pageStatus()).toHaveTextContent(`${label(TIMEOUT)}: your change is kept, unsaved`)
          expect(bar()).toHaveTextContent('1 unsaved change')

          await userEvent.click(saveButton())

          expect(sentRequests()[1]).toMatchObject({
            patchRequest: { changes: { [TIMEOUT]: 90 }, expected: { [TIMEOUT]: 75 } },
          })
        })

        it('with Use theirs, drops the change and shows the value found once it is fetched again', async () => {
          const { userEvent } = renderWithProviders(<PageWithRerender />)
          await editTimeoutAndSave(userEvent)
          conflict([timeoutConflict()])
          mockUseClusterAdvancedSettings.mockReturnValue(query({ data: { ...EDITING_VALUES, [TIMEOUT]: 75 } }))
          await rerender(userEvent)

          await userEvent.click(choice(TIMEOUT, 'Use theirs'))

          expect(screen.queryByText(TIMEOUT_CHANGED)).not.toBeInTheDocument()
          expect(screen.queryByText('Unsaved')).not.toBeInTheDocument()
          expect(timeoutInput()).toHaveValue('75')
          expect(timeoutInput()).toHaveFocus()
          expectFocusOnPage()
          expect(pageStatus()).toHaveTextContent(`${label(TIMEOUT)}: back to 75`)
          await waitFor(() => expect(bar()).not.toBeInTheDocument())
          expect(mockMutate).toHaveBeenCalledTimes(1)
        })

        describe("with Use theirs while the 409's refetch is on its way", () => {
          type Ids = { organizationId: string; clusterId: string }
          const valuesKey = (ids: Ids) => queries.clusters.advancedSettings(ids).queryKey
          let client: QueryClient
          let answerFetch: ((values: Record<string, unknown>) => void)[]
          let failFetch: ((error: Error) => void)[]

          beforeEach(() => {
            answerFetch = []
            failFetch = []
            mockUseClusterAdvancedSettings.mockImplementation(function useValues(ids: Ids) {
              client = useQueryClient()
              return useQuery({
                queryKey: valuesKey(ids),
                queryFn: () =>
                  new Promise<Record<string, unknown>>((resolve, reject) => {
                    answerFetch.push(resolve)
                    failFetch.push(reject)
                  }),
              })
            })
          })

          afterEach(() => {
            onlineManager.setOnline(undefined)
          })

          async function saveIntoConflict(userEvent: ReturnType<typeof renderPage>['userEvent']) {
            act(() => answerFetch[0](EDITING_VALUES))
            await screen.findByRole('textbox', { name: label(TIMEOUT) })
            await editTimeoutAndSave(userEvent)
            act(() => {
              // What the mutation hook does on a 409.
              client.invalidateQueries({ queryKey: valuesKey(sentRequests()[0]) })
            })
            conflict([timeoutConflict()])
          }

          it('shows their value for each setting answered with Use theirs', async () => {
            const { userEvent } = renderPage()
            act(() => answerFetch[0](EDITING_VALUES))
            await screen.findByRole('textbox', { name: label(TIMEOUT) })
            await editTwoSettings(userEvent)
            await userEvent.click(saveButton())
            act(() => {
              client.invalidateQueries({ queryKey: valuesKey(sentRequests()[0]) })
            })
            conflict([
              timeoutConflict(),
              { key: POLICY_EVENT_LOGS, current_value: 'true', changed_at: null, origin: 'CLI' },
            ])

            await userEvent.click(choice(TIMEOUT, 'Use theirs'))
            await userEvent.click(choice(POLICY_EVENT_LOGS, 'Use theirs'))

            expect(client.getQueryData(valuesKey(sentRequests()[0]))).toEqual({
              ...EDITING_VALUES,
              [TIMEOUT]: 75,
              [POLICY_EVENT_LOGS]: 'true',
            })
            expect(timeoutInput()).toHaveValue('75')
            expect(switchOf(POLICY_EVENT_LOGS)).toBeChecked()
          })

          it('shows their value when the refetch failed', async () => {
            const { userEvent } = renderPage()
            await saveIntoConflict(userEvent)
            act(() => failFetch[1](new Error('offline')))
            await waitFor(() => expect(client.getQueryState(valuesKey(sentRequests()[0]))?.status).toBe('error'))

            await userEvent.click(choice(TIMEOUT, 'Use theirs'))

            expect(timeoutInput()).toHaveValue('75')
            expect(pageStatus()).toHaveTextContent(`${label(TIMEOUT)}: back to 75`)
            expect(screen.queryByText('Unsaved')).not.toBeInTheDocument()
          })

          it('shows their value while the refetch waits for the network, then the value it brings', async () => {
            const { userEvent } = renderPage()
            act(() => answerFetch[0](EDITING_VALUES))
            await screen.findByRole('textbox', { name: label(TIMEOUT) })
            await editTimeoutAndSave(userEvent)
            act(() => {
              onlineManager.setOnline(false)
              client.invalidateQueries({ queryKey: valuesKey(sentRequests()[0]) })
            })
            conflict([timeoutConflict()])
            expect(client.getQueryState(valuesKey(sentRequests()[0]))?.fetchStatus).toBe('paused')

            await userEvent.click(choice(TIMEOUT, 'Use theirs'))

            expect(timeoutInput()).toHaveValue('75')
            expect(pageStatus()).toHaveTextContent(`${label(TIMEOUT)}: back to 75`)

            act(() => onlineManager.setOnline(true))
            await waitFor(() => expect(answerFetch).toHaveLength(2))
            act(() => answerFetch[1]({ ...EDITING_VALUES, [TIMEOUT]: 80 }))

            await waitFor(() => expect(timeoutInput()).toHaveValue('80'))
            expect(screen.queryByText('Unsaved')).not.toBeInTheDocument()
          })

          it('shows their value at once, then the value the refetch brings', async () => {
            const { userEvent } = renderPage()
            act(() => answerFetch[0](EDITING_VALUES))
            await screen.findByRole('textbox', { name: label(TIMEOUT) })
            await editTimeoutAndSave(userEvent)
            act(() => {
              // What the mutation hook does on a 409.
              client.invalidateQueries({ queryKey: valuesKey(sentRequests()[0]) })
            })
            conflict([timeoutConflict()])
            expect(answerFetch).toHaveLength(2)

            await userEvent.click(choice(TIMEOUT, 'Use theirs'))

            expect(timeoutInput()).toHaveValue('75')
            expect(screen.queryByText('Unsaved')).not.toBeInTheDocument()
            expect(client.getQueryData(valuesKey(sentRequests()[0]))).toEqual({ ...EDITING_VALUES, [TIMEOUT]: 75 })

            act(() => answerFetch[1]({ ...EDITING_VALUES, [TIMEOUT]: 80 }))

            await waitFor(() => expect(timeoutInput()).toHaveValue('80'))
            expect(screen.queryByText('Unsaved')).not.toBeInTheDocument()
          })

          it('keeps the value the refetch brought when it landed first', async () => {
            const { userEvent } = renderPage()
            act(() => answerFetch[0](EDITING_VALUES))
            await screen.findByRole('textbox', { name: label(TIMEOUT) })
            await editTimeoutAndSave(userEvent)
            act(() => {
              client.invalidateQueries({ queryKey: valuesKey(sentRequests()[0]) })
            })
            conflict([timeoutConflict()])
            const refetched = { ...EDITING_VALUES, [TIMEOUT]: 80 }
            act(() => answerFetch[1](refetched))
            await waitFor(() => expect(client.getQueryState(valuesKey(sentRequests()[0]))?.fetchStatus).toBe('idle'))

            await userEvent.click(choice(TIMEOUT, 'Use theirs'))

            expect(timeoutInput()).toHaveValue('80')
            expect(screen.queryByText('Unsaved')).not.toBeInTheDocument()
            expect(client.getQueryData(valuesKey(sentRequests()[0]))).toEqual(refetched)
          })
        })

        it('with Use theirs on a value found on several lines, which has no field, focuses the next setting with one', async () => {
          withExtraConfig({ defaultValue: '', saved: 'mine' })
          const { userEvent } = renderWithProviders(<PageWithRerender />)
          await userEvent.type(within(editingRow(EXTRA_CONFIG)).getByRole('textbox'), '-too')
          await userEvent.click(saveButton())
          conflict([{ key: EXTRA_CONFIG, current_value: 'one\ntwo', changed_at: null, origin: 'GIT' }])
          expect(within(editingRow(EXTRA_CONFIG)).getByText('Changed to 2 lines by Git.')).toBeInTheDocument()
          mockUseClusterAdvancedSettings.mockReturnValue(
            query({ data: { ...EDITING_VALUES, [EXTRA_CONFIG]: 'one\ntwo' } })
          )
          await rerender(userEvent)

          await userEvent.click(choice(EXTRA_CONFIG, 'Use theirs'))

          expect(within(editingRow(EXTRA_CONFIG)).queryByRole('textbox')).not.toBeInTheDocument()
          expect(switchOf(POLICY_EVENT_LOGS)).toHaveFocus()
          expectFocusOnPage()
        })

        it('sends nothing until each conflict is answered, and scrolls to the first one left', async () => {
          const { userEvent } = renderPage()
          await editTwoSettings(userEvent)
          await userEvent.click(saveButton())
          conflict([timeoutConflict(), policyConflict])

          await userEvent.click(choice(TIMEOUT, 'Keep mine'))
          expect(bar()).toHaveTextContent('1 setting to fix')
          const scrolled = jest.fn()
          switchOf(POLICY_EVENT_LOGS).scrollIntoView = scrolled
          await userEvent.click(saveButton())
          await userEvent.keyboard('{Control>}s{/Control}')

          expect(mockMutate).toHaveBeenCalledTimes(1)
          expect(switchOf(POLICY_EVENT_LOGS)).toHaveFocus()
          expect(scrolled).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' })

          await userEvent.click(choice(POLICY_EVENT_LOGS, 'Use theirs'))
          await userEvent.click(saveButton())

          expect(sentRequests()[1]).toMatchObject({
            patchRequest: { changes: { [TIMEOUT]: 90 }, expected: { [TIMEOUT]: 75 } },
          })
        })

        it('counts a new edit as an answer, which keeps the value it started from', async () => {
          const { userEvent } = renderPage()
          await editTimeoutAndSave(userEvent)
          conflict([timeoutConflict()])

          await userEvent.clear(timeoutInput())
          await userEvent.type(timeoutInput(), '95')

          expect(screen.queryByText(TIMEOUT_CHANGED)).not.toBeInTheDocument()
          await userEvent.click(saveButton())
          expect(sentRequests()[1]).toMatchObject({
            patchRequest: { changes: { [TIMEOUT]: 95 }, expected: { [TIMEOUT]: 60 } },
          })
        })

        it('counts a common value picked as a new edit, as for a typed one', async () => {
          withCommonTimeouts()
          const { userEvent } = renderPage()
          await userEvent.clear(timeoutCombobox())
          await userEvent.type(timeoutCombobox(), '90')
          await userEvent.click(saveButton())
          conflict([timeoutConflict()])
          expect(within(editingRow(TIMEOUT)).getByText(TIMEOUT_CHANGED)).toBeInTheDocument()

          await pickCommonTimeout(userEvent, /^120/)

          expect(timeoutCombobox()).toHaveValue('120')
          expect(screen.queryByText(TIMEOUT_CHANGED)).not.toBeInTheDocument()
          expect(within(editingRow(TIMEOUT)).queryByRole('button', { name: 'Keep mine' })).not.toBeInTheDocument()
          expect(timeoutCombobox()).not.toHaveAttribute('aria-invalid')
          expect(within(editingRow(TIMEOUT)).getByText('Unsaved')).toBeInTheDocument()
          await userEvent.click(saveButton())
          expect(sentRequests()[1]).toMatchObject({
            patchRequest: { changes: { [TIMEOUT]: 120 }, expected: { [TIMEOUT]: 60 } },
          })
        })

        it('ignores a conflict on a setting the save did not send', async () => {
          const { userEvent } = renderPage()
          await editTimeoutAndSave(userEvent)

          conflict([{ key: PROXY_BUFFERING, current_value: 'on', changed_at: null, origin: 'CLI' }, timeoutConflict()])

          expect(screen.queryByText(/by the Qovery CLI/)).not.toBeInTheDocument()
          expect(
            within(editingRow(PROXY_BUFFERING)).queryByRole('button', { name: 'Keep mine' })
          ).not.toBeInTheDocument()
          expect(bar()).toHaveTextContent('1 setting to fix')
        })

        it('shows a conflict as a warning, not as a refused value, still tied to its field', async () => {
          const { userEvent } = renderPage()
          await editTwoSettings(userEvent)
          await userEvent.click(saveButton())

          conflict([timeoutConflict(), policyConflict])

          for (const [key, text, field] of [
            [TIMEOUT, TIMEOUT_CHANGED, timeoutInput()],
            [POLICY_EVENT_LOGS, POLICY_CHANGED, switchOf(POLICY_EVENT_LOGS)],
          ] as const) {
            const line = within(editingRow(key)).getByText(text).closest('p') as HTMLElement
            expect(line).toHaveClass('text-warning')
            expect(line).not.toHaveClass('text-negative')
            expect(line.querySelector('.fa-triangle-exclamation')).not.toBeNull()
            expect(line.id).not.toBe('')
            expect(field.getAttribute('aria-describedby')?.split(' ')).toContain(line.id)
            expect(field).toHaveAttribute('aria-invalid', 'true')
          }
          expect(timeoutInput().closest('[data-testid="input"]')).not.toHaveClass('input--error')
        })

        it('announces only the conflicts still shown when a change was edited again during the save', async () => {
          const { userEvent } = renderPage()
          await editTwoSettings(userEvent)
          await userEvent.click(saveButton())
          await userEvent.type(timeoutInput(), '5')

          conflict([timeoutConflict(), policyConflict])

          expect(screen.queryByText(TIMEOUT_CHANGED)).not.toBeInTheDocument()
          expect(bar()).toHaveTextContent('1 setting to fix')
          expect(pageStatus()).toHaveTextContent(/^1 setting to fix$/)
        })

        describe('on settings named like Object.prototype members', () => {
          const PROTOTYPE_NAMES = ['__proto__', 'toString', 'constructor']

          beforeEach(() => {
            mockUseClusterAdvancedSettingsDefinitions.mockReturnValue(
              query({
                data: {
                  ...EDITING_DEFINITIONS,
                  settings: [
                    ...(EDITING_DEFINITIONS.settings ?? []),
                    ...PROTOTYPE_NAMES.map((key, index) => toggle(key, { position: 10 + index, default: false })),
                  ],
                },
              })
            )
            mockUseClusterAdvancedSettings.mockReturnValue(
              query({ data: { ...EDITING_VALUES, ...Object.fromEntries(PROTOTYPE_NAMES.map((key) => [key, false])) } })
            )
          })

          const expectNoConflict = (key: string) => {
            expect(within(editingRow(key)).queryByRole('button', { name: 'Keep mine' })).not.toBeInTheDocument()
            expect(within(editingRow(key)).queryByRole('button', { name: 'Use theirs' })).not.toBeInTheDocument()
            expect(within(editingRow(key)).queryByText(/^Changed to/)).not.toBeInTheDocument()
            expect(switchOf(key)).not.toHaveAttribute('aria-invalid')
          }

          it('shows no conflict on toString or constructor, with no 409 open or with one on another setting', async () => {
            const { userEvent } = renderPage()
            expectNoConflict('toString')
            expectNoConflict('constructor')

            await editTimeoutAndSave(userEvent)
            conflict([timeoutConflict()])

            expectNoConflict('toString')
            expectNoConflict('constructor')
            expect(bar()).toHaveTextContent('1 setting to fix')
          })

          it('shows the conflict on __proto__ it sent, and Keep mine resends it with the value found', async () => {
            const { userEvent } = renderPage()
            await userEvent.click(switchOf('__proto__'))
            await userEvent.click(saveButton())
            expect(Object.entries(sentRequests()[0].patchRequest.changes)).toEqual([['__proto__', true]])
            expect(Object.entries(sentRequests()[0].patchRequest.expected)).toEqual([['__proto__', false]])

            conflict([{ key: '__proto__', current_value: null, changed_at: null, origin: 'CLI' }])

            expect(
              within(editingRow('__proto__')).getByText('Changed to Not set by the Qovery CLI.')
            ).toBeInTheDocument()
            expect(bar()).toHaveTextContent('1 setting to fix')
            await userEvent.click(choice('__proto__', 'Keep mine'))
            await userEvent.click(saveButton())

            expect(Object.entries(sentRequests()[1].patchRequest.changes)).toEqual([['__proto__', true]])
            expect(Object.entries(sentRequests()[1].patchRequest.expected)).toEqual([['__proto__', null]])
          })
        })

        it('clears the conflicts on Discard', async () => {
          const { userEvent } = renderPage()
          await editTimeoutAndSave(userEvent)
          conflict([timeoutConflict()])

          await userEvent.click(screen.getByRole('button', { name: 'Discard' }))
          await editTimeoutAndSave(userEvent)

          expect(screen.queryByText(TIMEOUT_CHANGED)).not.toBeInTheDocument()
          expect(mockMutate).toHaveBeenCalledTimes(2)
        })

        it('clears the conflicts on another cluster: nothing of them comes back on the way back', async () => {
          const { userEvent } = renderWithProviders(<PageWithRerender />)
          await editTimeoutAndSave(userEvent)
          conflict([timeoutConflict()])

          mockClusterId = 'other-cluster-id'
          await rerender(userEvent)
          expect(screen.queryByText(TIMEOUT_CHANGED)).not.toBeInTheDocument()
          expect(screen.queryByRole('button', { name: 'Use theirs' })).not.toBeInTheDocument()
          mockClusterId = 'cluster-id'
          await rerender(userEvent)
          await editTimeoutAndSave(userEvent)

          expect(screen.queryByText(TIMEOUT_CHANGED)).not.toBeInTheDocument()
          expect(sentRequests()[1]).toMatchObject({ patchRequest: { expected: { [TIMEOUT]: 60 } } })
        })

        it('neither shows nor announces a conflict that comes after a switch to another cluster', async () => {
          const { userEvent } = renderWithProviders(<PageWithRerender />)
          await editTimeoutAndSave(userEvent)
          mockClusterId = 'other-cluster-id'
          await rerender(userEvent)
          await userEvent.click(switchOf(POLICY_EVENT_LOGS))

          conflict([timeoutConflict()])

          expect(screen.queryByText(TIMEOUT_CHANGED)).not.toBeInTheDocument()
          expect(pageStatus()).not.toHaveTextContent('to fix')
          expect(bar()).toHaveTextContent('1 unsaved change')
          expect(mockToast).not.toHaveBeenCalled()
        })
      })

      describe('a background refresh', () => {
        it('never moves a change or the value it started from, and a setting changed elsewhere shows after the 200', async () => {
          const { userEvent } = renderWithProviders(<PageWithRerender />)
          await userEvent.clear(timeoutInput())
          await userEvent.type(timeoutInput(), '90')

          mockUseClusterAdvancedSettings.mockReturnValue(
            query({ data: { ...EDITING_VALUES, [TIMEOUT]: 75, [DEFAULT_BACKEND]: false } })
          )
          await userEvent.click(screen.getByRole('button', { name: 'Re-render' }))

          expect(timeoutInput()).toHaveValue('90')
          expect(within(editingRow(TIMEOUT)).getByText('Unsaved')).toBeInTheDocument()
          expect(switchOf(DEFAULT_BACKEND)).not.toBeChecked()

          await userEvent.click(saveButton())
          expect(sentRequests()).toEqual([
            expect.objectContaining({ patchRequest: { changes: { [TIMEOUT]: 90 }, expected: { [TIMEOUT]: 60 } } }),
          ])

          const stored = { ...EDITING_VALUES, [TIMEOUT]: 90, [DEFAULT_BACKEND]: null, [API_GATEWAY]: true }
          mockUseClusterAdvancedSettings.mockReturnValue(query({ data: stored }))
          act(() => {
            callbacksOf().onSuccess(stored)
            callbacksOf().onSettled()
          })

          expect(screen.queryByText('Unsaved')).not.toBeInTheDocument()
          expect(timeoutInput()).toHaveValue('90')
          expect(switchOf(API_GATEWAY)).toBeChecked()
        })
      })

      describe('Ctrl/Cmd+S', () => {
        it.each([
          ['Ctrl+S', '{Control>}s{/Control}'],
          ['Cmd+S', '{Meta>}s{/Meta}'],
        ])('%s saves, in place of the browser', async (_, keys) => {
          const { userEvent } = renderPage()
          await userEvent.click(switchOf(POLICY_EVENT_LOGS))
          const prevented: boolean[] = []
          const onKeyDown = (event: KeyboardEvent) => event.key === 's' && prevented.push(event.defaultPrevented)
          window.addEventListener('keydown', onKeyDown)

          await userEvent.keyboard(keys)
          window.removeEventListener('keydown', onKeyDown)

          expect(mockMutate).toHaveBeenCalledTimes(1)
          expect(prevented).toEqual([true])
        })

        it.each([
          ['Ctrl+S', '{Control>}s{/Control}'],
          ['Cmd+S', '{Meta>}s{/Meta}'],
        ])('%s saves with the Common values menu open, in place of the browser', async (_, keys) => {
          withCommonTimeouts()
          const { userEvent } = renderPage()
          await userEvent.click(switchOf(POLICY_EVENT_LOGS))
          await userEvent.click(timeoutCombobox())
          await userEvent.keyboard('{ArrowDown}')
          expect(screen.getByRole('listbox')).toBeInTheDocument()
          expect(timeoutCombobox()).toHaveFocus()
          const prevented: boolean[] = []
          const onKeyDown = (event: KeyboardEvent) => event.key === 's' && prevented.push(event.defaultPrevented)
          window.addEventListener('keydown', onKeyDown)

          await userEvent.keyboard(keys)
          window.removeEventListener('keydown', onKeyDown)

          expect(mockMutate).toHaveBeenCalledTimes(1)
          expect(sentRequests()[0].patchRequest.changes).toEqual({ [POLICY_EVENT_LOGS]: 'true' })
          expect(prevented).toEqual([true])
          expect(timeoutCombobox()).toHaveValue('60')
          expect(timeoutCombobox()).toHaveAttribute('aria-expanded', 'false')
          expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
        })

        it('ignores a held key repeating', async () => {
          const { userEvent } = renderPage()
          await userEvent.click(switchOf(POLICY_EVENT_LOGS))

          await userEvent.keyboard('{Control>}{s>3/}{/Control}')
          act(() => callbacksOf().onSettled())

          expect(mockMutate).toHaveBeenCalledTimes(1)
        })

        it('does nothing under an open modal', async () => {
          const { userEvent } = renderPage()
          await userEvent.click(switchOf(POLICY_EVENT_LOGS))
          const modal = document.body.appendChild(document.createElement('div'))
          modal.setAttribute('role', 'dialog')

          await userEvent.keyboard('{Control>}s{/Control}')
          modal.remove()

          expect(mockMutate).not.toHaveBeenCalled()
        })

        it('does nothing without a change', async () => {
          const { userEvent } = renderPage()

          await userEvent.keyboard('{Control>}s{/Control}')

          expect(mockMutate).not.toHaveBeenCalled()
        })

        it.each([
          ['Ctrl+S', '{Control>}s{/Control}'],
          ['Cmd+S', '{Meta>}s{/Meta}'],
        ])('%s shows the error of a field it finds invalid while the field keeps focus', async (_, keys) => {
          const { userEvent } = renderPage()
          await userEvent.clear(timeoutInput())
          await userEvent.type(timeoutInput(), 'abc')

          await userEvent.keyboard(keys)

          expect(mockMutate).not.toHaveBeenCalled()
          expect(timeoutInput()).toHaveFocus()
          expect(within(editingRow(TIMEOUT)).getByText('Enter a number.')).toHaveClass('text-negative')
          expect(timeoutInput()).toHaveAttribute('aria-invalid', 'true')
        })
      })

      describe('leave warning', () => {
        it('is off without a change', () => {
          renderPage()

          expect(blocker()).toMatchObject({ disabled: true, enableBeforeUnload: false })
        })

        it('asks before another route or another cluster, with the before-unload warning on', async () => {
          const confirm = jest.spyOn(window, 'confirm')
          const { userEvent } = renderPage()
          await userEvent.click(switchOf(POLICY_EVENT_LOGS))

          expect(blocker()).toMatchObject({ disabled: false, enableBeforeUnload: true })
          const overview = {
            next: { routeId: '/_authenticated/organization/$organizationId/cluster/$clusterId/overview', params: {} },
          }
          confirm.mockReturnValueOnce(false)
          expect(blocker().shouldBlockFn(overview)).toBe(true)
          confirm.mockReturnValueOnce(true)
          expect(blocker().shouldBlockFn(overview)).toBe(false)
          confirm.mockReturnValueOnce(false)
          const otherCluster = { next: { routeId: ROUTE_ID, params: { clusterId: 'other-cluster-id' } } }
          expect(blocker().shouldBlockFn(otherCluster)).toBe(true)
          expect(confirm).toHaveBeenLastCalledWith(LEAVE_MESSAGE)
          confirm.mockRestore()
        })

        it('lets a category tab or the same cluster through without asking', async () => {
          const confirm = jest.spyOn(window, 'confirm')
          const { userEvent } = renderPage()
          await userEvent.click(switchOf(POLICY_EVENT_LOGS))

          await userEvent.click(screen.getByRole('link', { name: /^Traffic/ }))
          const sameCluster = { next: { routeId: ROUTE_ID, params: { clusterId: 'cluster-id' } } }

          expect(blocker().shouldBlockFn(sameCluster)).toBe(false)
          expect(confirm).not.toHaveBeenCalled()
          expect(within(editingRow(POLICY_EVENT_LOGS)).getByText('Unsaved')).toBeInTheDocument()
          confirm.mockRestore()
        })

        it('is off again once the changes are saved', async () => {
          const { userEvent } = renderPage()
          await userEvent.click(switchOf(POLICY_EVENT_LOGS))
          await userEvent.click(saveButton())

          act(() => succeed())

          expect(blocker()).toMatchObject({ disabled: true, enableBeforeUnload: false })
        })
      })
    })
  })

  describe('pairs', () => {
    const minInput = () => screen.getByRole('combobox', { name: 'Minimum gateway instances' })
    const maxInput = () => screen.getByRole('textbox', { name: 'Maximum gateway instances' })
    const rowWith = (input: HTMLElement) => within(input.closest('li') as HTMLElement)
    const ABOVE_MAX = 'Must not be above the maximum (25).'
    const BELOW_MIN = 'Must not be below the minimum (30).'

    function withValues(values: Record<string, number>) {
      mockUseClusterAdvancedSettings.mockReturnValue(query({ data: values }))
    }

    beforeEach(() => {
      mockUseClusterAdvancedSettingsDefinitions.mockReturnValue(
        query({ data: { categories: DEFINITIONS.categories, settings: [MIN_INSTANCES, MAX_INSTANCES] } })
      )
      mockUseClusterAdvancedSettingsContext.mockReturnValue(query({ data: { settings: [] } }))
    })

    afterEach(() => {
      jest.useRealTimers()
    })

    it('shows a stored violation on both rows on load, and clears both once either is fixed', async () => {
      withValues({ [MIN_INSTANCES.key]: 30, [MAX_INSTANCES.key]: 25 })
      const { userEvent } = renderPage()

      expect(rowWith(minInput()).getByText(ABOVE_MAX)).toHaveClass('text-negative')
      expect(minInput()).toHaveAttribute('aria-invalid', 'true')
      expect(minInput()).toHaveAccessibleDescription(ABOVE_MAX)
      expect(rowWith(maxInput()).getByText(BELOW_MIN)).toHaveClass('text-negative')
      expect(maxInput()).toHaveAccessibleDescription(BELOW_MIN)

      await userEvent.clear(maxInput())
      await userEvent.type(maxInput(), '40')

      expect(screen.queryByText(/^Must not be/)).not.toBeInTheDocument()
      expect(minInput()).not.toHaveAttribute('aria-invalid')
      expect(maxInput()).not.toHaveAttribute('aria-invalid')
    })

    it('keeps a stored violation on both rows while a keystroke keeps it violated', async () => {
      withValues({ [MIN_INSTANCES.key]: 30, [MAX_INSTANCES.key]: 25 })
      const { userEvent } = renderPage()

      await userEvent.type(minInput(), '5')

      expect(minInput()).toHaveValue('305')
      expect(rowWith(minInput()).getByText(ABOVE_MAX)).toBeInTheDocument()
      expect(minInput()).toHaveAttribute('aria-invalid', 'true')
      expect(rowWith(maxInput()).getByText('Must not be below the minimum (305).')).toBeInTheDocument()
      expect(maxInput()).toHaveAttribute('aria-invalid', 'true')
    })

    it('waits 500 ms when a fixed stored violation is typed back into a violation', async () => {
      jest.useFakeTimers()
      withValues({ [MIN_INSTANCES.key]: 30, [MAX_INSTANCES.key]: 25 })
      const { userEvent } = renderPage()

      await userEvent.type(maxInput(), '40', { initialSelectionStart: 0, initialSelectionEnd: 2 })
      await userEvent.tab()
      await userEvent.type(maxInput(), '{Backspace}')
      act(() => jest.advanceTimersByTime(REVEAL_DELAY_MS - 1))

      expect(maxInput()).toHaveValue('4')
      expect(screen.queryByText(/^Must not be/)).not.toBeInTheDocument()

      act(() => jest.advanceTimersByTime(1))

      expect(rowWith(minInput()).getByText('Must not be above the maximum (4).')).toBeInTheDocument()
      expect(rowWith(maxInput()).getByText(BELOW_MIN)).toBeInTheDocument()
    })

    it('shows the error on both rows once the edited field is left', async () => {
      withValues({ [MIN_INSTANCES.key]: 30, [MAX_INSTANCES.key]: 40 })
      const { userEvent } = renderPage()

      await userEvent.clear(maxInput())
      await userEvent.type(maxInput(), '25')

      expect(screen.queryByText(/^Must not be/)).not.toBeInTheDocument()

      await userEvent.tab()

      expect(rowWith(minInput()).getByText(ABOVE_MAX)).toBeInTheDocument()
      expect(rowWith(maxInput()).getByText(BELOW_MIN)).toBeInTheDocument()
      expect(minInput()).toHaveAttribute('aria-invalid', 'true')
    })

    it('shows the error on both rows 500 ms after the last keystroke', async () => {
      jest.useFakeTimers()
      withValues({ [MIN_INSTANCES.key]: 3, [MAX_INSTANCES.key]: 25 })
      const { userEvent } = renderPage()

      await userEvent.clear(minInput())
      await userEvent.type(minInput(), '30')
      act(() => jest.advanceTimersByTime(REVEAL_DELAY_MS - 1))

      expect(screen.queryByText(ABOVE_MAX)).not.toBeInTheDocument()

      act(() => jest.advanceTimersByTime(1))

      expect(rowWith(minInput()).getByText(ABOVE_MAX)).toBeInTheDocument()
      expect(rowWith(maxInput()).getByText(BELOW_MIN)).toBeInTheDocument()
    })

    it('waits 500 ms when a left field that kept the pair valid is typed into a violation', async () => {
      jest.useFakeTimers()
      withValues({ [MIN_INSTANCES.key]: 3, [MAX_INSTANCES.key]: 25 })
      const { userEvent } = renderPage()

      await userEvent.type(maxInput(), '30', { initialSelectionStart: 0, initialSelectionEnd: 2 })
      await userEvent.tab()
      await userEvent.type(maxInput(), '2', { initialSelectionStart: 0, initialSelectionEnd: 2 })
      act(() => jest.advanceTimersByTime(REVEAL_DELAY_MS - 1))

      expect(screen.queryByText(/^Must not be/)).not.toBeInTheDocument()

      act(() => jest.advanceTimersByTime(1))

      expect(rowWith(minInput()).getByText('Must not be above the maximum (2).')).toBeInTheDocument()
      expect(rowWith(maxInput()).getByText('Must not be below the minimum (3).')).toBeInTheDocument()
    })

    it('waits 500 ms when the partner of a left field that kept the pair valid is typed into a violation', async () => {
      jest.useFakeTimers()
      withValues({ [MIN_INSTANCES.key]: 3, [MAX_INSTANCES.key]: 25 })
      const { userEvent } = renderPage()

      await userEvent.type(minInput(), '10', { initialSelectionStart: 0, initialSelectionEnd: 1 })
      await userEvent.tab()
      await userEvent.type(maxInput(), '5', { initialSelectionStart: 0, initialSelectionEnd: 2 })
      act(() => jest.advanceTimersByTime(REVEAL_DELAY_MS - 1))

      expect(screen.queryByText(/^Must not be/)).not.toBeInTheDocument()

      act(() => jest.advanceTimersByTime(1))

      expect(rowWith(minInput()).getByText('Must not be above the maximum (5).')).toBeInTheDocument()
      expect(rowWith(maxInput()).getByText('Must not be below the minimum (10).')).toBeInTheDocument()
    })

    it('shows the error on both rows on Ctrl+S while the edited field keeps focus', async () => {
      withValues({ [MIN_INSTANCES.key]: 3, [MAX_INSTANCES.key]: 25 })
      const { userEvent } = renderPage()
      await userEvent.type(minInput(), '30', { initialSelectionStart: 0, initialSelectionEnd: 1 })

      await userEvent.keyboard('{Control>}s{/Control}')

      expect(mockMutate).not.toHaveBeenCalled()
      expect(minInput()).toHaveFocus()
      expect(rowWith(minInput()).getByText(ABOVE_MAX)).toHaveClass('text-negative')
      expect(rowWith(maxInput()).getByText(BELOW_MIN)).toHaveClass('text-negative')
      expect(minInput()).toHaveAttribute('aria-invalid', 'true')
      expect(maxInput()).toHaveAttribute('aria-invalid', 'true')
    })

    it.each([
      ['Ctrl+S', '{Control>}s{/Control}'],
      ['Cmd+S', '{Meta>}s{/Meta}'],
    ])('shows the error on both rows on %s with the Common values menu open', async (_, keys) => {
      withValues({ [MIN_INSTANCES.key]: 3, [MAX_INSTANCES.key]: 25 })
      const { userEvent } = renderPage()
      await userEvent.type(minInput(), '30', { initialSelectionStart: 0, initialSelectionEnd: 1 })
      await userEvent.keyboard('{ArrowDown}')
      expect(minInput()).toHaveAttribute('aria-expanded', 'true')

      await userEvent.keyboard(keys)

      expect(mockMutate).not.toHaveBeenCalled()
      expect(minInput()).toHaveFocus()
      expect(minInput()).toHaveValue('30')
      expect(minInput()).toHaveAttribute('aria-expanded', 'false')
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
      expect(rowWith(minInput()).getByText(ABOVE_MAX)).toHaveClass('text-negative')
      expect(rowWith(maxInput()).getByText(BELOW_MIN)).toHaveClass('text-negative')
      expect(minInput()).toHaveAttribute('aria-invalid', 'true')
      expect(maxInput()).toHaveAttribute('aria-invalid', 'true')
    })

    it('sends nothing while a stored violation shows, focuses its first row, and sends once it is fixed', async () => {
      mockUseClusterAdvancedSettingsDefinitions.mockReturnValue(
        query({ data: { categories: DEFINITIONS.categories, settings: [MIN_INSTANCES, MAX_INSTANCES, CPU_THRESHOLD] } })
      )
      mockUseClusterAdvancedSettings.mockReturnValue(
        query({ data: { [MIN_INSTANCES.key]: 30, [MAX_INSTANCES.key]: 25, [CPU_THRESHOLD.key]: 0.5 } })
      )
      const { userEvent } = renderPage()
      const cpuInput = screen.getByRole('textbox', { name: 'Scale on CPU above' })
      await userEvent.clear(cpuInput)
      await userEvent.type(cpuInput, '80')

      await userEvent.click(screen.getByRole('button', { name: 'Save' }))

      expect(mockMutate).not.toHaveBeenCalled()
      expect(minInput()).toHaveFocus()
      expect(screen.getByTestId('sticky-action-form-toaster')).toHaveTextContent('1 unsaved change')

      await userEvent.type(maxInput(), '40', { initialSelectionStart: 0, initialSelectionEnd: 2 })
      await userEvent.click(screen.getByRole('button', { name: 'Save' }))

      expect(mockMutate.mock.calls.map(([variables]) => variables.patchRequest)).toEqual([
        {
          changes: { [CPU_THRESHOLD.key]: 0.8, [MAX_INSTANCES.key]: 40 },
          expected: { [CPU_THRESHOLD.key]: 0.5, [MAX_INSTANCES.key]: 25 },
        },
      ])
    })

    describe('next to what the save answered', () => {
      // Popular shows from three ranked settings on.
      const POPULAR = [MIN_INSTANCES, MAX_INSTANCES, CPU_THRESHOLD].map((setting, index) => ({
        ...setting,
        popular_rank: index + 1,
      }))
      const popularMinInput = () =>
        within(screen.getByRole('region', { name: 'Popular' })).getByRole('combobox', {
          name: /^Minimum gateway instances, in /,
        })

      beforeEach(() => {
        mockUseClusterAdvancedSettingsDefinitions.mockReturnValue(
          query({ data: { categories: DEFINITIONS.categories, settings: POPULAR } })
        )
        withValues({ [MIN_INSTANCES.key]: 3, [MAX_INSTANCES.key]: 25, [CPU_THRESHOLD.key]: 0.5 })
      })

      async function saveMinThenBreakPair(userEvent: ReturnType<typeof renderPage>['userEvent'], answer: unknown) {
        await userEvent.type(minInput(), '10', { initialSelectionStart: 0, initialSelectionEnd: 1 })
        await userEvent.click(screen.getByRole('button', { name: 'Save' }))
        answerSave(answer)
        await userEvent.type(maxInput(), '5', { initialSelectionStart: 0, initialSelectionEnd: 2 })
        await userEvent.tab()
      }

      it('shows the pair error and the refused value under the field, in every copy', async () => {
        const { userEvent } = renderPage()

        await saveMinThenBreakPair(
          userEvent,
          refusal([{ key: MIN_INSTANCES.key, message: 'Minimum refused.', source: 'REQUEST' }])
        )

        for (const field of [popularMinInput(), minInput()]) {
          expect(rowWith(field).getByText('Minimum refused.')).toHaveClass('text-negative')
          expect(rowWith(field).getByText('Must not be above the maximum (5).')).toHaveClass('text-negative')
          expect(field).toHaveAttribute('aria-invalid', 'true')
          expect(field).toHaveAccessibleDescription('Minimum refused. Must not be above the maximum (5).')
        }
        expect(rowWith(maxInput()).getByText('Must not be below the minimum (10).')).toBeInTheDocument()
      })

      it('shows the pair error and the conflict with its choices under the field, in every copy', async () => {
        const { userEvent } = renderPage()

        await saveMinThenBreakPair(
          userEvent,
          conflictOn([{ key: MIN_INSTANCES.key, current_value: 4, changed_at: null, origin: 'TERRAFORM_PROVIDER' }])
        )

        for (const field of [popularMinInput(), minInput()]) {
          expect(rowWith(field).getByText('Must not be above the maximum (5).')).toHaveClass('text-negative')
          expect(rowWith(field).getByText('Changed to 4 by Terraform.').closest('p')).toHaveClass('text-warning')
          expect(rowWith(field).getByRole('button', { name: 'Keep mine' })).toBeInTheDocument()
          expect(rowWith(field).getByRole('button', { name: 'Use theirs' })).toBeInTheDocument()
          expect(field).toHaveAttribute('aria-invalid', 'true')
          expect(field).toHaveAccessibleDescription('Must not be above the maximum (5). Changed to 4 by Terraform.')
        }
      })
    })
  })

  describe('notes', () => {
    const STATIC_IP = 'aws.vpc.enable_static_ip'
    const KARPENTER = 'karpenter.enabled'
    const TIMEOUT = 'envoy.timeout'
    const CUSTOM_VPC = 'aws.vpc.custom_vpc_subnets'
    const LOCKED = 'aws.vpc.cidr'
    const LOCKED_REASON = 'Set when the cluster was created.'
    const TERRAFORM_NOTE =
      'Last set with Terraform. Update your code too, or the next terraform apply reverts this change.'

    const label = (key: string) => `Label of ${key}`
    const needsText = (key: string) => `Needs ${label(key)} turned on. The save is refused until it is.`
    const toggle = (key: string, overrides: Partial<ClusterAdvancedSettingDefinition> = {}) =>
      definition(key, {
        kind: 'TOGGLE',
        stored_as: 'BOOLEAN',
        boolean_texts: null,
        can_be_unset: false,
        default: false,
        ...overrides,
      })
    const requires = (key: string) => [{ key, value: true, scope: 'CLUSTER' }]
    const unmet = (key: string) => ({ key, label: label(key), needed_value: true, scope: 'CLUSTER' })

    const STATIC_IP_DEFINITION = toggle(STATIC_IP, {
      requires: requires(KARPENTER),
      impact: [{ type: 'DOWNTIME', text: 'Nodes restart.' }],
    })
    const KARPENTER_DEFINITION = toggle(KARPENTER, { category: 'security_and_access', topic: 'network_isolation' })
    const LOCKED_DEFINITION = toggle(LOCKED, {
      category: 'security_and_access',
      topic: 'network_isolation',
      position: 2,
    })
    const timeout = (overrides: Partial<ClusterAdvancedSettingDefinition> = {}) =>
      definition(TIMEOUT, {
        position: 2,
        kind: 'NUMBER',
        stored_as: 'NUMBER',
        default: 60,
        can_be_unset: false,
        ...overrides,
      })
    const customVpc = (overrides: Partial<ClusterAdvancedSettingDefinition> = {}) =>
      definition(CUSTOM_VPC, {
        position: 3,
        kind: 'TEXT',
        stored_as: 'TEXT',
        default: '',
        can_be_unset: false,
        ...overrides,
      })

    function renderNotes({
      settings,
      context = [],
      values = {},
      history,
    }: {
      settings: ClusterAdvancedSettingDefinition[]
      context?: AdvancedSettingsContextResponse['settings']
      values?: Record<string, unknown>
      history?: AdvancedSettingsContextResponse['history']
    }) {
      mockUseClusterAdvancedSettingsDefinitions.mockReturnValue(
        query({ data: { categories: DEFINITIONS.categories, settings } })
      )
      mockUseClusterAdvancedSettingsContext.mockReturnValue(query({ data: { history, settings: context } }))
      mockUseClusterAdvancedSettings.mockReturnValue(query({ data: values }))
      return renderPage()
    }

    const rowElement = (key: string) => document.getElementById(`setting-${key}`) as HTMLElement
    const noteTexts = (key: string) =>
      Array.from(rowElement(key).querySelectorAll('[data-accent-color] li > span')).map(
        ({ textContent }) => textContent
      )
    const noteBox = (text: string) => screen.getByText(text).closest('[data-accent-color]')
    const switchOf = (key: string) => screen.getByRole('switch', { name: label(key) })
    const goToSetting = (key: string) => within(rowElement(key)).getByRole('button', { name: 'Go to setting' })
    const HIGHLIGHT_CLASS = 'bg-surface-neutral-subtle'

    async function typeIn(key: string, text: string, userEvent: ReturnType<typeof renderPage>['userEvent']) {
      const input = within(rowElement(key)).getByRole('textbox', { name: label(key) })
      await userEvent.clear(input)
      await userEvent.type(input, text)
    }

    afterEach(() => {
      jest.useRealTimers()
    })

    it('shows no note at all on a cluster at its defaults, only the Locked line', () => {
      renderNotes({
        settings: [STATIC_IP_DEFINITION, KARPENTER_DEFINITION, LOCKED_DEFINITION, timeout(), customVpc()],
        context: [
          { key: LOCKED, editable: false, locked_reason: LOCKED_REASON },
          { key: TIMEOUT, last_change: { changed_at: '2026-01-01T00:00:00Z', origin: TERRAFORM_PROVIDER } },
          { key: STATIC_IP, unmet_requirements: [unmet(KARPENTER)] },
        ],
      })

      expect(document.querySelectorAll('li div[data-accent-color]')).toHaveLength(0)
      expect(within(rowElement(LOCKED)).getByText(LOCKED_REASON)).toHaveClass('text-ssm', 'text-neutral-subtle')
    })

    describe('Set with Terraform', () => {
      const lastChange = (origin: string) => ({ changed_at: '2026-01-01T00:00:00Z', origin })

      it('shows on a draft of a value last set with Terraform, and is gone on Undo', async () => {
        const { userEvent } = renderNotes({
          settings: [timeout()],
          context: [{ key: TIMEOUT, last_change: lastChange(TERRAFORM_PROVIDER) }],
        })
        expect(noteTexts(TIMEOUT)).toEqual([])

        await typeIn(TIMEOUT, '30', userEvent)

        expect(noteTexts(TIMEOUT)).toEqual([TERRAFORM_NOTE])
        expect(noteBox(TERRAFORM_NOTE)).toHaveAttribute('data-accent-color', 'yellow')

        await userEvent.click(within(rowElement(TIMEOUT)).getByRole('button', { name: 'Undo' }))

        expect(noteTexts(TIMEOUT)).toEqual([])
      })

      it.each([
        ['an UNKNOWN origin', { last_change: { changed_at: null, origin: 'UNKNOWN' } }, undefined],
        ['no last change', { last_change: null }, undefined],
        ['a later change from the console', { last_change: lastChange('CONSOLE') }, undefined],
        [
          'history that could not be read',
          { last_change: lastChange(TERRAFORM_PROVIDER) },
          { available: false, window_days: null },
        ],
      ])('says nothing with %s', async (_, entry, history) => {
        const { userEvent } = renderNotes({ settings: [timeout()], context: [{ key: TIMEOUT, ...entry }], history })

        await typeIn(TIMEOUT, '30', userEvent)

        expect(noteTexts(TIMEOUT)).toEqual([])
      })
    })

    it('shows the impacts only with a draft: Pending in yellow, Redeploy and an unknown type in grey', async () => {
      const { userEvent } = renderNotes({
        settings: [
          timeout({
            impact: [
              { type: 'SERVICES_REDEPLOY', text: 'From the API.' },
              { type: 'FUTURE_IMPACT', text: 'Something new happens.' },
              { type: 'PENDING_INSTANCES', text: 'From the API.' },
            ],
          }),
        ],
      })
      expect(noteTexts(TIMEOUT)).toEqual([])

      await typeIn(TIMEOUT, '30', userEvent)

      expect(noteTexts(TIMEOUT)).toEqual([
        'Instances that cannot be placed stay pending.',
        'Services use this value after their next deployment.',
        'Something new happens.',
      ])
      expect(noteBox('Instances that cannot be placed stay pending.')).toHaveAttribute('data-accent-color', 'yellow')
      expect(noteBox('Services use this value after their next deployment.')).toHaveAttribute(
        'data-accent-color',
        'neutral'
      )
      expect(noteBox('Something new happens.')).toHaveAttribute('data-accent-color', 'neutral')
    })

    describe('Needs', () => {
      it('follows the context, then the target draft, then the Undo of that draft', async () => {
        const { userEvent } = renderNotes({
          settings: [STATIC_IP_DEFINITION, KARPENTER_DEFINITION],
          context: [{ key: STATIC_IP, unmet_requirements: [unmet(KARPENTER)] }],
          values: { [STATIC_IP]: true },
        })
        expect(noteTexts(STATIC_IP)).toEqual([needsText(KARPENTER)])
        expect(switchOf(STATIC_IP)).toHaveAccessibleDescription(`${needsText(KARPENTER)}`)

        await userEvent.click(switchOf(KARPENTER))
        expect(noteTexts(STATIC_IP)).toEqual([])

        await userEvent.click(within(rowElement(KARPENTER)).getByRole('button', { name: 'Undo' }))
        expect(noteTexts(STATIC_IP)).toEqual([needsText(KARPENTER)])
      })

      it('appears when the target is drafted off while the row holds a value', async () => {
        const { userEvent } = renderNotes({
          settings: [STATIC_IP_DEFINITION, KARPENTER_DEFINITION],
          values: { [STATIC_IP]: true, [KARPENTER]: true },
        })
        expect(noteTexts(STATIC_IP)).toEqual([])

        await userEvent.click(switchOf(KARPENTER))

        expect(noteTexts(STATIC_IP)).toEqual([needsText(KARPENTER)])
      })

      it('says nothing while the row holds no value', async () => {
        const { userEvent } = renderNotes({
          settings: [STATIC_IP_DEFINITION, KARPENTER_DEFINITION],
          context: [{ key: STATIC_IP, unmet_requirements: [unmet(KARPENTER)] }],
          values: { [KARPENTER]: true },
        })

        await userEvent.click(switchOf(KARPENTER))

        expect(noteTexts(STATIC_IP)).toEqual([])
      })

      it('offers no "Go to setting" for a requirement that is not on the page', () => {
        renderNotes({
          settings: [toggle(STATIC_IP, { requires: requires('registry.mirror') })],
          context: [
            {
              key: STATIC_IP,
              unmet_requirements: [
                { key: 'registry.mirror', label: 'Registry mirror', needed_value: true, scope: 'CLUSTER' },
                { key: null, label: 'a Docker Hub registry', needed_value: true, scope: 'ORGANIZATION' },
              ],
            },
          ],
          values: { [STATIC_IP]: true },
        })

        expect(noteTexts(STATIC_IP)).toEqual([
          'Needs Registry mirror turned on. The save is refused until it is.',
          'Needs a Docker Hub registry. The save is refused until there is one.',
        ])
        expect(within(rowElement(STATIC_IP)).queryByRole('button', { name: 'Go to setting' })).not.toBeInTheDocument()
      })

      it('says the refusal once after a refused save: the red line, then the notes without it', async () => {
        const refused = `The setting '${STATIC_IP}' requires '${KARPENTER}' to be enabled.`
        const { userEvent } = renderNotes({
          settings: [STATIC_IP_DEFINITION, KARPENTER_DEFINITION],
          context: [
            {
              key: STATIC_IP,
              unmet_requirements: [
                unmet(KARPENTER),
                { key: null, label: 'A Docker Hub registry', needed_value: true, scope: 'ORGANIZATION' },
              ],
            },
          ],
        })
        await userEvent.click(switchOf(STATIC_IP))
        expect(noteTexts(STATIC_IP)).toEqual([
          needsText(KARPENTER),
          'Needs a Docker Hub registry. The save is refused until there is one.',
          'Nodes restart.',
        ])

        await userEvent.click(screen.getByRole('button', { name: 'Save' }))
        answerSave(refusal([{ key: STATIC_IP, message: refused, source: 'REQUEST' }]))

        expect(within(rowElement(STATIC_IP)).getAllByText(refused)).toHaveLength(1)
        expect(noteTexts(STATIC_IP)).toEqual([
          `Needs ${label(KARPENTER)} turned on.`,
          'Needs a Docker Hub registry.',
          'Nodes restart.',
        ])
        expect(goToSetting(STATIC_IP)).toBeInTheDocument()
        expect(switchOf(STATIC_IP)).toHaveAccessibleDescription(
          `${refused} Needs ${label(KARPENTER)} turned on. Needs a Docker Hub registry. Nodes restart.`
        )
      })
    })

    it('shows the conflict on both rows while both hold a value', () => {
      renderNotes({
        settings: [toggle(STATIC_IP), customVpc({ conflicts_with: [STATIC_IP] })],
        values: { [STATIC_IP]: true, [CUSTOM_VPC]: 'subnet-1' },
      })

      expect(noteTexts(STATIC_IP)).toEqual([`Use one of the two: remove ${label(CUSTOM_VPC)} first.`])
      expect(noteTexts(CUSTOM_VPC)).toEqual([`Use one of the two: remove ${label(STATIC_IP)} first.`])
      expect(goToSetting(STATIC_IP)).toBeInTheDocument()
      expect(goToSetting(CUSTOM_VPC)).toBeInTheDocument()
    })

    it('shows 3 notes and the rest behind "Show more", never in red', async () => {
      const { userEvent } = renderNotes({
        settings: [
          KARPENTER_DEFINITION,
          timeout({
            requires: requires(KARPENTER),
            impact: [
              { type: 'DOWNTIME', text: 'Nodes restart.' },
              { type: 'CLOUD_COST', text: 'Costs more.' },
              { type: 'PENDING_INSTANCES', text: '' },
            ],
          }),
          customVpc({ conflicts_with: [TIMEOUT] }),
        ],
        context: [
          {
            key: TIMEOUT,
            unmet_requirements: [unmet(KARPENTER)],
            last_change: { changed_at: '2026-01-01T00:00:00Z', origin: TERRAFORM_PROVIDER },
          },
        ],
        values: { [CUSTOM_VPC]: 'subnet-1' },
      })

      await typeIn(TIMEOUT, '30', userEvent)

      const row = rowElement(TIMEOUT)
      const more = within(row).getByRole('button', { name: 'Show 3 more notes' })
      expect(more).toHaveAttribute('aria-expanded', 'false')
      expect(row.querySelector('[data-accent-color="red"]')).toBeNull()
      expect(row.querySelector('[data-accent-color] .text-negative')).toBeNull()

      await userEvent.click(more)

      expect(within(row).getByRole('button', { name: 'Show fewer notes' })).toHaveAttribute('aria-expanded', 'true')
      expect(noteTexts(TIMEOUT)).toEqual([
        needsText(KARPENTER),
        `Use one of the two: remove ${label(CUSTOM_VPC)} first.`,
        TERRAFORM_NOTE,
        'Nodes restart.',
        'Costs more.',
        'Instances that cannot be placed stay pending.',
      ])
    })

    it('keeps a locked line, without Reset, on a setting that can be replaced but not emptied', () => {
      renderNotes({
        settings: [customVpc()],
        context: [{ key: CUSTOM_VPC, editable: true, locked_reason: 'It can be replaced, not emptied.' }],
        values: { [CUSTOM_VPC]: 'subnet-1' },
      })

      const row = rowElement(CUSTOM_VPC)
      expect(within(row).getByRole('textbox', { name: label(CUSTOM_VPC) })).toHaveValue('subnet-1')
      expect(within(row).getByText('It can be replaced, not emptied.')).toBeInTheDocument()
      expect(within(row).queryByRole('button', { name: 'Reset' })).not.toBeInTheDocument()
      expect(row.querySelectorAll('div[data-accent-color]')).toHaveLength(0)
    })

    describe('Go to setting', () => {
      const renderNeedsKarpenter = () =>
        renderNotes({
          settings: [STATIC_IP_DEFINITION, KARPENTER_DEFINITION],
          context: [{ key: STATIC_IP, unmet_requirements: [unmet(KARPENTER)] }],
          values: { [STATIC_IP]: true },
        })

      it('scrolls to the setting, selects its tab, focuses it and announces it at once', async () => {
        jest.useFakeTimers()
        const { userEvent } = renderNeedsKarpenter()

        await userEvent.click(goToSetting(STATIC_IP))
        act(() => jest.advanceTimersByTime(20))

        expect(scrolls).toEqual([{ id: `setting-${KARPENTER}`, options: { behavior: 'smooth', block: 'center' } }])
        expect(screen.getByRole('link', { name: /^Security and access/ })).toHaveAttribute('aria-current', 'location')
        expect(switchOf(KARPENTER)).toHaveFocus()
        expect(pageStatus()).toHaveTextContent(`Moved to ${label(KARPENTER)}`)
        expect(mockNavigate).not.toHaveBeenCalled()
        expect(window.location.hash).toBe('')
      })

      it('highlights the setting for 2 s from the moment its scroll lands', async () => {
        jest.useFakeTimers()
        const { userEvent } = renderNeedsKarpenter()

        await userEvent.click(goToSetting(STATIC_IP))
        act(() => {
          document.dispatchEvent(new Event('scroll'))
          jest.advanceTimersByTime(SCROLL_START_WAIT_MS)
        })
        expect(rowElement(KARPENTER)).not.toHaveClass(HIGHLIGHT_CLASS)

        act(() => {
          document.dispatchEvent(new Event('scrollend'))
        })
        expect(rowElement(KARPENTER)).toHaveClass(HIGHLIGHT_CLASS)
        act(() => jest.advanceTimersByTime(1999))
        expect(rowElement(KARPENTER)).toHaveClass(HIGHLIGHT_CLASS)
        act(() => jest.advanceTimersByTime(1))
        expect(rowElement(KARPENTER)).not.toHaveClass(HIGHLIGHT_CLASS)
      })

      it('announces a second move to the same setting again', async () => {
        jest.useFakeTimers()
        const { userEvent } = renderNeedsKarpenter()

        await userEvent.click(goToSetting(STATIC_IP))
        act(() => jest.advanceTimersByTime(100))
        expect(pageStatus()).toHaveTextContent(`Moved to ${label(KARPENTER)}`)

        await userEvent.click(goToSetting(STATIC_IP))
        expect(pageStatus()).toBeEmptyDOMElement()
        act(() => jest.advanceTimersByTime(100))
        expect(pageStatus()).toHaveTextContent(`Moved to ${label(KARPENTER)}`)
      })

      it('restarts the highlight on a second click', async () => {
        jest.useFakeTimers()
        const { userEvent } = renderNeedsKarpenter()

        await userEvent.click(goToSetting(STATIC_IP))
        act(() => jest.advanceTimersByTime(SCROLL_START_WAIT_MS + 1500))
        await userEvent.click(goToSetting(STATIC_IP))
        expect(rowElement(KARPENTER)).not.toHaveClass(HIGHLIGHT_CLASS)

        act(() => jest.advanceTimersByTime(SCROLL_START_WAIT_MS + 1999))
        expect(rowElement(KARPENTER)).toHaveClass(HIGHLIGHT_CLASS)
        act(() => jest.advanceTimersByTime(1))
        expect(rowElement(KARPENTER)).not.toHaveClass(HIGHLIGHT_CLASS)
      })

      it.each([
        ['the scroll watcher and the pending announcement, before the scroll lands', 0],
        ['the highlight timer, once the scroll landed', SCROLL_START_WAIT_MS],
      ])('clears %s on unmount', async (_, wait) => {
        jest.useFakeTimers()
        const { userEvent, unmount } = renderNeedsKarpenter()
        await userEvent.click(goToSetting(STATIC_IP))
        act(() => jest.advanceTimersByTime(wait))
        expect(jest.getTimerCount()).toBeGreaterThan(0)

        unmount()

        expect(jest.getTimerCount()).toBe(0)
      })

      it('focuses the label of a locked setting, which has no control', async () => {
        const { userEvent } = renderNotes({
          settings: [toggle(STATIC_IP, { requires: requires(LOCKED) }), LOCKED_DEFINITION],
          context: [
            { key: STATIC_IP, unmet_requirements: [unmet(LOCKED)] },
            { key: LOCKED, editable: false, locked_reason: LOCKED_REASON },
          ],
          values: { [STATIC_IP]: true },
        })

        await userEvent.click(goToSetting(STATIC_IP))

        expect(document.getElementById(`setting-${LOCKED}-label`)).toHaveFocus()
        expect(rowElement(LOCKED)).not.toHaveAttribute('tabindex')
      })

      it('turns the Customized filter off to reach a setting it hides, then moves there', async () => {
        jest.useFakeTimers()
        mockNavigate.mockImplementation(navigateLikeTheRouter)
        mockLocation.search = { customized: true }
        const { userEvent } = renderNeedsKarpenter()
        expect(rowElement(KARPENTER)).toBeNull()

        await userEvent.click(goToSetting(STATIC_IP))

        expect(mockLocation.search).toEqual({})
        expect(switchOf(KARPENTER)).toHaveFocus()
        act(() => jest.advanceTimersByTime(SCROLL_START_WAIT_MS))
        expect(rowElement(KARPENTER)).toHaveClass(HIGHLIGHT_CLASS)
        expect(pageStatus()).toHaveTextContent(`Moved to ${label(KARPENTER)}`)
      })

      it('clears a search that hides the setting, then moves there', async () => {
        mockNavigate.mockImplementation(navigateLikeTheRouter)
        mockLocation.search = { q: 'static_ip' }
        const { userEvent } = renderNeedsKarpenter()
        expect(rowElement(KARPENTER)).toBeNull()

        await userEvent.click(goToSetting(STATIC_IP))

        expect(mockLocation.search).toEqual({})
        expect(switchOf(KARPENTER)).toHaveFocus()
        await waitFor(() => expect(rowElement(KARPENTER)).toHaveClass(HIGHLIGHT_CLASS))
      })

      it('moves to a setting the search shows without clearing it', async () => {
        mockNavigate.mockImplementation(navigateLikeTheRouter)
        mockLocation.search = { q: 'enable' }
        const { userEvent } = renderNeedsKarpenter()
        expect(rowElement(KARPENTER)).not.toBeNull()

        await userEvent.click(goToSetting(STATIC_IP))

        expect(mockLocation.search).toEqual({ q: 'enable' })
        expect(switchOf(KARPENTER)).toHaveFocus()
      })
    })

    describe('a setting shown under Popular and in its category', () => {
      const popular = (key: string) =>
        screen
          .getByRole('region', { name: 'Popular' })
          .querySelector(`[data-setting-field="${key}"]`)
          ?.closest('li') as HTMLElement
      const renderPopularNeedsKarpenter = () =>
        renderNotes({
          settings: [
            { ...STATIC_IP_DEFINITION, popular_rank: 1 },
            { ...KARPENTER_DEFINITION, popular_rank: 2 },
            timeout({ popular_rank: 3 }),
          ],
          context: [{ key: STATIC_IP, unmet_requirements: [unmet(KARPENTER)] }],
          values: { [STATIC_IP]: true },
        })

      it('shows the same notes in both copies, with ids unique per copy', () => {
        renderPopularNeedsKarpenter()

        const category = rowElement(STATIC_IP)
        expect(popular(STATIC_IP)).not.toBe(category)
        expect(popular(STATIC_IP)).not.toHaveAttribute('id')
        expect(noteTexts(STATIC_IP)).toEqual([needsText(KARPENTER)])
        const popularNotes = Array.from(popular(STATIC_IP).querySelectorAll('[data-accent-color] li > span'))
        expect(popularNotes.map(({ textContent }) => textContent)).toEqual([needsText(KARPENTER)])

        const ids = Array.from(document.querySelectorAll('[id]')).map(({ id }) => id)
        expect(new Set(ids).size).toBe(ids.length)
        expect(within(popular(STATIC_IP)).getByRole('switch')).toHaveAccessibleDescription(needsText(KARPENTER))
        expect(within(category).getByRole('switch')).toHaveAccessibleDescription(needsText(KARPENTER))
      })

      it('goes to the category copy from the Popular copy', async () => {
        const { userEvent } = renderPopularNeedsKarpenter()

        await userEvent.click(within(popular(STATIC_IP)).getByRole('button', { name: 'Go to setting' }))

        expect(scrolls).toEqual([{ id: `setting-${KARPENTER}`, options: { behavior: 'smooth', block: 'center' } }])
        expect(within(rowElement(KARPENTER)).getByRole('switch')).toHaveFocus()
        await waitFor(() => expect(rowElement(KARPENTER)).toHaveClass(HIGHLIGHT_CLASS))
        expect(popular(KARPENTER)).not.toHaveClass(HIGHLIGHT_CLASS)
      })

      it('drops the flash of a setting picked from the search when "Go to setting" runs before its scroll lands', async () => {
        jest.useFakeTimers()
        const { userEvent } = renderPopularNeedsKarpenter()
        await userEvent.click(screen.getByRole('combobox', { name: 'Search settings' }))
        await userEvent.click(screen.getByRole('option', { name: new RegExp(label(STATIC_IP)) }))

        await userEvent.click(goToSetting(STATIC_IP))
        act(() => jest.advanceTimersByTime(SCROLL_START_WAIT_MS))

        expect(rowElement(STATIC_IP)).not.toHaveClass('bg-surface-brand-subtle')
        expect(within(rowElement(KARPENTER)).getByRole('switch')).toHaveFocus()
      })

      it('drops the flash of a search pick at once when "Go to setting" first has to turn the filter off', async () => {
        jest.useFakeTimers()
        mockNavigate.mockImplementation(navigateLikeTheRouter)
        mockLocation.search = { customized: true }
        const { userEvent } = renderPopularNeedsKarpenter()
        await userEvent.click(screen.getByRole('combobox', { name: 'Search settings' }))
        await userEvent.click(screen.getByRole('option', { name: new RegExp(label(STATIC_IP)) }))
        // The router applies a navigation later than the click, as it does in the browser.
        mockNavigate.mockImplementation((options) => setTimeout(() => navigateLikeTheRouter(options), 500))

        await userEvent.click(goToSetting(STATIC_IP))
        act(() => jest.advanceTimersByTime(SCROLL_START_WAIT_MS))
        expect(rowElement(STATIC_IP)).not.toHaveClass('bg-surface-brand-subtle')

        act(() => jest.advanceTimersByTime(500))
        expect(mockLocation.search).toEqual({})
        expect(within(rowElement(KARPENTER)).getByRole('switch')).toHaveFocus()
      })

      it('clears the highlight of "Go to setting" when a setting is then picked from the search', async () => {
        jest.useFakeTimers()
        const { userEvent } = renderPopularNeedsKarpenter()
        await userEvent.click(goToSetting(STATIC_IP))
        act(() => jest.advanceTimersByTime(SCROLL_START_WAIT_MS))
        expect(rowElement(KARPENTER)).toHaveClass(HIGHLIGHT_CLASS)

        await userEvent.click(screen.getByRole('combobox', { name: 'Search settings' }))
        await userEvent.click(screen.getByRole('option', { name: new RegExp(label(STATIC_IP)) }))

        expect(rowElement(KARPENTER)).not.toHaveClass(HIGHLIGHT_CLASS)
      })
    })
  })
})

function pageStatus() {
  return screen.getAllByRole('status').find((status) => !status.closest('li')) as HTMLElement
}

function searchStatus() {
  return screen.getAllByRole('status').filter((status) => !status.closest('li'))[1]
}
