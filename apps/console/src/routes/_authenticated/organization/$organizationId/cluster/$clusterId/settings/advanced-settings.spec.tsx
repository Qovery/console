import { type ReactNode } from 'react'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { Route } from './advanced-settings'

const mockUseFeatureFlagEnabled = jest.fn()

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  createFileRoute: () => (options: { component: unknown }) => ({ options }),
}))

jest.mock('posthog-js/react', () => ({
  useFeatureFlagEnabled: (flag: string) => mockUseFeatureFlagEnabled(flag),
}))

jest.mock('@qovery/shared/console-shared', () => ({
  SettingsHeading: ({ title, description }: { title: string; description: string }) => (
    <div>
      <h1>{title}</h1>
      <p>{description}</p>
    </div>
  ),
}))

jest.mock('@qovery/domains/clusters/feature', () => ({
  ClusterAdvancedSettingsFeature: () => <div>Today's advanced settings</div>,
  ClusterAdvancedSettingsV2Feature: () => <div>Advanced settings by category</div>,
}))

const RouteComponent = Route.options.component as () => ReactNode
const validateSearch = Route.options.validateSearch as (search: Record<string, unknown>) => unknown

describe('Cluster advanced settings route', () => {
  it.each([
    ['off', false],
    ['loading or blocked', undefined],
  ])('renders today’s page when the flag is %s', (_, flag) => {
    mockUseFeatureFlagEnabled.mockReturnValue(flag)

    renderWithProviders(<RouteComponent />)

    expect(mockUseFeatureFlagEnabled).toHaveBeenCalledWith('advanced-settings-v2')
    expect(screen.getByRole('heading', { name: 'Advanced Settings' })).toBeInTheDocument()
    expect(
      screen.getByText('Any change to this section will be applied after triggering a cluster update.')
    ).toBeInTheDocument()
    expect(screen.getByText("Today's advanced settings")).toBeInTheDocument()
    expect(screen.queryByText('Advanced settings by category')).not.toBeInTheDocument()
    expect(screen.queryByText('Changes apply at the next cluster update.')).not.toBeInTheDocument()
  })

  it('renders the page by category when the flag is on', () => {
    mockUseFeatureFlagEnabled.mockReturnValue(true)

    renderWithProviders(<RouteComponent />)

    expect(screen.getByRole('heading', { name: 'Advanced settings' })).toBeInTheDocument()
    expect(screen.getByText('Changes apply at the next cluster update.')).toBeInTheDocument()
    expect(screen.getByText('Advanced settings by category')).toBeInTheDocument()
    expect(screen.queryByText("Today's advanced settings")).not.toBeInTheDocument()
  })

  describe('validateSearch', () => {
    it.each([[true], ['true']])('turns the Customized filter on for %p', (customized) => {
      expect(validateSearch({ customized })).toEqual({ customized: true })
    })

    it.each([[false], ['false'], ['1'], [1], ['yes'], [undefined]])('drops customized=%p', (customized) => {
      const search = validateSearch({ customized })

      expect(search).toEqual({ customized: undefined })
      expect(search).toHaveProperty('customized', undefined)
    })

    it.each([
      ['with', { tab: 'x', customized: 'true' }, { tab: 'x', customized: true, q: undefined }],
      ['without', { tab: 'x' }, { tab: 'x', customized: undefined, q: undefined }],
      ['with a dropped', { tab: 'x', customized: 'yes' }, { tab: 'x', customized: undefined, q: undefined }],
    ])('keeps an unrelated parameter as it is, %s customized', (_, search, expected) => {
      expect(validateSearch(search)).toStrictEqual(expected)
    })

    it.each([
      ['a text', 'idle timeout', 'idle timeout'],
      ['a number the router parsed', 504, '504'],
      ['a boolean the router parsed', true, 'true'],
      ['an encoded slash, never decoded', '%252F', '%252F'],
      ['an empty text', '', ''],
    ])('reads the search from %s', (_, q, expected) => {
      expect(validateSearch({ q })).toStrictEqual({ customized: undefined, q: expected })
    })

    it.each([
      ['an object', { a: 1 }],
      ['a list', ['a', 'b']],
      ['no value', undefined],
    ])('drops a search made of %s', (_, q) => {
      const search = validateSearch({ q })

      expect(search).toStrictEqual({ customized: undefined, q: undefined })
      expect(search).toHaveProperty('q', undefined)
    })

    it.each([
      ['on', { q: '504', customized: 'true' }, { q: '504', customized: true }],
      ['off', { q: 504, customized: 'no' }, { q: '504', customized: undefined }],
    ])('reads the search and the Customized filter together, the filter %s', (_, search, expected) => {
      expect(validateSearch(search)).toStrictEqual(expected)
    })
  })
})
