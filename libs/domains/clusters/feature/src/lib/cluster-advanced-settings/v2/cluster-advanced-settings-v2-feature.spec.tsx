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

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: 'organization-id', clusterId: 'cluster-id' }),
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
    ])("shows today's page under a callout when the %s fail (%o)", async (_, mockQuery: jest.Mock, error: unknown) => {
      const failed = query({ error })
      mockQuery.mockReturnValue(failed)
      const values = query({ data: VALUES })
      mockUseClusterAdvancedSettings.mockReturnValue(values)
      const { userEvent } = renderPage()

      expect(
        screen.getByText("This page's new layout couldn't load. Here are your settings as a list, by key.")
      ).toBeInTheDocument()
      expect(screen.getByText("Today's advanced settings")).toBeInTheDocument()
      expect(screen.queryByRole('navigation', { name: 'Setting categories' })).not.toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'Try again' }))

      expect(failed.refetch).toHaveBeenCalledTimes(1)
      expect(values.refetch).not.toHaveBeenCalled()
    })

    it.each([
      ['definitions', mockUseClusterAdvancedSettingsDefinitions],
      ['context', mockUseClusterAdvancedSettingsContext],
      ['cluster', mockUseCluster],
    ])(
      "keeps today's page mounted, the button loading, while the %s are fetched again",
      async (_, mockQuery: jest.Mock) => {
        const failed = query({ error: serverError })
        failed.refetch.mockImplementation(() => mockQuery.mockReturnValue(retrying()))
        mockQuery.mockReturnValue(failed)
        const { userEvent } = renderWithProviders(<PageWithRerender />)
        const todaysPage = screen.getByText("Today's advanced settings")

        await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
        await userEvent.click(screen.getByRole('button', { name: 'Re-render' }))

        expect(screen.getByText("Today's advanced settings")).toBe(todaysPage)
        expect(screen.queryByTestId('settings-catalog-skeleton')).not.toBeInTheDocument()
        expect(isLoadingButton(screen.getByRole('button', { name: 'Try again' }))).toBe(true)
      }
    )

    it("doesn't show the callout's button loading while the definitions refetch in the background", () => {
      mockUseClusterAdvancedSettingsDefinitions.mockReturnValue(query({ data: DEFINITIONS, isFetching: true }))
      mockUseCluster.mockReturnValue(query({ error: serverError }))

      renderPage()

      expect(isLoadingButton(screen.getByRole('button', { name: 'Try again' }))).toBe(false)
    })

    it("shows today's page under a callout when the cluster isn't in the list", async () => {
      const cluster = query({ data: undefined })
      mockUseCluster.mockReturnValue(cluster)
      const { userEvent } = renderPage()

      expect(screen.getByText(/new layout couldn't load/)).toBeInTheDocument()
      expect(screen.getByText("Today's advanced settings")).toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'Try again' }))

      expect(cluster.refetch).toHaveBeenCalledTimes(1)
    })

    it('shows an empty state without tabs when there is nothing to show', () => {
      mockUseClusterAdvancedSettings.mockReturnValue(query({ data: {} }))
      mockUseClusterAdvancedSettingsDefinitions.mockReturnValue(query({ data: { categories: [], settings: [] } }))

      renderPage()

      expect(screen.getByText('No advanced settings for this cluster')).toBeInTheDocument()
      expect(screen.queryByRole('navigation', { name: 'Setting categories' })).not.toBeInTheDocument()
    })
  })
})
