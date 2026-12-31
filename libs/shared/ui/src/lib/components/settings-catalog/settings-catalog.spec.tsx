import { type CSSProperties } from 'react'
import { renderWithProviders, screen, within } from '@qovery/shared/util-tests'
import { Heading } from '../heading/heading'
import { Section } from '../section/section'
import * as SettingsCatalog from './settings-catalog'

const ITEMS = [
  { id: 'networking', label: 'Networking', count: 3 },
  { id: 'security-and-access', label: 'Security and access', count: 1 },
]

describe('SettingsCatalog', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  describe('Header', () => {
    it('sticks under the layout tab bar and writes its height to a variable on its parent', () => {
      jest.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(45)

      renderWithProviders(
        <div data-testid="page">
          <SettingsCatalog.Header>
            <span>Tabs</span>
          </SettingsCatalog.Header>
        </div>
      )

      const page = screen.getByTestId('page')
      expect(page.style.getPropertyValue('--header-h')).toBe('45px')
      expect(screen.getByText('Tabs').parentElement).toHaveClass('sticky', 'top-[calc(2.75rem+1px)]', 'z-header')
    })

    it('removes the variable when it unmounts', () => {
      jest.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(45)
      const { unmount } = renderWithProviders(
        <div data-testid="page">
          <SettingsCatalog.Header>
            <span>Tabs</span>
          </SettingsCatalog.Header>
        </div>
      )
      const page = screen.getByTestId('page')
      expect(page.style.getPropertyValue('--header-h')).toBe('45px')

      unmount()

      expect(page.style.getPropertyValue('--header-h')).toBe('')
    })

    it('gives the parent back its own value of the variable when it unmounts', () => {
      jest.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(45)
      const { unmount } = renderWithProviders(
        <div data-testid="page" style={{ '--header-h': '10px' } as CSSProperties}>
          <SettingsCatalog.Header>
            <span>Tabs</span>
          </SettingsCatalog.Header>
        </div>
      )
      const page = screen.getByTestId('page')
      expect(page.style.getPropertyValue('--header-h')).toBe('45px')

      unmount()

      expect(page.style.getPropertyValue('--header-h')).toBe('10px')
    })
  })

  describe('Nav', () => {
    it('draws each category as an anchor with its count', () => {
      renderWithProviders(<SettingsCatalog.Nav ariaLabel="Setting categories" items={ITEMS} currentId="networking" />)

      const nav = screen.getByRole('navigation', { name: 'Setting categories' })
      // jsdom spaces every span out as a block; a browser reads the inline spans as this text.
      const networking = within(nav).getByRole('link', { name: /^Networking/ })
      expect(networking).toHaveTextContent('Networking, 3 settings', { normalizeWhitespace: false })
      expect(networking).toHaveAttribute('href', '#networking')
      const security = within(nav).getByRole('link', { name: /^Security and access/ })
      expect(security).toHaveTextContent('Security and access, 1 setting', { normalizeWhitespace: false })
      expect(security).not.toHaveTextContent('settings')
      expect(security).toHaveAttribute('href', '#security-and-access')
    })

    it('marks the current tab as the current location, and no other', () => {
      renderWithProviders(
        <SettingsCatalog.Nav ariaLabel="Setting categories" items={ITEMS} currentId="security-and-access" />
      )

      expect(screen.getByRole('link', { name: /Security and access/ })).toHaveAttribute('aria-current', 'location')
      expect(screen.getByRole('link', { name: /Networking/ })).not.toHaveAttribute('aria-current')
    })

    it('hands a click to the caller with the tab id', async () => {
      const onItemClick = jest.fn((_id: string, event: { preventDefault: () => void }) => event.preventDefault())
      const { userEvent } = renderWithProviders(
        <SettingsCatalog.Nav
          ariaLabel="Setting categories"
          items={ITEMS}
          currentId="networking"
          onItemClick={onItemClick}
        />
      )

      await userEvent.click(screen.getByRole('link', { name: /Security and access/ }))

      expect(onItemClick).toHaveBeenCalledWith('security-and-access', expect.anything())
    })
  })

  describe('Category and Topic', () => {
    it('draws a category as an h2 section with h3 topics and one list of rows per topic', () => {
      renderWithProviders(
        <Section>
          <Heading>Advanced settings</Heading>
          <SettingsCatalog.Category id="networking" title="Networking">
            <SettingsCatalog.Topic title="Load balancer" description="How traffic reaches the cluster.">
              <SettingsCatalog.Row label="Load balancer size" settingKey="load_balancer.size" field="lb-s" />
            </SettingsCatalog.Topic>
            <SettingsCatalog.Topic>
              <SettingsCatalog.Row label="registry.mirroring_mode" field="Not set" />
            </SettingsCatalog.Topic>
          </SettingsCatalog.Category>
        </Section>
      )

      const category = screen.getByRole('region', { name: 'Networking' })
      expect(category).toHaveAttribute('id', 'networking')
      expect(category).toHaveClass('scroll-mt-[calc(2.75rem+1px+var(--header-h,0px)+1.5rem)]')
      expect(screen.getByRole('heading', { level: 2, name: 'Networking' })).toHaveAttribute('tabindex', '-1')
      expect(screen.getByRole('heading', { level: 3, name: 'Load balancer' })).toBeInTheDocument()
      expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(1)
      expect(screen.getAllByRole('list')).toHaveLength(2)
    })

    it('draws a numeric topic title and description, zero included', () => {
      renderWithProviders(
        <Section>
          <Heading>Advanced settings</Heading>
          <SettingsCatalog.Category id="networking" title="Networking">
            <SettingsCatalog.Topic title={0} description={0}>
              <SettingsCatalog.Row label="registry.mirroring_mode" field="Not set" />
            </SettingsCatalog.Topic>
          </SettingsCatalog.Category>
        </Section>
      )

      expect(screen.getByRole('heading', { level: 3, name: '0' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { level: 3, name: '0' }).nextElementSibling).toHaveTextContent('0')
    })
  })

  describe('Skeleton', () => {
    it('draws the real layout: 5 tabs, 2 categories of 4 rows', () => {
      renderWithProviders(<SettingsCatalog.Skeleton />)

      const skeleton = screen.getByTestId('settings-catalog-skeleton')
      expect(within(skeleton).getAllByRole('list')).toHaveLength(2)
      expect(within(skeleton).getAllByRole('listitem')).toHaveLength(8)
      expect(skeleton.querySelector('.h-11')?.children).toHaveLength(5)
    })

    it('reserves the label, key, description and Details lines of each row', () => {
      renderWithProviders(<SettingsCatalog.Skeleton />)

      for (const row of within(screen.getByTestId('settings-catalog-skeleton')).getAllByRole('listitem')) {
        expect(row.firstElementChild?.children).toHaveLength(4)
      }
    })

    it('tells screen readers the settings are loading', () => {
      renderWithProviders(<SettingsCatalog.Skeleton />)

      expect(screen.getByRole('status')).toHaveTextContent('Loading settings')
    })
  })
})
