import { type ClusterAdvancedSettingDefinition, type ClusterAdvancedSettings } from 'qovery-typescript-axios'
import { useState } from 'react'
import { act, fireEvent, renderWithProviders, screen, within } from '@qovery/shared/util-tests'
import { type AdvancedSettingsPageRow, buildAdvancedSettingsPage } from './build-advanced-settings-page'
import {
  CPU_THRESHOLD,
  FLOW_LOGS_RETENTION,
  IMAGE_RETENTION,
  LOG_RETENTION,
  PLECO_TTL,
  PROXY_CPU_REQUEST,
  REQUEST_TIMEOUT,
  RETRY_TIMEOUT,
} from './number-fixtures'
import { defaultOf } from './setting-codec'
import { pendingChanges, useAdvancedSettingsDrafts } from './setting-drafts'
import { REVEAL_DELAY_MS } from './setting-number-field'
import { SettingRow } from './setting-row'

function pageRow(
  definition: ClusterAdvancedSettingDefinition,
  saved: unknown,
  overrides: Partial<AdvancedSettingsPageRow> = {}
): AdvancedSettingsPageRow {
  return {
    key: definition.key,
    label: definition.label ?? definition.key,
    valueText: String(saved),
    unsupported: false,
    saved,
    default: defaultOf(definition, undefined),
    definition,
    editable: true,
    ...overrides,
  }
}

function Page({ rows }: { rows: AdvancedSettingsPageRow[] }) {
  const [drafts, dispatch] = useAdvancedSettingsDrafts('cluster-id')
  const [announcement, setAnnouncement] = useState('')

  return (
    <>
      <div role="status" data-testid="page-status">
        {announcement}
      </div>
      <output data-testid="pending">{JSON.stringify(pendingChanges(drafts, rows))}</output>
      <ul>
        {rows.map((row) => (
          <SettingRow key={row.key} row={row} draft={drafts[row.key]} dispatch={dispatch} announce={setAnnouncement} />
        ))}
      </ul>
    </>
  )
}

const renderRows = (...rows: AdvancedSettingsPageRow[]) => renderWithProviders(<Page rows={rows} />)
const field = (label: string) => screen.getByLabelText(label, { selector: 'input' })
const rowOf = (label: string) => field(label).closest('li') as HTMLElement
const pending = () => JSON.parse(screen.getByTestId('pending').textContent ?? '{}')
const NOTHING_PENDING = { values: {}, invalid: [], stale: [] }

describe('SettingNumberField', () => {
  afterEach(() => {
    jest.useRealTimers()
  })

  it('shows the unit beside the field, in the singular for 1', async () => {
    const { userEvent } = renderRows(pageRow(REQUEST_TIMEOUT, 300), pageRow(CPU_THRESHOLD, 0.8))

    expect(field('Request timeout')).toHaveValue('300')
    expect(within(rowOf('Request timeout')).getByText('seconds')).toHaveClass('shrink-0', 'text-neutral-subtle')
    expect(field('Scale on CPU above')).toHaveValue('80')
    expect(within(rowOf('Scale on CPU above')).getByText('%')).toBeInTheDocument()

    await userEvent.clear(field('Request timeout'))
    await userEvent.type(field('Request timeout'), '1')

    expect(within(rowOf('Request timeout')).getByText('second')).toBeInTheDocument()
  })

  it('writes the unit and the limit error in the singular for -1', async () => {
    const { userEvent } = renderRows(pageRow(PLECO_TTL, -1))
    const input = field('Pleco resources ttl')

    expect(within(rowOf('Pleco resources ttl')).getByText('second')).toBeInTheDocument()

    await userEvent.clear(input)
    await userEvent.type(input, '-2')
    await userEvent.tab()

    expect(within(rowOf('Pleco resources ttl')).getByText('Must be -1 second or more.')).toBeInTheDocument()
    expect(within(rowOf('Pleco resources ttl')).getByText('seconds')).toBeInTheDocument()
  })

  it.each([
    ['a no-break space', '1\u00A0000'],
    ['a narrow no-break space', '1\u202F000'],
  ])('reads a pasted number grouped with %s', async (_, text) => {
    const { userEvent } = renderRows(pageRow(REQUEST_TIMEOUT, 300))
    const input = field('Request timeout')

    await userEvent.clear(input)
    await userEvent.paste(text)
    await userEvent.tab()

    expect(screen.queryByText('Enter a number.')).not.toBeInTheDocument()
    expect(pending().values).toEqual({ [REQUEST_TIMEOUT.key]: 1000 })
  })

  it('is a text input with the keyboard its limits allow', () => {
    renderRows(pageRow(REQUEST_TIMEOUT, 300), pageRow(PLECO_TTL, 3600))

    expect(field('Request timeout')).toHaveAttribute('type', 'text')
    expect(field('Request timeout')).toHaveAttribute('inputmode', 'numeric')
    expect(field('Pleco resources ttl')).toHaveAttribute('inputmode', 'text')
  })

  describe('on the wheel or the arrow keys', () => {
    const elementScrollIntoView = Element.prototype.scrollIntoView

    beforeEach(() => {
      // jsdom has no scrollIntoView, which the Common values menu that Down opens calls
      Element.prototype.scrollIntoView = jest.fn()
    })

    afterEach(() => {
      Element.prototype.scrollIntoView = elementScrollIntoView
    })

    it.each([
      ['with common values', REQUEST_TIMEOUT, 300, 'Request timeout'],
      ['without common values', RETRY_TIMEOUT, 5, 'Timeout per attempt'],
    ])('changes nothing on a field %s', async (_, definition, saved, label) => {
      const { userEvent } = renderRows(pageRow(definition, saved))
      const input = field(label)

      await userEvent.click(input)
      await userEvent.keyboard('{ArrowUp}{ArrowUp}{ArrowDown}')
      // userEvent has no wheel action: the event is dispatched directly
      fireEvent.wheel(input, { deltaY: -100 })

      expect(input).toHaveValue(String(saved))
      expect(within(rowOf(label)).queryByText('Unsaved')).not.toBeInTheDocument()
      expect(pending()).toEqual(NOTHING_PENDING)
    })

    it('opens nothing on a field without common values', async () => {
      const { userEvent } = renderRows(pageRow(RETRY_TIMEOUT, 5))
      const input = field('Timeout per attempt')

      await userEvent.click(input)
      await userEvent.keyboard('{ArrowUp}{ArrowUp}{ArrowDown}')
      fireEvent.wheel(input, { deltaY: -100 })

      expect(input).toHaveValue('5')
      expect(input).not.toHaveAttribute('aria-expanded')
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    })
  })

  describe('error timing', () => {
    it('shows the error 500 ms after the last keystroke, and clears it at once when valid', async () => {
      jest.useFakeTimers()
      const { userEvent } = renderRows(pageRow(PROXY_CPU_REQUEST, 500))
      const input = field('Proxy CPU request')

      await userEvent.clear(input)
      await userEvent.type(input, '5')
      act(() => jest.advanceTimersByTime(REVEAL_DELAY_MS - 1))

      expect(screen.queryByText('Must be 100 mCPU or more.')).not.toBeInTheDocument()
      expect(input).not.toHaveAttribute('aria-invalid')

      act(() => jest.advanceTimersByTime(1))

      expect(screen.getByText('Must be 100 mCPU or more.')).toHaveClass('text-negative')
      expect(input).toHaveAttribute('aria-invalid', 'true')
      expect(input).toHaveAccessibleDescription('mCPU Must be 100 mCPU or more.')

      await userEvent.type(input, '0')

      expect(screen.getByText('Must be 100 mCPU or more.')).toBeInTheDocument()

      await userEvent.type(input, '0')

      expect(screen.queryByText('Must be 100 mCPU or more.')).not.toBeInTheDocument()
      expect(input).not.toHaveAttribute('aria-invalid')
      expect(REVEAL_DELAY_MS).toBe(500)
    })

    it('waits again after each keystroke', async () => {
      jest.useFakeTimers()
      const { userEvent } = renderRows(pageRow(PROXY_CPU_REQUEST, 500))
      const input = field('Proxy CPU request')

      await userEvent.clear(input)
      await userEvent.type(input, '1')
      act(() => jest.advanceTimersByTime(400))
      await userEvent.type(input, '0')
      act(() => jest.advanceTimersByTime(400))

      expect(screen.queryByText('Must be 100 mCPU or more.')).not.toBeInTheDocument()

      await userEvent.type(input, '0')
      act(() => jest.advanceTimersByTime(REVEAL_DELAY_MS))

      expect(screen.queryByText(/^Must be/)).not.toBeInTheDocument()
      expect(pending().values).toEqual({ [PROXY_CPU_REQUEST.key]: 100 })
    })

    it('shows the error on blur, linked to the input', async () => {
      const { userEvent } = renderRows(pageRow(REQUEST_TIMEOUT, 300))
      const input = field('Request timeout')

      await userEvent.clear(input)
      await userEvent.type(input, '5 MB')

      expect(screen.queryByText('Enter a number.')).not.toBeInTheDocument()

      await userEvent.tab()

      const error = screen.getByText('Enter a number.')
      expect(input).toHaveAttribute('aria-invalid', 'true')
      expect(input.getAttribute('aria-describedby')?.split(' ')).toContain(error.id)
      expect(pending().invalid).toEqual([REQUEST_TIMEOUT.key])
    })
  })

  describe('meaning line', () => {
    it('shows the plain time of the value, and follows the typing', async () => {
      const { userEvent } = renderRows(pageRow(REQUEST_TIMEOUT, 300))
      const input = field('Request timeout')

      expect(within(rowOf('Request timeout')).getByText('5 minutes')).toBeInTheDocument()
      expect(input).toHaveAccessibleDescription('seconds 5 minutes')

      await userEvent.clear(input)
      await userEvent.type(input, '1.5m')

      expect(within(rowOf('Request timeout')).getByText('1 minute 30 seconds')).toBeInTheDocument()
      expect(pending().values).toEqual({ [REQUEST_TIMEOUT.key]: 90 })

      await userEvent.type(input, 'x')

      expect(within(rowOf('Request timeout')).queryByText('1 minute 30 seconds')).not.toBeInTheDocument()
    })

    it("shows the special value's label", () => {
      renderRows(pageRow(PLECO_TTL, -1))

      expect(within(rowOf('Pleco resources ttl')).getByText('Off')).toBeInTheDocument()
    })

    it("shows the API's zero sentence at 0", async () => {
      const { userEvent } = renderRows(pageRow(FLOW_LOGS_RETENTION, 30))

      await userEvent.clear(field('Flow log retention'))
      await userEvent.type(field('Flow log retention'), '0')

      expect(within(rowOf('Flow log retention')).getByText('Kept forever')).toBeInTheDocument()
    })

    it("shows the when_unset text once cleared, with the placeholder 'Not set', and sends null", async () => {
      const { userEvent } = renderRows(pageRow(REQUEST_TIMEOUT, 300))
      const input = field('Request timeout')

      await userEvent.clear(input)

      expect(input).toHaveAttribute('placeholder', 'Not set')
      expect(within(rowOf('Request timeout')).getByText('Default of the gateway')).toBeInTheDocument()
      expect(pending().values).toEqual({ [REQUEST_TIMEOUT.key]: null })
    })

    it('puts the meaning line between the error and the Was line', async () => {
      const { userEvent } = renderRows(pageRow(REQUEST_TIMEOUT, 300))

      await userEvent.clear(field('Request timeout'))
      await userEvent.type(field('Request timeout'), '600')

      const note = within(rowOf('Request timeout')).getByText('10 minutes').parentElement as HTMLElement
      expect(note).toHaveTextContent(/^10 minutesWas: 300 seconds \(5 minutes\)Undo/)
      expect(within(rowOf('Request timeout')).getByText('Unsaved')).toBeInTheDocument()
      expect(screen.getByTestId('page-status')).toHaveTextContent('Request timeout: unsaved change')
    })
  })

  describe('no change made by looking', () => {
    it.each([
      ['a stored 30.5 days', IMAGE_RETENTION, 2635200, 'Delete unused images after', '30.5'],
      ['a noisy fraction', CPU_THRESHOLD, 0.800000011920929, 'Scale on CPU above', '80'],
      ['a number stored as text', REQUEST_TIMEOUT, '300', 'Request timeout', '300'],
    ])('sends nothing for %s focused, left or retyped', async (_, definition, saved, label, shown) => {
      const { userEvent } = renderRows(pageRow(definition, saved))
      const input = field(label)

      expect(input).toHaveValue(shown)
      await userEvent.click(input)
      await userEvent.tab()
      await userEvent.clear(input)
      await userEvent.type(input, shown)
      await userEvent.tab()

      expect(input).toHaveValue(shown)
      expect(within(rowOf(label)).queryByText('Unsaved')).not.toBeInTheDocument()
      expect(pending()).toEqual(NOTHING_PENDING)
    })

    it('shows no Unsaved for "1 000" on a saved 1000, and shows the saved text again on blur', async () => {
      const { userEvent } = renderRows(pageRow(REQUEST_TIMEOUT, 1000))
      const input = field('Request timeout')

      await userEvent.clear(input)
      await userEvent.type(input, '1 000')

      expect(input).toHaveValue('1 000')
      expect(within(rowOf('Request timeout')).queryByText('Unsaved')).not.toBeInTheDocument()
      expect(within(rowOf('Request timeout')).queryByText(/^Was:/)).not.toBeInTheDocument()
      expect(pending()).toEqual(NOTHING_PENDING)

      await userEvent.tab()

      expect(input).toHaveValue('1000')
    })
  })

  describe('clearing a setting that cannot be unset', () => {
    it('asks for a value, keeps Undo and offers Reset, and never puts the default back by itself', async () => {
      const { userEvent } = renderRows(pageRow(LOG_RETENTION, 4))
      const input = field('Application log retention')
      const row = rowOf('Application log retention')

      await userEvent.clear(input)
      await userEvent.tab()

      expect(input).toHaveValue('')
      expect(input).not.toHaveAttribute('placeholder')
      expect(within(row).getByText('Enter a value.')).toBeInTheDocument()
      expect(within(row).getByText('Was: 4 weeks (about 1 month)')).toBeInTheDocument()
      expect(within(row).getByText('Default: 12 weeks (about 3 months)')).toBeInTheDocument()
      expect(within(row).getByRole('button', { name: 'Undo' })).toBeInTheDocument()
      expect(pending()).toEqual({ values: {}, invalid: [LOG_RETENTION.key], stale: [] })

      await userEvent.click(within(row).getByRole('button', { name: 'Reset' }))

      expect(input).toHaveValue('12')
      expect(input).toHaveFocus()
      expect(within(row).queryByText('Enter a value.')).not.toBeInTheDocument()
      expect(pending().values).toEqual({ [LOG_RETENTION.key]: 12 })
      expect(screen.getByTestId('page-status')).toHaveTextContent(
        'Application log retention: reset to 12 weeks (about 3 months), unsaved'
      )
    })
  })

  it('shows a locked number row as its formatted value and reason, with no field', () => {
    const page = buildAdvancedSettingsPage({
      definitions: {
        categories: [{ id: 'traffic', title: 'Traffic', topics: [{ id: 'gateway_capacity', title: 'Capacity' }] }],
        settings: [CPU_THRESHOLD],
      },
      context: { settings: [{ key: CPU_THRESHOLD.key, editable: false, locked_reason: 'Managed outside Qovery.' }] },
      values: { [CPU_THRESHOLD.key]: 0.8 } as ClusterAdvancedSettings,
      cluster: { cloud_provider: 'AWS', kubernetes: 'MANAGED' },
    })
    renderRows(...page.flatMap(({ topics }) => topics.flatMap(({ rows }) => rows)))

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.getByText('80%')).toBeInTheDocument()
    expect(screen.getByText('Managed outside Qovery.')).toBeInTheDocument()
  })

  it('shows a stored value outside the limits as it is, with no error until edited', async () => {
    const { userEvent } = renderRows(pageRow(PROXY_CPU_REQUEST, 5000))
    const input = field('Proxy CPU request')

    expect(input).toHaveValue('5000')
    expect(input).not.toHaveAttribute('aria-invalid')
    await userEvent.click(input)
    await userEvent.tab()
    expect(screen.queryByText(/^Must be/)).not.toBeInTheDocument()

    await userEvent.type(input, '0')
    await userEvent.tab()

    expect(screen.getByText('Must be 4000 mCPU or less.')).toBeInTheDocument()
  })
})
