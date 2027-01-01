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

    it('marks the current tab as the current item when the tabs narrow the list', () => {
      renderWithProviders(
        <SettingsCatalog.Nav
          ariaLabel="Setting categories"
          items={ITEMS}
          currentId="security-and-access"
          itemAriaCurrent="true"
        />
      )

      expect(screen.getByRole('link', { name: /Security and access/ })).toHaveAttribute('aria-current', 'true')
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

    describe('disabled tab', () => {
      const DISABLED_ITEMS = [
        { id: 'all', label: 'All', count: 1 },
        { id: 'networking', label: 'Networking', count: 0, disabled: true },
        { id: 'security-and-access', label: 'Security and access', count: 1 },
      ]

      it('stays focusable in the arrow-key order and is announced as disabled', async () => {
        const { userEvent } = renderWithProviders(
          <SettingsCatalog.Nav ariaLabel="Setting categories" items={DISABLED_ITEMS} currentId="all" />
        )
        const networking = screen.getByRole('link', { name: /^Networking/ })

        expect(networking).toHaveAttribute('aria-disabled', 'true')
        expect(networking).toHaveAttribute('tabindex', '0')
        expect(networking).toHaveTextContent('Networking, 0 settings', { normalizeWhitespace: false })

        await userEvent.click(screen.getByRole('link', { name: /^All/ }))
        await userEvent.keyboard('{ArrowRight}')

        expect(networking).toHaveFocus()
      })

      it('ignores a click or Enter, and never follows its anchor', async () => {
        const onItemClick = jest.fn()
        const { userEvent } = renderWithProviders(
          <SettingsCatalog.Nav
            ariaLabel="Setting categories"
            items={DISABLED_ITEMS}
            currentId="all"
            onItemClick={onItemClick}
          />
        )
        const networking = screen.getByRole('link', { name: /^Networking/ })
        const clicks: boolean[] = []
        // Read after React's root listener has handled the click.
        const onClick = (event: MouseEvent) => clicks.push(event.defaultPrevented)
        document.addEventListener('click', onClick)

        await userEvent.click(networking)
        networking.focus()
        await userEvent.keyboard('{Enter}')
        document.removeEventListener('click', onClick)

        expect(onItemClick).not.toHaveBeenCalled()
        expect(clicks).toEqual([true, true])
        expect(window.location.hash).not.toBe('#networking')
      })

      it('draws a disabled tab in the disabled colour, count included', () => {
        renderWithProviders(
          <SettingsCatalog.Nav ariaLabel="Setting categories" items={DISABLED_ITEMS} currentId="all" />
        )

        const networking = screen.getByRole('link', { name: /^Networking/ })
        expect(networking).toHaveClass('text-neutral-disabled', 'cursor-default')
        expect(networking).not.toHaveClass('text-neutral-subtle')
        expect(screen.getByText('0', { selector: 'span' })).not.toHaveClass('text-neutral-subtle')
      })

      it('leaves the other tabs as they are', async () => {
        const onItemClick = jest.fn()
        const { userEvent } = renderWithProviders(
          <SettingsCatalog.Nav
            ariaLabel="Setting categories"
            items={DISABLED_ITEMS}
            currentId="all"
            onItemClick={onItemClick}
          />
        )
        const security = screen.getByRole('link', { name: /^Security and access/ })

        expect(security).not.toHaveAttribute('aria-disabled')
        expect(security).not.toHaveClass('text-neutral-disabled')
        await userEvent.click(security)
        expect(onItemClick).toHaveBeenCalledWith('security-and-access', expect.anything())
      })
    })
  })

  describe('SearchSummary', () => {
    it.each([
      [1, false, '1 setting matches'],
      [4, false, '4 settings match'],
      [1, true, '1 setting matches some of your words'],
      [4, true, '4 settings match some of your words'],
    ])('reads %i match(es) (closest: %s) as "%s"', (count, closest, text) => {
      renderWithProviders(<SettingsCatalog.SearchSummary count={count} closest={closest} onClear={jest.fn()} />)

      expect(screen.getByText(text, { selector: 'p' })).toHaveTextContent(new RegExp(`^${text}$`))
    })

    it('clears the search', async () => {
      const onClear = jest.fn()
      const { userEvent } = renderWithProviders(<SettingsCatalog.SearchSummary count={2} onClear={onClear} />)

      await userEvent.click(screen.getByRole('button', { name: 'Clear' }))

      expect(onClear).toHaveBeenCalledTimes(1)
    })
  })

  describe('NoResults', () => {
    const DOCS = 'https://www.qovery.com/docs/configuration/cluster-advanced-settings'

    it('says nothing matches, what to try, and links to the documentation', () => {
      renderWithProviders(<SettingsCatalog.NoResults docsUrl={DOCS} />)

      expect(screen.getByText('No setting matches your search')).toBeInTheDocument()
      expect(screen.getByText('Try the error you see, or fewer words.')).toBeInTheDocument()
      const link = screen.getByRole('link', { name: 'Open the documentation' })
      expect(link).toHaveAttribute('href', DOCS)
      expect(link).toHaveAttribute('target', '_blank')
      expect(screen.queryByRole('button')).not.toBeInTheDocument()
    })

    it('with the Customized filter on, says so and turns the filter off', async () => {
      const onTurnOffFilter = jest.fn()
      const { userEvent } = renderWithProviders(
        <SettingsCatalog.NoResults docsUrl={DOCS} onTurnOffFilter={onTurnOffFilter} />
      )

      expect(screen.getByText('No customized setting matches your search')).toBeInTheDocument()
      expect(screen.queryByText('No setting matches your search')).not.toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Open the documentation' })).toHaveAttribute('href', DOCS)

      await userEvent.click(screen.getByRole('button', { name: 'Turn off the filter' }))

      expect(onTurnOffFilter).toHaveBeenCalledTimes(1)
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

    it('reserves the search field above the tabs, at the field height', () => {
      renderWithProviders(<SettingsCatalog.Skeleton />)

      const search = screen.getByTestId('settings-catalog-skeleton-search')
      expect(search.firstElementChild).toHaveStyle({ height: '32px' })
      expect(search.nextElementSibling?.querySelector('.h-11')).not.toBeNull()
    })

    it('tells screen readers the settings are loading', () => {
      renderWithProviders(<SettingsCatalog.Skeleton />)

      expect(screen.getByRole('status')).toHaveTextContent('Loading settings')
    })
  })
})
