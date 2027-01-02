import { type ClusterAdvancedSettingDefinition } from 'qovery-typescript-axios'
import { useState } from 'react'
import { act, renderWithProviders, screen, within } from '@qovery/shared/util-tests'
import { type AdvancedSettingsPageRow } from './build-advanced-settings-page'
import { COMMON_VALUES_HEADER, commonValueOptions } from './number-common-values'
import {
  CPU_THRESHOLD,
  IMAGE_RETENTION,
  LOG_RETENTION,
  MAX_INSTANCES,
  MIN_INSTANCES,
  PLECO_TTL,
  REQUEST_TIMEOUT,
  RETRY_TIMEOUT,
} from './number-fixtures'
import { defaultOf } from './setting-codec'
import {
  type DraftAction,
  pairErrors,
  pairRowsByKey,
  pendingChanges,
  useAdvancedSettingsDrafts,
} from './setting-drafts'
import { SettingRow } from './setting-row'

const CPU_THRESHOLD_WITH_VALUES: ClusterAdvancedSettingDefinition = {
  ...CPU_THRESHOLD,
  common_values: [
    { value: 0.6, explanation: 'Scales early' },
    { value: 0.8, explanation: 'Scales late' },
  ],
}

const PLECO_TTL_WITH_VALUES: ClusterAdvancedSettingDefinition = {
  ...PLECO_TTL,
  common_values: [
    { value: -1, explanation: 'Nothing is deleted' },
    { value: 86400, explanation: '' },
  ],
}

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

function Page({ rows, onAction }: { rows: AdvancedSettingsPageRow[]; onAction?: (action: DraftAction) => void }) {
  const [drafts, dispatchDraft] = useAdvancedSettingsDrafts('cluster-id')
  const dispatch = (action: DraftAction) => {
    onAction?.(action)
    dispatchDraft(action)
  }
  const [announcement, setAnnouncement] = useState('')
  const pairs = pairRowsByKey(rows)
  const errorsOfPairs = pairErrors(drafts, rows)

  return (
    <>
      <div role="status" data-testid="page-status">
        {announcement}
      </div>
      <output data-testid="pending">{JSON.stringify(pendingChanges(drafts, rows))}</output>
      <ul>
        {rows.map((row) => (
          <SettingRow
            key={row.key}
            row={row}
            draft={drafts[row.key]}
            pair={pairs[row.key]}
            pairError={errorsOfPairs[row.key]}
            dispatch={dispatch}
            announce={setAnnouncement}
          />
        ))}
      </ul>
    </>
  )
}

const renderRows = (...rows: AdvancedSettingsPageRow[]) => renderWithProviders(<Page rows={rows} />)
const combobox = (label: string) => screen.getByRole('combobox', { name: label })
const arrow = (label: string) => screen.getByRole('button', { name: `Common values for ${label}` })
const rowOf = (label: string) =>
  within(screen.getByLabelText(label, { selector: 'input' }).closest('li') as HTMLElement)
const options = () => screen.getAllByRole('option')
const activeOption = () => screen.getByRole('option', { selected: true })
const pending = () => JSON.parse(screen.getByTestId('pending').textContent ?? '{}')

describe('commonValueOptions', () => {
  it('gives each value through the shared formatter, with its explanation, and "Most chosen" on most_chosen', () => {
    expect(commonValueOptions(REQUEST_TIMEOUT, defaultOf(REQUEST_TIMEOUT, undefined))).toEqual([
      { text: '10', title: '10 seconds', explanation: 'Fail fast, for quick APIs', badges: [] },
      { text: '60', title: '60 seconds (1 minute)', explanation: 'One minute', badges: ['Most chosen'] },
      { text: '120', title: '120 seconds (2 minutes)', explanation: '2 minutes', badges: [] },
      { text: '300', title: '300 seconds (5 minutes)', explanation: '5 minutes, for exports and uploads', badges: [] },
      { text: '900', title: '900 seconds (15 minutes)', explanation: '15 minutes, for very long reports', badges: [] },
    ])
  })

  it('puts "Default" on the default value, before "Most chosen"', () => {
    const definition = { ...LOG_RETENTION, most_chosen: 12 }

    expect(commonValueOptions(definition, defaultOf(definition, undefined)).map(({ badges }) => badges)).toEqual([
      [],
      ['Default', 'Most chosen'],
      [],
      [],
    ])
  })

  it('puts no "Default" on a default that is uncertain', () => {
    const settingDefault = defaultOf(LOG_RETENTION, { default: 12, default_uncertain: true })

    expect(commonValueOptions(LOG_RETENTION, settingDefault).flatMap(({ badges }) => badges)).toEqual([])
  })

  it('gives a fraction in percents and a display unit in days, as the field shows them', () => {
    expect(
      commonValueOptions(CPU_THRESHOLD_WITH_VALUES, defaultOf(CPU_THRESHOLD_WITH_VALUES, undefined)).map(
        ({ text, title }) => [text, title]
      )
    ).toEqual([
      ['60', '60%'],
      ['80', '80%'],
    ])
    expect(commonValueOptions(IMAGE_RETENTION, defaultOf(IMAGE_RETENTION, undefined))).toEqual([
      { text: '30', title: '30 days (about 1 month)', explanation: 'Lowest storage cost', badges: [] },
      { text: '90', title: '90 days (about 3 months)', explanation: 'About 3 months of rollbacks', badges: [] },
      { text: '365', title: '365 days (1 year)', explanation: 'One year of rollbacks', badges: ['Default'] },
    ])
  })

  it('shows the real value beside a special value only, and no explanation for an empty one', () => {
    expect(commonValueOptions(PLECO_TTL_WITH_VALUES, defaultOf(PLECO_TTL_WITH_VALUES, undefined))).toEqual([
      { text: '-1', title: 'Off', explanation: 'Nothing is deleted', specialText: '-1', badges: ['Default'] },
      { text: '86400', title: '86400 seconds (1 day)', explanation: undefined, badges: [] },
    ])
  })

  it('reads a null value as the when_unset text, else "Not set"', () => {
    const withUnset = { ...REQUEST_TIMEOUT, common_values: [{ value: null, explanation: 'Left to the gateway' }] }
    const withoutUnset = { ...withUnset, when_unset: '' }

    expect(commonValueOptions(withUnset, defaultOf(withUnset, undefined))).toEqual([
      { text: null, title: 'Default of the gateway', explanation: 'Left to the gateway', badges: ['Default'] },
    ])
    expect(commonValueOptions(withoutUnset, defaultOf(withoutUnset, undefined))[0].title).toBe('Not set')
  })
})

describe('NumberCommonValues', () => {
  const scrollIntoView = jest.fn()
  const elementScrollIntoView = Element.prototype.scrollIntoView

  beforeAll(() => {
    Element.prototype.scrollIntoView = scrollIntoView
  })

  afterAll(() => {
    Element.prototype.scrollIntoView = elementScrollIntoView
  })

  beforeEach(() => {
    scrollIntoView.mockClear()
  })

  it('shows the arrow only on a field with common values, and never on a locked row', () => {
    renderRows(
      pageRow(REQUEST_TIMEOUT, 300),
      pageRow(RETRY_TIMEOUT, 5),
      pageRow(LOG_RETENTION, 12, { editable: false, valueText: '12 weeks (about 3 months)' })
    )

    expect(arrow('Request timeout')).toBeInTheDocument()
    expect(combobox('Request timeout')).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('textbox', { name: 'Timeout per attempt' })).not.toHaveAttribute('role')
    expect(screen.queryByRole('button', { name: 'Common values for Timeout per attempt' })).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Common values for Application log retention' })
    ).not.toBeInTheDocument()
    expect(screen.getAllByRole('combobox')).toHaveLength(1)
  })

  it('opens from the arrow with the header and no search, and keeps the focus in the input', async () => {
    const { userEvent } = renderRows(pageRow(REQUEST_TIMEOUT, 300))
    const input = combobox('Request timeout')

    await userEvent.click(arrow('Request timeout'))

    expect(input).toHaveFocus()
    expect(input).toHaveAttribute('aria-expanded', 'true')
    const listbox = screen.getByRole('listbox', { name: COMMON_VALUES_HEADER })
    expect(input).toHaveAttribute('aria-controls', listbox.id)
    expect(screen.getByText(COMMON_VALUES_HEADER)).toHaveClass('bg-surface-neutral-subtle', 'text-sm', 'text-neutral')
    expect(screen.queryAllByRole('textbox')).toHaveLength(0)
    expect(options()).toHaveLength(5)
    expect(activeOption()).toHaveTextContent('300 seconds (5 minutes)')
    expect(within(options()[1]).getByText('Most chosen')).toHaveClass('font-medium')
    expect(within(options()[1]).getByText('One minute')).toHaveClass('text-ssm', 'text-neutral-subtle')
  })

  it('leaves the popup state to the input: no dialog in the menu and none on the arrow', async () => {
    const { userEvent } = renderRows(pageRow(REQUEST_TIMEOUT, 300))

    await userEvent.click(arrow('Request timeout'))

    expect(screen.getByRole('listbox')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(arrow('Request timeout')).toHaveAttribute('tabindex', '-1')
    expect(arrow('Request timeout')).not.toHaveAttribute('aria-expanded')
    expect(arrow('Request timeout')).not.toHaveAttribute('aria-haspopup')
    expect(arrow('Request timeout')).not.toHaveAttribute('aria-controls')
  })

  it('opens on Down with the first option active when the value is not among them', async () => {
    const { userEvent } = renderRows(pageRow(REQUEST_TIMEOUT, 45))
    const input = combobox('Request timeout')

    await userEvent.click(input)
    await userEvent.keyboard('{ArrowDown}')

    expect(input).toHaveAttribute('aria-expanded', 'true')
    expect(activeOption()).toHaveTextContent('10 seconds')
    expect(activeOption()).toHaveClass('bg-surface-brand-component')
    expect(within(activeOption()).getByText('10 seconds')).toHaveClass('text-brand')
    expect(input).toHaveAttribute('aria-activedescendant', activeOption().id)
    expect(input).toHaveValue('45')
  })

  it('moves with Down and Up, and scrolls the active option into view', async () => {
    const { userEvent } = renderRows(pageRow(REQUEST_TIMEOUT, 45))
    const input = combobox('Request timeout')

    await userEvent.click(input)
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}')
    expect(activeOption()).toHaveTextContent('120 seconds')

    await userEvent.keyboard('{ArrowUp}')
    expect(activeOption()).toHaveTextContent('60 seconds')
    expect(input).toHaveAttribute('aria-activedescendant', activeOption().id)
    expect(scrollIntoView).toHaveBeenLastCalledWith({ block: 'nearest' })
    expect(input).toHaveValue('45')
  })

  it('moves to the last option with End and the first with Home', async () => {
    const { userEvent } = renderRows(pageRow(REQUEST_TIMEOUT, 45))

    await userEvent.click(combobox('Request timeout'))
    await userEvent.keyboard('{ArrowDown}{End}')
    expect(activeOption()).toHaveTextContent('900 seconds')

    await userEvent.keyboard('{Home}')
    expect(activeOption()).toHaveTextContent('10 seconds')
  })

  it('picks the active option on Enter: it writes the shown text and makes one change', async () => {
    const { userEvent } = renderRows(pageRow(REQUEST_TIMEOUT, 45))
    const input = combobox('Request timeout')

    await userEvent.click(input)
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}')

    expect(input).toHaveValue('60')
    expect(input).toHaveFocus()
    expect(input).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(pending()).toEqual({ values: { [REQUEST_TIMEOUT.key]: 60 }, invalid: [], stale: [] })
    expect(rowOf('Request timeout').getByText('Unsaved')).toBeInTheDocument()
    expect(screen.getByTestId('page-status')).toHaveTextContent('Request timeout: unsaved change')
  })

  it('closes on Escape and keeps the focus and the value', async () => {
    const { userEvent } = renderRows(pageRow(REQUEST_TIMEOUT, 45))
    const input = combobox('Request timeout')

    await userEvent.click(input)
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{Escape}')

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(input).toHaveAttribute('aria-expanded', 'false')
    expect(input).not.toHaveAttribute('aria-activedescendant')
    expect(input).toHaveFocus()
    expect(input).toHaveValue('45')
    expect(pending().values).toEqual({})
  })

  it('closes when the person types', async () => {
    const { userEvent } = renderRows(pageRow(REQUEST_TIMEOUT, 45))
    const input = combobox('Request timeout')

    await userEvent.click(arrow('Request timeout'))
    await userEvent.type(input, '0')

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(input).toHaveValue('450')
  })

  it('picks an option on click', async () => {
    const { userEvent } = renderRows(pageRow(REQUEST_TIMEOUT, 45))

    await userEvent.click(arrow('Request timeout'))
    await userEvent.click(screen.getByRole('option', { name: /^300 seconds/ }))

    expect(combobox('Request timeout')).toHaveValue('300')
    expect(combobox('Request timeout')).toHaveFocus()
    expect(pending().values).toEqual({ [REQUEST_TIMEOUT.key]: 300 })
  })

  it('holds the mouse down on an option only, so the list scrollbar can be dragged', async () => {
    const { userEvent } = renderRows(pageRow(REQUEST_TIMEOUT, 45))
    const mouseDownIsPrevented = (element: Element) => {
      let allowed = true
      act(() => {
        allowed = element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
      })
      return !allowed
    }

    await userEvent.click(arrow('Request timeout'))

    expect(mouseDownIsPrevented(options()[0])).toBe(true)
    expect(mouseDownIsPrevented(screen.getByRole('listbox'))).toBe(false)
    expect(mouseDownIsPrevented(screen.getByText(COMMON_VALUES_HEADER))).toBe(false)
  })

  it('keeps the menu open and the focus in the input after a click on the header or the list', async () => {
    const { userEvent } = renderRows(pageRow(REQUEST_TIMEOUT, 45))
    const input = combobox('Request timeout')

    await userEvent.click(arrow('Request timeout'))
    await userEvent.click(screen.getByText(COMMON_VALUES_HEADER))
    await userEvent.click(screen.getByRole('listbox'))

    expect(input).toHaveFocus()
    expect(input).toHaveAttribute('aria-expanded', 'true')
    expect(rowOf('Request timeout').queryByText('Unsaved')).not.toBeInTheDocument()

    await userEvent.keyboard('{End}')
    expect(activeOption()).toHaveTextContent('900 seconds')

    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(input).toHaveFocus()
    expect(input).toHaveValue('45')
  })

  it('writes a percent pick of 0.8 as 80 and makes the pending change 0.8', async () => {
    const { userEvent } = renderRows(pageRow(CPU_THRESHOLD_WITH_VALUES, 0.6))

    await userEvent.click(arrow('Scale on CPU above'))
    await userEvent.click(screen.getByRole('option', { name: /^80%/ }))

    expect(combobox('Scale on CPU above')).toHaveValue('80')
    expect(pending().values).toEqual({ [CPU_THRESHOLD.key]: 0.8 })
  })

  it('writes a duration pick in the unit the field shows', async () => {
    const { userEvent } = renderRows(pageRow(IMAGE_RETENTION, 31536000))

    await userEvent.click(arrow('Delete unused images after'))
    await userEvent.click(screen.getByRole('option', { name: /Lowest storage cost/ }))

    expect(combobox('Delete unused images after')).toHaveValue('30')
    expect(pending().values).toEqual({ [IMAGE_RETENTION.key]: 2592000 })
  })

  it('shows the real value in mono beside a special value only', async () => {
    const { userEvent } = renderRows(pageRow(PLECO_TTL_WITH_VALUES, 3600))

    await userEvent.click(arrow('Pleco resources ttl'))

    expect(within(options()[0]).getByText('-1')).toHaveClass('font-code', 'text-ssm', 'text-neutral-subtle')
    expect(within(options()[1]).queryByText('86400')).not.toBeInTheDocument()
    expect(options()[1].querySelector('p')).toBeNull()

    await userEvent.click(options()[0])

    expect(combobox('Pleco resources ttl')).toHaveValue('-1')
    expect(pending().values).toEqual({ [PLECO_TTL.key]: -1 })
  })

  it('clears an error already shown when a value is picked, and shows none once the field is left', async () => {
    const { userEvent } = renderRows(pageRow(REQUEST_TIMEOUT, 45))
    const input = combobox('Request timeout')

    await userEvent.clear(input)
    await userEvent.type(input, 'abc')
    await userEvent.tab()
    expect(rowOf('Request timeout').getByText('Enter a number.')).toBeInTheDocument()

    await userEvent.click(arrow('Request timeout'))
    await userEvent.click(screen.getByRole('option', { name: /^120 seconds/ }))
    expect(rowOf('Request timeout').queryByText('Enter a number.')).not.toBeInTheDocument()
    expect(input).not.toHaveAttribute('aria-invalid')

    await userEvent.tab()
    expect(rowOf('Request timeout').queryByText(/^(Enter|Must)/)).not.toBeInTheDocument()
    expect(pending().values).toEqual({ [REQUEST_TIMEOUT.key]: 120 })
  })

  it('shows the pair error on both rows once the field is left after a pick that breaks the pair', async () => {
    const { userEvent } = renderRows(pageRow(MIN_INSTANCES, 1), pageRow(MAX_INSTANCES, 3))
    const input = combobox('Minimum gateway instances')

    await userEvent.click(arrow('Minimum gateway instances'))
    await userEvent.click(screen.getByRole('option', { name: /Ready for sudden traffic/ }))

    expect(input).toHaveValue('5')
    expect(screen.queryByText(/^Must not be/)).not.toBeInTheDocument()

    await userEvent.tab()

    expect(rowOf('Minimum gateway instances').getByText('Must not be above the maximum (3).')).toBeInTheDocument()
    expect(rowOf('Maximum gateway instances').getByText('Must not be below the minimum (5).')).toBeInTheDocument()
    expect(pending()).toEqual({ values: {}, invalid: [MIN_INSTANCES.key], stale: [] })
  })

  describe('the null common value', () => {
    const withUnset: ClusterAdvancedSettingDefinition = {
      ...REQUEST_TIMEOUT,
      common_values: [
        { value: 60, explanation: 'One minute' },
        { value: null, explanation: 'Left to the gateway' },
      ],
    }
    const withoutUnset: ClusterAdvancedSettingDefinition = { ...withUnset, when_unset: '' }

    const expectNotSetPick = (actions: DraftAction[]) => {
      const input = combobox('Request timeout')
      expect(input).toHaveValue('')
      expect(input).toHaveAttribute('placeholder', 'Not set')
      expect(actions.filter(({ type }) => type === 'edit')).toEqual([
        expect.objectContaining({ type: 'edit', input: { type: 'number', text: null } }),
      ])
      expect(pending()).toEqual({ values: { [REQUEST_TIMEOUT.key]: null }, invalid: [], stale: [] })
      expect(rowOf('Request timeout').getByText('Unsaved')).toBeInTheDocument()
      expect(rowOf('Request timeout').queryByText(/^(Enter|Must)/)).not.toBeInTheDocument()
      expect(input).not.toHaveAttribute('aria-invalid')
    }

    it('reads as the when_unset text and, picked with the mouse, makes one not-set change with no error', async () => {
      const actions: DraftAction[] = []
      const { userEvent } = renderWithProviders(
        <Page rows={[pageRow(withUnset, 300)]} onAction={(action) => actions.push(action)} />
      )

      await userEvent.click(arrow('Request timeout'))
      const option = screen.getByRole('option', { name: /Left to the gateway/ })
      expect(within(option).getByText('Default of the gateway')).toBeInTheDocument()

      await userEvent.click(option)
      expectNotSetPick(actions)

      await userEvent.tab()
      expectNotSetPick(actions)
    })

    it('reads as "Not set" without a when_unset text and, picked with Enter, makes one not-set change with no error', async () => {
      const actions: DraftAction[] = []
      const { userEvent } = renderWithProviders(
        <Page rows={[pageRow(withoutUnset, 300)]} onAction={(action) => actions.push(action)} />
      )

      await userEvent.click(combobox('Request timeout'))
      await userEvent.keyboard('{ArrowDown}{ArrowDown}')
      expect(within(activeOption()).getByText('Not set')).toBeInTheDocument()
      expect(activeOption()).toHaveTextContent('Left to the gateway')

      await userEvent.keyboard('{Enter}')
      expectNotSetPick(actions)

      await userEvent.tab()
      expectNotSetPick(actions)
    })
  })

  it('makes no change when the saved value is picked', async () => {
    const { userEvent } = renderRows(pageRow(REQUEST_TIMEOUT, 300))

    await userEvent.click(arrow('Request timeout'))
    await userEvent.keyboard('{Enter}')

    expect(combobox('Request timeout')).toHaveValue('300')
    expect(rowOf('Request timeout').queryByText('Unsaved')).not.toBeInTheDocument()
    expect(pending().values).toEqual({})
  })
})
