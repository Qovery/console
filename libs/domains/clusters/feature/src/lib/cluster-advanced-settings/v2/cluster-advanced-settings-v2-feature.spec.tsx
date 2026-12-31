import {
  type AdvancedSettingsContextResponse,
  type Cluster,
  type ClusterAdvancedSettingDefinition,
  type ClusterAdvancedSettingsDefinitionsResponse,
} from 'qovery-typescript-axios'
import { useState } from 'react'
import { Section } from '@qovery/shared/ui'
import { renderWithProviders, screen, within } from '@qovery/shared/util-tests'
import { ClusterAdvancedSettingsV2Feature } from './cluster-advanced-settings-v2-feature'

const mockNavigate = jest.fn()
let mockHash = ''
let mockClusterId = 'cluster-id'

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: 'organization-id', clusterId: mockClusterId }),
  useNavigate: () => mockNavigate,
  useLocation: ({ select }: { select: (location: { hash: string }) => unknown }) => select({ hash: mockHash }),
}))

const mockUseClusterAdvancedSettings = jest.fn()
const mockUseClusterAdvancedSettingsDefinitions = jest.fn()
const mockUseClusterAdvancedSettingsContext = jest.fn()
const mockUseCluster = jest.fn()

jest.mock('../../hooks/use-cluster-advanced-settings/use-cluster-advanced-settings', () => ({
  useClusterAdvancedSettings: () => mockUseClusterAdvancedSettings(),
}))
jest.mock('../../hooks/use-cluster-advanced-settings-definitions/use-cluster-advanced-settings-definitions', () => ({
  useClusterAdvancedSettingsDefinitions: () => mockUseClusterAdvancedSettingsDefinitions(),
}))
jest.mock('../../hooks/use-cluster-advanced-settings-context/use-cluster-advanced-settings-context', () => ({
  useClusterAdvancedSettingsContext: () => mockUseClusterAdvancedSettingsContext(),
}))
jest.mock('../../hooks/use-cluster/use-cluster', () => ({
  useCluster: () => mockUseCluster(),
}))
jest.mock('../cluster-advanced-settings-feature', () => ({
  ClusterAdvancedSettingsFeature: () => <div>Today's advanced settings</div>,
}))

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
    refetch: jest.fn(),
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

function isLoadingButton(button: HTMLElement) {
  return within(button).queryByTestId('spinner') !== null
}

function rowOf(label: string) {
  return screen.getByText(label).closest('li') as HTMLElement
}

describe('ClusterAdvancedSettingsV2Feature', () => {
  beforeEach(() => {
    mockHash = ''
    mockClusterId = 'cluster-id'
    window.location.hash = ''
    mockNavigate.mockReset()
    scrolls.length = 0
    Element.prototype.scrollIntoView = function (this: Element, options?: ScrollIntoViewOptions | boolean) {
      scrolls.push({ id: this.id, options })
    }
    mockUseClusterAdvancedSettings.mockReturnValue(query({ data: VALUES }))
    mockUseClusterAdvancedSettingsDefinitions.mockReturnValue(query({ data: DEFINITIONS }))
    mockUseClusterAdvancedSettingsContext.mockReturnValue(query({ data: CONTEXT }))
    mockUseCluster.mockReturnValue(query({ data: CLUSTER }))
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

  it('flags an unsupported setting with the API reason', () => {
    renderPage()

    const row = rowOf('Label of security.mtls')
    expect(within(row).getByText('Not supported')).toBeInTheDocument()
    expect(within(row).getByText('Needs a newer cluster version.')).toHaveClass('text-ssm', 'text-neutral-subtle')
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
      mockHash = 'security-and-access'
      // New values on each render rebuild the categories, as a refetch does.
      mockUseClusterAdvancedSettings.mockImplementation(() => query({ data: { ...VALUES } }))
      const { userEvent } = renderWithProviders(<PageWithRerender />)

      await userEvent.click(screen.getByRole('button', { name: 'Re-render' }))

      expect(scrolls).toEqual([{ id: 'security-and-access', options: { behavior: 'instant', block: 'start' } }])
    })

    it('does nothing for an unknown hash', () => {
      mockHash = 'unknown-category'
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
      mockHash = 'security-and-access'

      renderPage()

      expect(scrolls).toEqual([{ id: 'security-and-access', options: { behavior: 'instant', block: 'start' } }])
    })

    it('scrolls to Popular on its tab click', async () => {
      const { userEvent } = renderPage()

      await userEvent.click(screen.getByRole('link', { name: /^Popular/ }))

      expect(scrolls).toEqual([{ id: 'popular', options: { behavior: 'smooth', block: 'start' } }])
      expect(screen.getByRole('heading', { level: 2, name: 'Popular' })).toHaveFocus()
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

    it('has one page-level status region, outside the rows', () => {
      renderPage()

      expect(screen.getAllByRole('status').filter((status) => !status.closest('li'))).toHaveLength(1)
      expect(pageStatus()).toBeEmptyDOMElement()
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

    it('keeps an invalid number as typed, with its error under the field', async () => {
      const { userEvent } = renderPage()
      const row = editingRow(TIMEOUT)
      const input = within(row).getByRole('textbox', { name: label(TIMEOUT) })

      await userEvent.clear(input)
      await userEvent.type(input, '6O')

      expect(input).toHaveValue('6O')
      expect(input).toHaveAttribute('aria-invalid', 'true')
      expect(input).toHaveAccessibleDescription('Enter a number')
      expect(within(row).getByText('Enter a number')).toHaveClass('text-negative')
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
  })
})

function pageStatus() {
  return screen.getAllByRole('status').find((status) => !status.closest('li')) as HTMLElement
}
