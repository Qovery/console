import { useState } from 'react'
import { act, renderWithProviders, screen, within } from '@qovery/shared/util-tests'
import { type CommonNeed, type PopularSetting, Search, type SearchProps } from './settings-catalog-search'

const POPULAR: PopularSetting[] = [
  { key: 'nginx.proxy_read_timeout', label: 'Request timeout' },
  { key: 'load_balancer.size', label: 'Load balancer size' },
]

const NEEDS: CommonNeed[] = [
  { text: 'My requests time out', search: '504' },
  { text: 'Uploads are refused', search: '413' },
]

function ControlledSearch({ initialValue = '', ...props }: Partial<SearchProps> & { initialValue?: string }) {
  const [value, setValue] = useState(initialValue)
  return (
    <Search
      popularSettings={POPULAR}
      commonNeeds={NEEDS}
      {...props}
      value={value}
      onValueChange={(next) => {
        setValue(next)
        props.onValueChange?.(next)
      }}
    />
  )
}

function renderSearch(props: Partial<SearchProps> & { initialValue?: string } = {}) {
  const onValueChange = jest.fn()
  const onPopularSettingPick = jest.fn()
  const result = renderWithProviders(
    <>
      <ControlledSearch onValueChange={onValueChange} onPopularSettingPick={onPopularSettingPick} {...props} />
      <button type="button">After</button>
    </>
  )
  return {
    ...result,
    onValueChange,
    onPopularSettingPick,
    field: screen.getByRole('combobox', { name: 'Search settings' }),
  }
}

describe('SettingsCatalog.Search', () => {
  it('is a combobox named "Search settings" with the placeholder, at the header buttons height', () => {
    const { field } = renderSearch()

    expect(field).toHaveAttribute('placeholder', 'Describe what you need, or paste an error or a key')
    expect(field).toHaveClass('h-8')
    expect(field).not.toHaveClass('h-9')
    expect(field).toHaveAttribute('aria-expanded', 'false')
  })

  it('keeps the closed list out of the accessibility tree, and still owned by the field', async () => {
    const { userEvent, field } = renderSearch()
    const menu = document.getElementById(field.getAttribute('aria-controls') ?? '')
    expect(menu).toHaveAttribute('hidden')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

    await userEvent.click(field)
    expect(screen.getByRole('listbox', { name: 'Suggestions' })).toBe(menu)

    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('leaves spell checking off, as the field takes keys and errors', () => {
    const { field } = renderSearch()

    expect(field).toHaveAttribute('spellcheck', 'false')
  })

  it('names each popular setting in full, label and key, for a narrow list that cuts them', async () => {
    const { userEvent, field } = renderSearch()

    await userEvent.click(field)

    const option = screen.getByRole('option', { name: /Request timeout/ })
    expect(option).toHaveAttribute('title', 'Request timeout\nnginx.proxy_read_timeout')
    expect(within(option).getByText('Request timeout')).toHaveClass('shrink-0', 'max-w-full', 'truncate')
    expect(within(option).getByText('nginx.proxy_read_timeout')).not.toHaveClass('shrink-0')
    expect(screen.getByRole('option', { name: 'My requests time out' })).not.toHaveAttribute('title')
  })

  it('opens the two groups with Down on an empty field, and moves into the list', async () => {
    const { userEvent, field } = renderSearch()

    await userEvent.click(field)
    await userEvent.keyboard('{Escape}')
    await userEvent.keyboard('{ArrowDown}')

    expect(field).toHaveAttribute('aria-expanded', 'true')
    const listbox = screen.getByRole('listbox')
    expect(within(listbox).getByRole('group', { name: 'Popular settings' })).toBeInTheDocument()
    expect(within(listbox).getByRole('group', { name: 'Common needs' })).toBeInTheDocument()
    const first = screen.getByRole('option', { name: /Request timeout/ })
    expect(first).toHaveTextContent('nginx.proxy_read_timeout')
    expect(field).toHaveAttribute('aria-activedescendant', first.id)

    await userEvent.keyboard('{ArrowDown}')

    expect(field).toHaveAttribute('aria-activedescendant', screen.getByRole('option', { name: /Load balancer/ }).id)
  })

  it('opens the two groups when Tab focuses the empty field, with no option highlighted', async () => {
    const { userEvent } = renderWithProviders(
      <>
        <button type="button">Before</button>
        <ControlledSearch />
      </>
    )
    const field = screen.getByRole('combobox', { name: 'Search settings' })
    screen.getByRole('button', { name: 'Before' }).focus()

    await userEvent.tab()

    expect(field).toHaveFocus()
    expect(field).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('group', { name: 'Popular settings' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Common needs' })).toBeInTheDocument()
    expect(field).toHaveAttribute('aria-activedescendant', '')

    await userEvent.keyboard('{ArrowDown}')

    expect(field).toHaveAttribute('aria-activedescendant', screen.getByRole('option', { name: /Request timeout/ }).id)
  })

  it('opens the two groups when "/" focuses the empty field', async () => {
    const { userEvent, field } = renderSearch()
    screen.getByRole('button', { name: 'After' }).focus()

    await userEvent.keyboard('/')

    expect(field).toHaveFocus()
    expect(field).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('group', { name: 'Popular settings' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Common needs' })).toBeInTheDocument()
  })

  it('opens no list when Tab focuses a field holding a search', async () => {
    const { userEvent, field } = renderSearch({ initialValue: 'timeout' })
    screen.getByRole('button', { name: 'After' }).focus()

    await userEvent.tab({ shift: true })
    await userEvent.tab({ shift: true })

    expect(field).toHaveFocus()
    expect(field).toHaveAttribute('aria-expanded', 'false')
  })

  it('keeps the list closed after Clear moves focus to the field', async () => {
    const { userEvent, field } = renderSearch({ initialValue: 'timeout' })

    await userEvent.click(screen.getByRole('button', { name: 'Clear search' }))

    expect(field).toHaveFocus()
    expect(field).toHaveAttribute('aria-expanded', 'false')
  })

  it('opens the list once on a click, and closes it on a second click', async () => {
    const { userEvent, field } = renderSearch()

    await userEvent.click(field)
    expect(field).toHaveAttribute('aria-expanded', 'true')

    await userEvent.click(field)
    expect(field).toHaveAttribute('aria-expanded', 'false')
  })

  it('picks a popular setting with Enter, leaves the field empty and closes the list', async () => {
    const { userEvent, field, onPopularSettingPick, onValueChange } = renderSearch()

    act(() => field.focus())
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}')

    expect(onPopularSettingPick).toHaveBeenCalledWith('load_balancer.size')
    expect(onValueChange).not.toHaveBeenCalled()
    expect(field).toHaveValue('')
    expect(field).toHaveAttribute('aria-expanded', 'false')
  })

  it('fills the field with a common need on a click, and keeps the focus in the field', async () => {
    const { userEvent, field, onValueChange, onPopularSettingPick } = renderSearch()

    await userEvent.click(field)
    await userEvent.click(screen.getByRole('option', { name: 'My requests time out' }))

    expect(onValueChange).toHaveBeenCalledWith('504')
    expect(onPopularSettingPick).not.toHaveBeenCalled()
    expect(field).toHaveValue('504')
    expect(field).toHaveFocus()
    expect(field).toHaveAttribute('aria-expanded', 'false')
  })

  it('picks nothing when Tab leaves the field with an option highlighted', async () => {
    const { userEvent, field, onValueChange, onPopularSettingPick } = renderSearch()

    act(() => field.focus())
    await userEvent.keyboard('{ArrowDown}')
    await userEvent.tab()

    expect(screen.getByRole('button', { name: 'After' })).toHaveFocus()
    expect(onPopularSettingPick).not.toHaveBeenCalled()
    expect(onValueChange).not.toHaveBeenCalled()
    expect(field).toHaveValue('')
    expect(field).toHaveAttribute('aria-expanded', 'false')
  })

  it('keeps every letter typed with no delay between keys', async () => {
    const { userEvent, field, onValueChange } = renderSearch()

    await userEvent.setup({ delay: null }).type(field, 'request timeout on the gateway')

    expect(field).toHaveValue('request timeout on the gateway')
    expect(onValueChange).toHaveBeenLastCalledWith('request timeout on the gateway')
    expect(onValueChange).toHaveBeenCalledTimes('request timeout on the gateway'.length)
  })

  it('names "/" as its keyboard shortcut', () => {
    const { field } = renderSearch()

    expect(field).toHaveAttribute('aria-keyshortcuts', '/')
  })

  it('closes the open list on the first Esc without touching the search', async () => {
    const { userEvent, field, onValueChange } = renderSearch()

    await userEvent.click(field)
    expect(field).toHaveAttribute('aria-expanded', 'true')

    await userEvent.keyboard('{Escape}')

    expect(field).toHaveAttribute('aria-expanded', 'false')
    expect(onValueChange).not.toHaveBeenCalled()
    expect(field).toHaveFocus()
  })

  it('clears the search on Esc once the list is closed', async () => {
    const { userEvent, field, onValueChange } = renderSearch()

    await userEvent.type(field, '504')
    expect(field).toHaveAttribute('aria-expanded', 'false')
    onValueChange.mockClear()

    await userEvent.keyboard('{Escape}')

    expect(onValueChange).toHaveBeenCalledWith('')
    expect(field).toHaveValue('')
    expect(field).toHaveFocus()
  })

  it('opens the list only on an empty field', async () => {
    const { userEvent, field } = renderSearch({ initialValue: 'timeout' })

    await userEvent.click(field)
    await userEvent.keyboard('{ArrowDown}')

    expect(field).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('option')).not.toBeInTheDocument()

    await userEvent.type(field, 's')

    expect(field).toHaveValue('timeouts')
    expect(field).toHaveAttribute('aria-expanded', 'false')
  })

  it('hides a group with no item', async () => {
    const { userEvent, field } = renderSearch({ commonNeeds: [] })

    await userEvent.click(field)

    expect(screen.getByRole('group', { name: 'Popular settings' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Common needs' })).not.toBeInTheDocument()
    expect(screen.queryByText('Common needs')).not.toBeInTheDocument()
  })

  it('opens no list when there is no suggestion', async () => {
    const { userEvent, field } = renderSearch({ popularSettings: [], commonNeeds: [] })

    await userEvent.click(field)
    await userEvent.keyboard('{ArrowDown}')

    expect(field).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('group')).not.toBeInTheDocument()
  })

  it('clears the search with the field button and keeps the focus in the field', async () => {
    const { userEvent, field, onValueChange } = renderSearch({ initialValue: 'timeout' })

    await userEvent.click(screen.getByRole('button', { name: 'Clear search' }))

    expect(onValueChange).toHaveBeenCalledWith('')
    expect(field).toHaveValue('')
    expect(field).toHaveFocus()
    expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument()
  })

  it('shows the "/" hint only on an empty field without focus', async () => {
    const { userEvent, field, container } = renderSearch()
    const hint = () => container.querySelector('kbd')

    expect(hint()).toHaveTextContent('/')
    await userEvent.click(field)
    expect(hint()).toBeNull()
    await userEvent.type(field, 'a')
    await userEvent.tab()
    expect(hint()).toBeNull()
  })

  describe('"/" shortcut', () => {
    it('focuses the field from the page, and only then prevents the default', async () => {
      const { userEvent, field } = renderSearch()
      screen.getByRole('button', { name: 'After' }).focus()
      const onKeyDown = jest.fn()
      document.addEventListener('keydown', onKeyDown)

      await userEvent.keyboard('/')

      expect(field).toHaveFocus()
      expect(field).toHaveValue('')
      expect(onKeyDown.mock.calls[0][0].defaultPrevented).toBe(true)
      document.removeEventListener('keydown', onKeyDown)
    })

    it.each([
      ['Ctrl', '{Control>}/{/Control}'],
      ['Meta', '{Meta>}/{/Meta}'],
      ['Alt', '{Alt>}/{/Alt}'],
    ])('does nothing with %s held', async (_name, keys) => {
      const { userEvent, field } = renderSearch()
      const after = screen.getByRole('button', { name: 'After' })
      after.focus()

      await userEvent.keyboard(keys)

      expect(field).not.toHaveFocus()
      expect(after).toHaveFocus()
    })

    it.each([
      ['an input', <input key="input" aria-label="Other field" />],
      ['a textarea', <textarea key="textarea" aria-label="Other field" />],
      ['a select', <select key="select" aria-label="Other field" />],
      [
        'a contenteditable',
        <div key="editable" aria-label="Other field" role="textbox" contentEditable tabIndex={0} />,
      ],
    ])('types the character in %s', async (_name, other) => {
      const onValueChange = jest.fn()
      const { userEvent } = renderWithProviders(
        <>
          <Search value="" onValueChange={onValueChange} />
          {other}
        </>
      )
      const otherField = screen.getByLabelText('Other field')
      otherField.focus()
      const onKeyDown = jest.fn()
      document.addEventListener('keydown', onKeyDown)

      await userEvent.keyboard('/')

      expect(otherField).toHaveFocus()
      expect(onKeyDown.mock.calls[0][0].defaultPrevented).toBe(false)
      document.removeEventListener('keydown', onKeyDown)
    })

    it('does nothing while a dialog is open', async () => {
      const { userEvent } = renderWithProviders(
        <>
          <Search value="" onValueChange={jest.fn()} />
          <div role="dialog" aria-label="Confirm">
            <button type="button">Inside</button>
          </div>
        </>
      )
      const inside = screen.getByRole('button', { name: 'Inside' })
      inside.focus()

      await userEvent.keyboard('/')

      expect(inside).toHaveFocus()
      expect(screen.getByRole('combobox')).not.toHaveFocus()
    })

    it('leaves Ctrl+F and Cmd+F to the browser', async () => {
      const { userEvent, field } = renderSearch()
      const after = screen.getByRole('button', { name: 'After' })
      after.focus()
      const onKeyDown = jest.fn()
      document.addEventListener('keydown', onKeyDown)

      await userEvent.keyboard('{Control>}f{/Control}{Meta>}f{/Meta}')

      const findPresses = onKeyDown.mock.calls.map(([event]) => event).filter((event) => event.key === 'f')
      expect(findPresses).toHaveLength(2)
      expect(findPresses.every((event) => !event.defaultPrevented)).toBe(true)
      expect(field).not.toHaveFocus()
      document.removeEventListener('keydown', onKeyDown)
    })

    it('stops listening once unmounted', async () => {
      const { userEvent, unmount } = renderSearch()
      unmount()
      const onKeyDown = jest.fn()
      document.addEventListener('keydown', onKeyDown)

      await userEvent.keyboard('/')

      expect(onKeyDown.mock.calls[0][0].defaultPrevented).toBe(false)
      document.removeEventListener('keydown', onKeyDown)
    })
  })
})
