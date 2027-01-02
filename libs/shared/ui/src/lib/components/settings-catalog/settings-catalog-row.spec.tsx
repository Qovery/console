import { useState } from 'react'
import { act, renderWithProviders, screen, within } from '@qovery/shared/util-tests'
import { FIELD_SCROLL_MARGIN_CLASS_NAME, SCROLL_MARGIN_CLASS_NAME } from './settings-catalog-category'
import { COPIED_DURATION_MS, FLASH_DURATION_MS, Row, type RowProps } from './settings-catalog-row'
import { RowNotes } from './settings-catalog-row-notes'

const mockCopyToClipboard = jest.fn()
jest.mock('@qovery/shared/util-hooks', () => ({
  ...jest.requireActual('@qovery/shared/util-hooks'),
  useCopyToClipboard: () => [null, mockCopyToClipboard],
}))

const KEY = 'load_balancer.allowed_source_ranges'
const LONG_VALUE = Array.from({ length: 40 }, (_, index) => `10.${index}.0.0/16`).join(', ')
const DOCS_URL = 'https://www.qovery.com/docs/advanced-settings'

function renderRow(props: Partial<RowProps> = {}) {
  return renderWithProviders(
    <ul>
      <Row
        label="Allowed source ranges"
        settingKey={KEY}
        description="Address ranges allowed to reach the load balancer."
        field={LONG_VALUE}
        {...props}
      />
    </ul>
  )
}

describe('SettingsCatalog.Row', () => {
  beforeEach(() => {
    mockCopyToClipboard.mockReset()
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('shows the label, the key, the description and the whole field', () => {
    renderRow()

    expect(screen.getByText('Allowed source ranges')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: `Copy ${KEY}` })).toHaveTextContent(KEY)
    expect(screen.getByText('Address ranges allowed to reach the load balancer.')).toBeInTheDocument()
    expect(screen.getByText(LONG_VALUE)).toBeInTheDocument()
  })

  it('never truncates the field or the key', () => {
    renderRow()

    for (const element of [screen.getByText(LONG_VALUE), screen.getByRole('button', { name: `Copy ${KEY}` })]) {
      expect(element).not.toHaveClass('truncate')
      expect(element).not.toHaveClass('line-clamp-1')
      expect(element).toHaveClass('[overflow-wrap:anywhere]')
    }
  })

  it('lets the key text be selected', () => {
    renderRow()

    const key = screen.getByRole('button', { name: `Copy ${KEY}` })
    expect(key).toHaveClass('select-text')
    expect(key).not.toHaveClass('select-none')
  })

  it('puts the field in a 288 px column from the lg breakpoint, full width below', () => {
    renderRow()

    const column = screen.getByText(LONG_VALUE).parentElement
    expect(column).toHaveClass('w-full', 'lg:w-72', 'shrink-0')
    expect(column?.parentElement).toHaveClass('flex-col', 'lg:flex-row')
    expect(column?.parentElement?.parentElement).toBe(screen.getByRole('listitem'))
  })

  it('shows the badge it is given right after the label', () => {
    renderRow({ badge: <span>Not supported</span> })

    expect(screen.getByText('Allowed source ranges').nextElementSibling).toHaveTextContent('Not supported')
  })

  it('shows the field note under the field', () => {
    renderRow({ fieldNote: 'Managed outside Qovery on this cluster' })

    const note = screen.getByText('Managed outside Qovery on this cluster')
    expect(note).toHaveClass('mt-1', 'text-ssm', 'text-neutral-subtle')
    expect(note.previousElementSibling).toHaveTextContent(LONG_VALUE)
  })

  it('shows no field note without one', () => {
    renderRow()

    expect(screen.getByText(LONG_VALUE).nextElementSibling).toBeNull()
  })

  it('shows no copy button without a key', () => {
    renderRow({ label: 'registry.mirroring_mode', settingKey: undefined, description: undefined })

    expect(screen.getAllByText('registry.mirroring_mode')).toHaveLength(1)
    expect(screen.queryByRole('button', { name: /^Copy/ })).not.toBeInTheDocument()
  })

  describe('copy key', () => {
    it('copies the key and shows "Copied" for 2 s, the key text staying', async () => {
      jest.useFakeTimers()
      const { userEvent } = renderRow()

      await userEvent.click(screen.getByRole('button', { name: `Copy ${KEY}` }))

      expect(mockCopyToClipboard).toHaveBeenCalledWith(KEY)
      expect(screen.getByText('Copied')).toHaveClass('text-ssm', 'text-positive')
      expect(screen.getByRole('button', { name: `Copy ${KEY}` })).toHaveTextContent(KEY)

      act(() => jest.advanceTimersByTime(COPIED_DURATION_MS - 1))
      expect(screen.getByText('Copied')).toBeInTheDocument()

      act(() => jest.advanceTimersByTime(1))
      expect(screen.queryByText('Copied')).not.toBeInTheDocument()
      expect(COPIED_DURATION_MS).toBe(2000)
    })

    it('announces "Copied" in a status region mounted from the first render', async () => {
      jest.useFakeTimers()
      const { userEvent } = renderRow()

      const status = screen.getByRole('status')
      expect(status).toBeEmptyDOMElement()

      await userEvent.click(screen.getByRole('button', { name: `Copy ${KEY}` }))

      expect(screen.getByRole('status')).toBe(status)
      expect(status).toHaveTextContent('Copied')

      act(() => jest.advanceTimersByTime(COPIED_DURATION_MS))
      expect(status).toBeEmptyDOMElement()
    })

    it('starts the 2 s again on a second click', async () => {
      jest.useFakeTimers()
      const { userEvent } = renderRow()
      const button = screen.getByRole('button', { name: `Copy ${KEY}` })

      await userEvent.click(button)
      act(() => jest.advanceTimersByTime(1500))
      await userEvent.click(button)
      act(() => jest.advanceTimersByTime(1500))

      expect(screen.getByText('Copied')).toBeInTheDocument()
      expect(mockCopyToClipboard).toHaveBeenCalledTimes(2)
    })

    it('clears its timer on unmount', async () => {
      jest.useFakeTimers()
      const { userEvent, unmount } = renderRow()

      await userEvent.click(screen.getByRole('button', { name: `Copy ${KEY}` }))
      expect(jest.getTimerCount()).toBeGreaterThan(0)
      unmount()

      expect(jest.getTimerCount()).toBe(0)
    })

    it('keeps "Copied" per row when two rows show the same key', async () => {
      const { userEvent } = renderWithProviders(
        <ul>
          <Row label="First" settingKey={KEY} field="On" />
          <Row label="Second" settingKey={KEY} field="On" />
        </ul>
      )

      const [first, second] = screen.getAllByRole('listitem')
      await userEvent.click(within(first).getByRole('button', { name: `Copy ${KEY}` }))

      expect(within(first).getByText('Copied')).toBeInTheDocument()
      expect(within(second).queryByText('Copied')).not.toBeInTheDocument()
    })

    it('names the button with the label it is given, and copies the key', async () => {
      const { userEvent } = renderRow({ copyKeyLabel: `Copy ${KEY}, in Load balancer` })

      expect(screen.queryByRole('button', { name: `Copy ${KEY}` })).not.toBeInTheDocument()
      const button = screen.getByRole('button', { name: `Copy ${KEY}, in Load balancer` })
      expect(button).toHaveTextContent(KEY)

      await userEvent.click(button)

      expect(mockCopyToClipboard).toHaveBeenCalledWith(KEY)
    })
  })

  describe('details', () => {
    const details = 'First paragraph.\n\nSecond paragraph\non two lines.'
    const useCase = 'Raise it when uploads time out.'

    it('opens and closes the details, the use case and the docs link', async () => {
      const { userEvent } = renderRow({ details, useCase, docsUrl: DOCS_URL })

      const button = screen.getByRole('button', { name: 'Details' })
      const region = document.getElementById(button.getAttribute('aria-controls') ?? '') as HTMLElement
      expect(button).toHaveAttribute('aria-expanded', 'false')
      expect(region).not.toBeVisible()
      expect(region).toBeEmptyDOMElement()
      expect(screen.queryByRole('link')).not.toBeInTheDocument()

      await userEvent.click(button)

      expect(button).toHaveAttribute('aria-expanded', 'true')
      expect(button).toHaveAccessibleName('Hide details')
      expect(region).toBeVisible()
      expect(
        within(region)
          .getAllByRole('paragraph')
          .map(({ textContent }) => textContent)
      ).toEqual(['First paragraph.', 'Second paragraph\non two lines.', 'When to change it', useCase])
      expect(within(region).getByText('When to change it')).toHaveClass('font-medium', 'text-neutral')
      const link = within(region).getByRole('link', { name: 'Open the documentation' })
      expect(link).toHaveAttribute('href', DOCS_URL)
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', 'noopener noreferrer')

      await userEvent.click(button)

      expect(button).toHaveAttribute('aria-expanded', 'false')
      expect(button).toHaveAccessibleName('Details')
      expect(region).not.toBeVisible()
      expect(region).toBeEmptyDOMElement()
    })

    it.each([
      ['only details', { details, useCase: undefined }],
      ['only a use case', { details: undefined, useCase }],
    ])('has a Details button with %s', (_, props) => {
      renderRow({ ...props, docsUrl: DOCS_URL })

      expect(screen.getByRole('button', { name: 'Details' })).toBeInTheDocument()
      expect(screen.queryByRole('link')).not.toBeInTheDocument()
    })

    it.each([
      ['absent', undefined],
      ['empty', ''],
    ])('puts the docs link in place of Details when details and use case are %s', (_, empty) => {
      renderRow({ details: empty, useCase: empty, docsUrl: DOCS_URL })

      expect(screen.queryByRole('button', { name: 'Details' })).not.toBeInTheDocument()
      const link = screen.getByRole('link', { name: 'Open the documentation' })
      expect(link).toHaveAttribute('href', DOCS_URL)
      expect(link).toHaveAttribute('target', '_blank')
      expect(screen.getByText('Address ranges allowed to reach the load balancer.').nextElementSibling).toBe(link)
    })

    it('shows neither Details nor a link without details, use case and docs URL', () => {
      renderRow()

      expect(screen.queryByRole('button', { name: 'Details' })).not.toBeInTheDocument()
      expect(screen.queryByRole('link')).not.toBeInTheDocument()
    })

    it('gives each row its own region, even for the same key', async () => {
      const { userEvent } = renderWithProviders(
        <ul>
          <Row label="First" settingKey={KEY} details={details} field="On" />
          <Row label="Second" settingKey={KEY} details={details} field="On" />
        </ul>
      )

      const [first, second] = screen.getAllByRole('button', { name: 'Details' })
      expect(first.getAttribute('aria-controls')).not.toBe(second.getAttribute('aria-controls'))

      await userEvent.click(first)

      expect(first).toHaveAttribute('aria-expanded', 'true')
      expect(second).toHaveAttribute('aria-expanded', 'false')
    })
  })

  it('tabs through the key, Details, the docs link, the field and the field note', async () => {
    const { userEvent } = renderRow({
      details: 'Some details.',
      docsUrl: DOCS_URL,
      field: <input aria-label="Field" />,
      fieldNote: <button type="button">Undo</button>,
    })

    await userEvent.click(screen.getByRole('button', { name: 'Details' }))
    ;(document.activeElement as HTMLElement).blur()

    const order: (string | null)[] = []
    for (let step = 0; step < 5; step++) {
      await userEvent.tab()
      order.push(document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent || null)
    }

    expect(order).toEqual([`Copy ${KEY}`, 'Hide details', 'Open the documentation', 'Field', 'Undo'])
  })

  it('keeps the key, Details and docs link controls it renders clear of the sticky header', async () => {
    const { userEvent } = renderRow({ details: 'Some details.', docsUrl: DOCS_URL })
    await userEvent.click(screen.getByRole('button', { name: 'Details' }))

    for (const control of [
      screen.getByRole('button', { name: `Copy ${KEY}` }),
      screen.getByRole('button', { name: 'Hide details' }),
      screen.getByRole('link', { name: 'Open the documentation' }),
    ]) {
      expect(control).toHaveClass(SCROLL_MARGIN_CLASS_NAME)
    }
  })

  it('gives the controls of the field and its note the same margin', () => {
    renderRow({ field: <input aria-label="Field" />, fieldNote: <button type="button">Undo</button> })

    const fieldColumn = screen.getByRole('textbox', { name: 'Field' }).closest('li > div > div') as HTMLElement
    expect(fieldColumn).toContainElement(screen.getByRole('button', { name: 'Undo' }))
    expect(fieldColumn.className).toContain(FIELD_SCROLL_MARGIN_CLASS_NAME)
    for (const element of ['a', 'button', 'input']) {
      expect(FIELD_SCROLL_MARGIN_CLASS_NAME).toContain(`[&_${element}]:${SCROLL_MARGIN_CLASS_NAME}`)
    }
  })

  describe('anchor, notes and highlight', () => {
    it('keeps the row as it was without them: no id, no notes block, no background', () => {
      renderRow()

      const row = screen.getByRole('listitem')
      expect(row).not.toHaveAttribute('id')
      expect(row).toHaveClass('flex flex-col gap-3 px-4 py-3 text-sm', { exact: true })
      expect(row.children).toHaveLength(1)
    })

    it('takes the id and keeps the row clear of the sticky header', () => {
      renderRow({ id: `setting-${KEY}` })

      const row = document.getElementById(`setting-${KEY}`)
      expect(row).toBe(screen.getByRole('listitem'))
      expect(row?.className).toContain(SCROLL_MARGIN_CLASS_NAME)
    })

    it('shows the notes across the full row, after the label and field columns', () => {
      renderRow({
        field: <input aria-label="Field" />,
        notes: <RowNotes notes={[{ id: 'note', tone: 'warning', text: 'Needs Static IP turned on' }]} />,
      })

      const [row] = screen.getAllByRole('listitem')
      const [columns, notesBlock] = Array.from(row.children)
      expect(columns).toContainElement(screen.getByRole('textbox', { name: 'Field' }))
      expect(notesBlock).toHaveTextContent('Needs Static IP turned on')
      expect(notesBlock.className).toContain(FIELD_SCROLL_MARGIN_CLASS_NAME)
    })

    it('collapses the notes block when the notes render nothing', () => {
      renderRow({ notes: <RowNotes notes={[]} /> })

      const notesBlock = screen.getByRole('listitem').children[1]
      expect(notesBlock).toBeEmptyDOMElement()
      expect(notesBlock).toHaveClass('empty:hidden')
    })

    it('tabs to the note action after the field note', async () => {
      const { userEvent } = renderRow({
        field: <input aria-label="Field" />,
        fieldNote: <button type="button">Undo</button>,
        notes: (
          <RowNotes
            notes={[
              { id: 'note', tone: 'warning', text: 'Needs it', action: { label: 'Go to setting', onClick: jest.fn() } },
            ]}
          />
        ),
      })

      await userEvent.click(screen.getByRole('textbox', { name: 'Field' }))
      await userEvent.tab()
      expect(screen.getByRole('button', { name: 'Undo' })).toHaveFocus()
      await userEvent.tab()
      expect(screen.getByRole('button', { name: 'Go to setting' })).toHaveFocus()
    })

    it('lets a row with an id fade out when highlighted goes back to undefined', () => {
      const { rerender } = renderRow({ id: `setting-${KEY}`, highlighted: true })

      rerender(
        <ul>
          <Row id={`setting-${KEY}`} label="Allowed source ranges" field={LONG_VALUE} />
        </ul>
      )

      const row = screen.getByRole('listitem')
      expect(row).not.toHaveClass('bg-surface-neutral-subtle')
      expect(row).toHaveClass(
        'transition-colors',
        'motion-reduce:transition-none',
        'first:rounded-t-lg',
        'last:rounded-b-lg'
      )
    })

    it('highlights the row with a background that fades, rounded at the list ends', () => {
      const { rerender } = renderRow({ highlighted: true })

      expect(screen.getByRole('listitem')).toHaveClass(
        'bg-surface-neutral-subtle',
        'transition-colors',
        'motion-reduce:transition-none',
        'first:rounded-t-lg',
        'last:rounded-b-lg'
      )

      rerender(
        <ul>
          <Row label="Allowed source ranges" field={LONG_VALUE} highlighted={false} />
        </ul>
      )

      const row = screen.getByRole('listitem')
      expect(row).not.toHaveClass('bg-surface-neutral-subtle')
      expect(row).toHaveClass('transition-colors', 'motion-reduce:transition-none')
    })
  })

  describe('focus target', () => {
    it('puts the id on the row and lets its label take focus without being in the tab order', () => {
      renderRow({ id: 'setting-nginx' })

      const row = screen.getByRole('listitem')
      expect(row).toHaveAttribute('id', 'setting-nginx')
      const label = document.getElementById('setting-nginx-label') as HTMLElement
      expect(label).toHaveTextContent('Allowed source ranges')
      expect(label).toHaveAttribute('tabindex', '-1')

      act(() => label.focus({ preventScroll: true }))
      expect(label).toHaveFocus()
    })

    it('leaves the label out of focus without an id', () => {
      renderRow()

      expect(screen.getByText('Allowed source ranges')).not.toHaveAttribute('tabindex')
      expect(screen.getByRole('listitem')).not.toHaveAttribute('id')
    })
  })

  describe('highlight', () => {
    const marks = (element: HTMLElement) => Array.from(element.querySelectorAll('mark'), (mark) => mark.textContent)

    it('marks the matched terms in the label, the key and the description', () => {
      renderRow({ id: 'row', highlight: ['source', 'ranges'] })

      expect(marks(document.getElementById('row-label') as HTMLElement)).toEqual(['source', 'ranges'])
      const key = screen.getByRole('button', { name: `Copy ${KEY}` })
      expect(marks(key)).toEqual(['source', 'ranges'])
      // The button lays its children out with a gap: the key and its marks stay one flex item.
      expect(key.children).toHaveLength(1)
      expect(key.firstElementChild).toHaveTextContent(KEY, { normalizeWhitespace: false })
      expect(marks(screen.getByText(/allowed to reach the load balancer/))).toEqual(['ranges'])
    })

    it('marks the open details and use case too, paragraph by paragraph', async () => {
      const { userEvent } = renderRow({
        highlight: ['cidr'],
        details: 'Drops other addresses.\n\nRanges are written in CIDR notation.',
        useCase: 'Allow only your CIDR ranges.',
      })

      await userEvent.click(screen.getByRole('button', { name: 'Details' }))

      expect(marks(screen.getByText(/Ranges are written in/))).toEqual(['CIDR'])
      expect(marks(screen.getByText(/Allow only your/))).toEqual(['CIDR'])
      expect(marks(screen.getByText('Drops other addresses.'))).toEqual([])
    })

    it('leaves a description given as an element as it is', () => {
      renderRow({ highlight: ['ranges'], description: <span>Address ranges, as an element</span> })

      expect(marks(screen.getByText('Address ranges, as an element'))).toEqual([])
    })

    it.each([[undefined], [[]]])('marks nothing with highlight %p', (highlight) => {
      const { container } = renderRow({ highlight })

      expect(container.querySelector('mark')).toBeNull()
      expect(screen.getByRole('button', { name: `Copy ${KEY}` })).toHaveTextContent(KEY)
    })
  })

  describe('flash', () => {
    function FlashHarness({ initialFlash }: { initialFlash: boolean }) {
      const [flash, setFlash] = useState(initialFlash)
      return (
        <>
          <button type="button" onClick={() => setFlash((on) => !on)}>
            Toggle flash
          </button>
          <ul>
            <Row label="Allowed source ranges" field="On" flash={flash} />
          </ul>
        </>
      )
    }

    it('lights the row up for 2 s once flash turns on, then fades it back, also under reduced motion', async () => {
      jest.useFakeTimers()
      const { userEvent } = renderWithProviders(<FlashHarness initialFlash={false} />)
      const row = screen.getByRole('listitem')
      expect(row).not.toHaveClass('bg-surface-brand-subtle')
      expect(row).toHaveClass('transition-colors', 'motion-reduce:transition-none')

      await userEvent.click(screen.getByRole('button', { name: 'Toggle flash' }))
      expect(row).toHaveClass('bg-surface-brand-subtle')

      act(() => jest.advanceTimersByTime(FLASH_DURATION_MS - 1))
      expect(row).toHaveClass('bg-surface-brand-subtle')

      act(() => jest.advanceTimersByTime(1))
      expect(row).not.toHaveClass('bg-surface-brand-subtle')
      expect(screen.getByRole('listitem')).toBe(row)
      expect(FLASH_DURATION_MS).toBe(2000)
    })

    it('lights up when it mounts with flash on, and again after flash turns off and on', async () => {
      jest.useFakeTimers()
      const { userEvent } = renderWithProviders(<FlashHarness initialFlash />)
      const row = screen.getByRole('listitem')
      expect(row).toHaveClass('bg-surface-brand-subtle')

      act(() => jest.advanceTimersByTime(FLASH_DURATION_MS))
      expect(row).not.toHaveClass('bg-surface-brand-subtle')

      const toggle = screen.getByRole('button', { name: 'Toggle flash' })
      await userEvent.click(toggle)
      expect(row).not.toHaveClass('bg-surface-brand-subtle')
      await userEvent.click(toggle)
      expect(row).toHaveClass('bg-surface-brand-subtle')
      expect(screen.getByRole('listitem')).toBe(row)
    })

    it('clears its timer on unmount', () => {
      jest.useFakeTimers()
      const { unmount } = renderRow({ flash: true })
      expect(jest.getTimerCount()).toBeGreaterThan(0)

      unmount()

      expect(jest.getTimerCount()).toBe(0)
    })
  })

  describe('controlled details', () => {
    const DETAILS = 'Drops other addresses.'

    it('opens the details when detailsOpen is true, and asks the caller to close them', async () => {
      const onDetailsOpenChange = jest.fn()
      const { userEvent } = renderRow({ details: DETAILS, detailsOpen: true, onDetailsOpenChange })

      expect(screen.getByText(DETAILS)).toBeVisible()
      await userEvent.click(screen.getByRole('button', { name: 'Hide details' }))

      expect(onDetailsOpenChange).toHaveBeenCalledWith(false)
      expect(screen.getByText(DETAILS)).toBeVisible()
    })

    it('follows the caller when detailsOpen changes', () => {
      const draw = (detailsOpen: boolean) => (
        <ul>
          <Row label="Allowed source ranges" field="On" details={DETAILS} detailsOpen={detailsOpen} />
        </ul>
      )
      const { rerender } = renderWithProviders(draw(false))
      expect(screen.getByRole('button', { name: 'Details' })).toHaveAttribute('aria-expanded', 'false')

      rerender(draw(true))
      expect(screen.getByRole('button', { name: 'Hide details' })).toHaveAttribute('aria-expanded', 'true')
      expect(screen.getByText(DETAILS)).toBeVisible()

      rerender(draw(false))
      expect(screen.queryByText(DETAILS)).not.toBeInTheDocument()
    })

    it('leaves its own state untouched while controlled, so it comes back as it was', async () => {
      const draw = (detailsOpen?: boolean) => (
        <ul>
          <Row label="Allowed source ranges" field="On" details={DETAILS} detailsOpen={detailsOpen} />
        </ul>
      )
      const { userEvent, rerender } = renderWithProviders(draw(false))

      await userEvent.click(screen.getByRole('button', { name: 'Details' }))
      expect(screen.queryByText(DETAILS)).not.toBeInTheDocument()

      rerender(draw(undefined))

      expect(screen.getByRole('button', { name: 'Details' })).toHaveAttribute('aria-expanded', 'false')
      expect(screen.queryByText(DETAILS)).not.toBeInTheDocument()
    })

    it('keeps its own state without detailsOpen, and still reports each toggle', async () => {
      const onDetailsOpenChange = jest.fn()
      const { userEvent } = renderRow({ details: DETAILS, onDetailsOpenChange })

      await userEvent.click(screen.getByRole('button', { name: 'Details' }))
      expect(screen.getByText(DETAILS)).toBeVisible()
      await userEvent.click(screen.getByRole('button', { name: 'Hide details' }))

      expect(screen.queryByText(DETAILS)).not.toBeInTheDocument()
      expect(onDetailsOpenChange.mock.calls).toEqual([[true], [false]])
    })
  })
})
