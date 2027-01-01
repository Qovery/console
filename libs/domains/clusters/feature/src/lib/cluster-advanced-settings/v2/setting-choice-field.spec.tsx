import { type ClusterAdvancedSettingDefinition } from 'qovery-typescript-axios'
import { useState } from 'react'
import { renderWithProviders, screen, within } from '@qovery/shared/util-tests'
import { type AdvancedSettingsPageRow } from './build-advanced-settings-page'
import { SettingChoiceField } from './setting-choice-field'
import { allChoiceLines, choiceTitle } from './setting-choices'
import {
  CLUSTER_PROFILE,
  EKS_LOGS_TYPES,
  KAPSULE_ONLY_REASON,
  LOAD_BALANCER_SIZE,
  LOGS_RETENTION,
  MIRRORING_MODE,
  NODE_AMI,
  NO_LIFECYCLE_POLICY_REASON,
  RETRY_ON,
  STATUS_CODES,
  TRANSITION_TO_IA,
  ZONES_COUNT,
} from './setting-choices.fixtures'
import { defaultOf } from './setting-codec'
import { pendingChanges, useAdvancedSettingsDrafts } from './setting-drafts'
import { settingFieldNotes } from './setting-field-notes'
import { SettingRow } from './setting-row'
import { NOT_SET } from './setting-value-text'

const onPick = jest.fn()

beforeEach(() => onPick.mockClear())

function pageRow(
  definition: ClusterAdvancedSettingDefinition,
  saved: unknown,
  overrides: Partial<AdvancedSettingsPageRow> = {}
): AdvancedSettingsPageRow {
  return {
    key: definition.key,
    label: definition.label ?? definition.key,
    description: definition.summary,
    valueText: choiceTitle(saved, { key: definition.key, definition }),
    unsupported: false,
    unsupportedChoices: [],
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
  const notes = settingFieldNotes(rows, drafts)

  return (
    <>
      <div role="status" data-testid="page-status">
        {announcement}
      </div>
      <output data-testid="pending">{JSON.stringify(pendingChanges(drafts, rows).values)}</output>
      <ul>
        {rows.map((row) => (
          <SettingRow
            key={row.key}
            row={row}
            draft={drafts[row.key]}
            note={notes[row.key]}
            dispatch={dispatch}
            announce={setAnnouncement}
          />
        ))}
      </ul>
      <button type="button">Outside</button>
    </>
  )
}

function renderRows(...rows: AdvancedSettingsPageRow[]) {
  return renderWithProviders(<Page rows={rows} />)
}

const pending = () => JSON.parse(screen.getByTestId('pending').textContent ?? '{}')
const trigger = (name: string | RegExp) => screen.getByRole('button', { name })
const listbox = () => screen.getByRole('listbox')
const options = () => within(listbox()).getAllByRole('option')
const option = (name: string | RegExp) => within(listbox()).getByRole('option', { name })
const activeOption = () => document.getElementById(listbox().getAttribute('aria-activedescendant') ?? '')
const rowOf = (label: string) => screen.getAllByText(label)[0].closest('li') as HTMLElement

describe('SettingChoiceField', () => {
  describe('trigger and panel', () => {
    it('shows the current title in a 36 px button announced as a listbox popup', () => {
      renderRows(pageRow(CLUSTER_PROFILE, 'Medium'))

      const button = trigger('Cluster profile: Medium')
      expect(button).toHaveAttribute('type', 'button')
      expect(button).toHaveAttribute('aria-haspopup', 'listbox')
      expect(button).toHaveAttribute('aria-expanded', 'false')
      expect(button).toHaveClass('h-9', 'w-full')
      expect(within(button).getByText('Medium')).toHaveClass('truncate')
    })

    it("opens on a click with the setting's sentence, its key and every choice explained", async () => {
      const { userEvent } = renderRows(pageRow(CLUSTER_PROFILE, 'Medium'))

      await userEvent.click(trigger('Cluster profile: Medium'))

      expect(trigger('Cluster profile: Medium')).toHaveAttribute('aria-expanded', 'true')
      expect(trigger('Cluster profile: Medium')).toHaveAttribute('aria-controls', listbox().id)
      const panel = screen.getByRole('dialog', { name: 'Cluster profile' })
      expect(within(panel).getByText(CLUSTER_PROFILE.summary ?? '')).toHaveClass('text-sm', 'text-neutral')
      expect(within(panel).getByText('cluster.profile')).toHaveClass('font-code', 'text-ssm', 'text-neutral-subtle')
      expect(options()).toHaveLength(4)
      const small = option(/^Small/)
      expect(small).toHaveAttribute('aria-selected', 'false')
      expect(within(small).getAllByText('Small')).toHaveLength(2)
      expect(within(small).getByText('3 to 5 nodes, 12 to 20 vCPUs, about 50 to 100 pods.')).toBeInTheDocument()
      expect(within(small).getByText('Good for development, staging, small internal tools')).toBeInTheDocument()
      expect(option(/^Medium/)).toHaveAttribute('aria-selected', 'true')
      expect(within(option(/^Medium/)).getByText('Default')).toBeInTheDocument()
      expect(within(option(/^Medium/)).getByText('Most chosen')).toBeInTheDocument()
    })

    it('shows the caution of a choice and renders no empty line for a choice without texts', async () => {
      const { userEvent } = renderRows(pageRow(ZONES_COUNT, 3))

      await userEvent.click(trigger('Availability zones: 3'))

      const caution = within(option(/^1/)).getByText(
        'Only on EKS with Karpenter, AKS and Kapsule, and refused on a production cluster.'
      )
      expect(caution.closest('p')).toHaveClass('text-neutral-subtle')
      expect(caution.closest('p')?.querySelector('.fa-triangle-exclamation')).toHaveClass('text-warning')
      expect(option(/^3/).querySelectorAll('p')).toHaveLength(0)
    })

    it('keeps a dropdown for a setting with one choice', async () => {
      const single = { ...ZONES_COUNT, choices: ZONES_COUNT.choices?.slice(2) }
      const { userEvent } = renderRows(pageRow(single, 3))

      await userEvent.click(trigger('Availability zones: 3'))

      expect(options()).toHaveLength(1)
    })

    it('truncates a long title in the trigger, and keeps it whole in the panel and the name', async () => {
      const title = 'A very long choice title that cannot fit in the 288 pixels of the field column'
      const long = { ...CLUSTER_PROFILE, choices: [{ value: 'Long', title }, ...(CLUSTER_PROFILE.choices ?? [])] }
      const { userEvent } = renderRows(pageRow(long, 'Long'))

      const button = trigger(`Cluster profile: ${title}`)
      expect(within(button).getByText(title)).toHaveClass('truncate')

      await userEvent.click(button)

      expect(within(option(new RegExp(`^${title}`))).getByText(title)).not.toHaveClass('truncate')
    })

    it('gives two fields of the same key their own listbox ids', async () => {
      const row = pageRow(CLUSTER_PROFILE, 'Medium')
      renderWithProviders(
        <>
          <Page rows={[row]} />
          <Page rows={[row]} />
        </>
      )

      const [first, second] = screen.getAllByRole('button', { name: 'Cluster profile: Medium' })
      expect(first.getAttribute('aria-controls')).not.toBe(second.getAttribute('aria-controls'))
    })
  })

  describe('picking', () => {
    it('keeps a number choice a number, with "Was:" and Undo in titles', async () => {
      const { userEvent } = renderRows(pageRow(ZONES_COUNT, 3))

      await userEvent.click(trigger('Availability zones: 3'))
      await userEvent.click(option(/^2/))

      expect(pending()).toEqual({ 'cluster.zones_count': 2 })
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
      expect(trigger('Availability zones: 2')).toHaveFocus()
      const row = rowOf('Availability zones')
      expect(within(row).getByText('Unsaved')).toBeInTheDocument()
      expect(within(row).getByText('Was: 3')).toBeInTheDocument()
      expect(screen.getByTestId('page-status')).toHaveTextContent('Availability zones: unsaved change')

      await userEvent.click(within(row).getByRole('button', { name: 'Undo' }))

      expect(pending()).toEqual({})
      expect(trigger('Availability zones: 3')).toHaveFocus()
      expect(screen.getByTestId('page-status')).toHaveTextContent('Availability zones: back to 3')
    })

    it('stores the "Never" choice as "", never as null', async () => {
      const { userEvent } = renderRows(pageRow(TRANSITION_TO_IA, 'AFTER_7_DAYS'))

      await userEvent.click(trigger('Move cold files to cheaper storage: After 7 days'))
      expect(within(option(/^Never/)).getByText('""')).toHaveClass('font-code')
      await userEvent.click(option(/^Never/))

      expect(pending()).toEqual({ 'aws.eks.efs.transition_to_ia': '' })
      expect(within(rowOf('Move cold files to cheaper storage')).getByText('Was: After 7 days')).toBeInTheDocument()
    })

    it('makes no draft when the saved choice is picked again', async () => {
      const { userEvent } = renderRows(pageRow(CLUSTER_PROFILE, 'Medium'))

      await userEvent.click(trigger('Cluster profile: Medium'))
      await userEvent.click(option(/^Medium/))

      expect(pending()).toEqual({})
      expect(screen.queryByText('Unsaved')).not.toBeInTheDocument()
    })

    it('shows the Default line and Reset in titles', async () => {
      const { userEvent } = renderRows(pageRow(CLUSTER_PROFILE, 'Large'))
      const row = rowOf('Cluster profile')

      expect(within(row).getByText('Default: Medium')).toBeInTheDocument()
      await userEvent.click(within(row).getByRole('button', { name: 'Reset' }))

      expect(pending()).toEqual({ 'cluster.profile': 'Medium' })
      expect(within(row).getByText('Was: Large')).toBeInTheDocument()
      expect(screen.getByTestId('page-status')).toHaveTextContent('Cluster profile: reset to Medium, unsaved')
    })

    it('shows the Default line and the Reset announcement with the default choice title', async () => {
      const { userEvent } = renderRows(pageRow(TRANSITION_TO_IA, 'AFTER_7_DAYS'))
      const row = rowOf('Move cold files to cheaper storage')

      expect(within(row).getByText('Default: After 30 days')).toBeInTheDocument()
      await userEvent.click(within(row).getByRole('button', { name: 'Reset' }))

      expect(pending()).toEqual({ 'aws.eks.efs.transition_to_ia': 'AFTER_30_DAYS' })
      expect(trigger('Move cold files to cheaper storage: After 30 days')).toHaveFocus()
      expect(screen.getByTestId('page-status')).toHaveTextContent(
        'Move cold files to cheaper storage: reset to After 30 days, unsaved'
      )
    })

    it('lists "Not set" first when the setting can be unset, and picking it drafts null', async () => {
      const nullable = { ...CLUSTER_PROFILE, can_be_unset: true, when_unset: 'Qovery picks the profile.' }
      const { userEvent } = renderRows(pageRow(nullable, 'Large'))

      await userEvent.click(trigger('Cluster profile: Large'))
      expect(options()[0]).toHaveAccessibleName(/^Not set/)
      expect(within(options()[0]).getByText('Qovery picks the profile.')).toBeInTheDocument()
      await userEvent.click(options()[0])

      expect(pending()).toEqual({ 'cluster.profile': null })
      expect(trigger('Cluster profile: Not set')).toBeInTheDocument()
    })

    it('lists no "Not set" line when the setting cannot be unset', async () => {
      const { userEvent } = renderRows(pageRow(CLUSTER_PROFILE, 'Large'))

      await userEvent.click(trigger('Cluster profile: Large'))

      expect(within(listbox()).queryByRole('option', { name: /^Not set/ })).not.toBeInTheDocument()
    })
  })

  describe('stored spellings and unknown values', () => {
    it('shows LB-S as Small and keeps LB-S until another choice is picked', async () => {
      const { userEvent } = renderRows(pageRow(LOAD_BALANCER_SIZE, 'LB-S'))

      await userEvent.click(trigger('Load balancer size: Small'))
      expect(option(/^Small/)).toHaveAttribute('aria-selected', 'true')
      await userEvent.click(option(/^Small/))

      expect(pending()).toEqual({})
      expect(screen.queryByText('Unsaved')).not.toBeInTheDocument()

      await userEvent.click(trigger('Load balancer size: Small'))
      await userEvent.click(option(/^Medium/))

      expect(pending()).toEqual({ 'load_balancer.size': 'lb-gp-m' })
      expect(screen.getByText('Was: Small')).toBeInTheDocument()
    })

    it('shows an unknown stored value as it is, first and selected, and never an error', async () => {
      const { userEvent } = renderRows(pageRow(CLUSTER_PROFILE, 'Forbidden'))

      const button = trigger('Cluster profile: Forbidden, Unknown value')
      expect(within(button).getByText('Forbidden')).toHaveClass('font-code')
      expect(within(button).getByText('Unknown value')).toBeInTheDocument()
      expect(button).not.toHaveAttribute('aria-invalid')

      await userEvent.click(button)

      expect(options()[0]).toHaveAttribute('aria-selected', 'true')
      expect(options()[0]).toHaveAccessibleName(/^Forbidden.*Not one of the known values\. Pick one below\./)
    })

    it('never changes an unknown stored value on open, close, Esc, Tab, an outside click or another edit', async () => {
      const { userEvent } = renderRows(pageRow(CLUSTER_PROFILE, 'Forbidden'), pageRow(ZONES_COUNT, 3))
      const button = trigger('Cluster profile: Forbidden, Unknown value')

      await userEvent.click(button)
      await userEvent.click(button)
      await userEvent.click(button)
      await userEvent.keyboard('{ArrowDown}{Escape}')
      await userEvent.keyboard('{ArrowDown}')
      await userEvent.tab()
      await userEvent.click(button)
      await userEvent.click(screen.getByRole('button', { name: 'Outside' }))
      expect(pending()).toEqual({})

      await userEvent.click(trigger('Availability zones: 3'))
      await userEvent.click(option(/^2/))

      expect(pending()).toEqual({ 'cluster.zones_count': 2 })
      expect(trigger('Cluster profile: Forbidden, Unknown value')).toBeInTheDocument()
    })

    it('keeps the unknown line after another pick, so picking it back drops the draft', async () => {
      const { userEvent } = renderRows(pageRow(CLUSTER_PROFILE, 'Forbidden'))

      await userEvent.click(trigger(/^Cluster profile: Forbidden/))
      await userEvent.click(option(/^Small/))
      expect(pending()).toEqual({ 'cluster.profile': 'Small' })
      expect(screen.getByText('Was: Forbidden')).toBeInTheDocument()

      await userEvent.click(trigger('Cluster profile: Small'))
      expect(options()[0]).toHaveAccessibleName(/^Forbidden/)
      await userEvent.click(options()[0])

      expect(pending()).toEqual({})
    })

    it('shows a custom value on a key that accepts other values without "Unknown value"', async () => {
      const { userEvent } = renderRows(pageRow(NODE_AMI, 'ami-0abc'))

      const button = trigger('Node operating system: ami-0abc')
      expect(within(button).queryByText('Unknown value')).not.toBeInTheDocument()

      await userEvent.click(button)

      expect(options()[0]).toHaveAttribute('aria-selected', 'true')
      expect(within(options()[0]).queryByText('Not one of the known values. Pick one below.')).not.toBeInTheDocument()
    })
  })

  describe('use another value', () => {
    const amiTrigger = (title: string | RegExp) =>
      trigger(typeof title === 'string' ? `Node operating system: ${title}` : title)
    const valueInput = () => screen.getByRole('textbox', { name: 'Value' })
    const anotherOption = () => option(/^Use another value/)
    const openAnother = async (userEvent: ReturnType<typeof renderRows>['userEvent'], title: string) => {
      await userEvent.click(amiTrigger(title))
      await userEvent.click(anotherOption())
    }

    it('ends the list with "Use another value" and a pen, only on a key that accepts other values', async () => {
      const { userEvent } = renderRows(pageRow(NODE_AMI, 'AmazonLinux2023'), pageRow(CLUSTER_PROFILE, 'Small'))

      await userEvent.click(amiTrigger('Amazon Linux 2023'))

      const last = options()[options().length - 1]
      expect(last).toHaveAccessibleName('Use another value')
      expect(last).toHaveAttribute('aria-selected', 'false')
      expect(last.firstElementChild?.querySelector('.fa-pen')).toBeInTheDocument()
      expect(last.firstElementChild).toHaveClass('w-4')
      expect(screen.queryByRole('textbox', { name: 'Value' })).not.toBeInTheDocument()

      await userEvent.keyboard('{Escape}')
      await userEvent.click(trigger('Cluster profile: Small'))

      expect(within(listbox()).queryByRole('option', { name: /Use another value/ })).not.toBeInTheDocument()
    })

    it('opens a focused, empty "Value" field, and Enter drafts the text exactly as typed', async () => {
      const { userEvent } = renderRows(pageRow(NODE_AMI, 'AmazonLinux2023'))

      await openAnother(userEvent, 'Amazon Linux 2023')
      expect(listbox()).toBeInTheDocument()
      expect(valueInput()).toHaveFocus()
      expect(valueInput()).toHaveValue('')

      await userEvent.keyboard(' ami-0DEF {Enter}')

      expect(pending()).toEqual({ 'aws.eks.ec2.ami': ' ami-0DEF ' })
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
      const button = amiTrigger(/^Node operating system: ami-0DEF$/)
      expect(button).toHaveFocus()
      expect(button.querySelector('.truncate')).toHaveTextContent(' ami-0DEF ', { normalizeWhitespace: false })
      expect(button.querySelector('.truncate')).toHaveClass('font-code')
      expect(within(button).queryByText('Unknown value')).not.toBeInTheDocument()
      expect(screen.getByText('Was: Amazon Linux 2023')).toBeInTheDocument()
      expect(screen.getByTestId('page-status')).toHaveTextContent('Node operating system: unsaved change')

      await userEvent.click(button)
      expect(anotherOption()).toHaveAttribute('aria-selected', 'true')
      expect(anotherOption()).toHaveTextContent('ami-0DEF')
      expect(anotherOption().querySelector('.fa-check')).toBeInTheDocument()
      expect(anotherOption().querySelector('.fa-pen')).not.toBeInTheDocument()
      expect(option(/^Amazon Linux 2023/)).toHaveAttribute('aria-selected', 'false')
      await userEvent.click(anotherOption())

      expect(valueInput()).toHaveValue(' ami-0DEF ')
    })

    it('opens from the keyboard, and "Use this value" drafts a typed choice value as that choice', async () => {
      const { userEvent } = renderRows(pageRow(NODE_AMI, 'AmazonLinux2023'))
      amiTrigger('Amazon Linux 2023').focus()

      await userEvent.keyboard('{ArrowDown}{End}')
      expect(activeOption()).toBe(anotherOption())
      await userEvent.keyboard('{Enter}')
      expect(valueInput()).toHaveFocus()
      expect(pending()).toEqual({})

      await userEvent.keyboard('Bottlerocket')
      await userEvent.click(screen.getByRole('button', { name: 'Use this value' }))

      expect(pending()).toEqual({ 'aws.eks.ec2.ami': 'Bottlerocket' })
      expect(amiTrigger('Bottlerocket')).toHaveFocus()
      await userEvent.click(amiTrigger('Bottlerocket'))
      expect(option(/^Bottlerocket/)).toHaveAttribute('aria-selected', 'true')
      expect(anotherOption()).toHaveAttribute('aria-selected', 'false')
    })

    it('keeps a typed value that differs from a choice only in case as a value of its own', async () => {
      const { userEvent } = renderRows(pageRow(NODE_AMI, 'AmazonLinux2023'))

      await openAnother(userEvent, 'Amazon Linux 2023')
      await userEvent.keyboard('bottlerocket{Enter}')

      expect(pending()).toEqual({ 'aws.eks.ec2.ami': 'bottlerocket' })
      await userEvent.click(amiTrigger('bottlerocket'))
      expect(option(/^Bottlerocket/)).toHaveAttribute('aria-selected', 'false')
      expect(anotherOption()).toHaveAttribute('aria-selected', 'true')
    })

    it('folds a typed value onto its choice on load_balancer.size, keeping the spelling typed', async () => {
      const { userEvent } = renderRows(pageRow({ ...LOAD_BALANCER_SIZE, accepts_other_values: true }, 'lb-s'))

      await userEvent.click(trigger('Load balancer size: Small'))
      await userEvent.click(anotherOption())
      await userEvent.keyboard('LB-S{Enter}')
      expect(pending()).toEqual({})

      await userEvent.click(trigger('Load balancer size: Small'))
      await userEvent.click(anotherOption())
      await userEvent.keyboard('LB-GP-M{Enter}')

      expect(pending()).toEqual({ 'load_balancer.size': 'LB-GP-M' })
      await userEvent.click(trigger('Load balancer size: Medium'))
      expect(option(/^Medium/)).toHaveAttribute('aria-selected', 'true')
    })

    it('goes back to the list on Esc with no change, and a second Esc closes the panel', async () => {
      const { userEvent } = renderRows(pageRow(NODE_AMI, 'ami-0abc'))

      await openAnother(userEvent, 'ami-0abc')
      expect(valueInput()).toHaveValue('ami-0abc')
      await userEvent.keyboard('-edited{Escape}')

      expect(screen.queryByRole('textbox', { name: 'Value' })).not.toBeInTheDocument()
      expect(listbox()).toHaveFocus()
      expect(activeOption()).toBe(anotherOption())
      expect(pending()).toEqual({})

      await userEvent.keyboard('{Escape}')

      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
      expect(amiTrigger('ami-0abc')).toHaveFocus()
      expect(pending()).toEqual({})
    })

    it('shows "Enter a value" for an empty text, drafts nothing and keeps the field open', async () => {
      const { userEvent } = renderRows(pageRow(NODE_AMI, 'ami-0abc'))

      await openAnother(userEvent, 'ami-0abc')
      await userEvent.clear(valueInput())
      await userEvent.keyboard('{Enter}')

      const message = screen.getByText('Enter a value')
      expect(valueInput()).toHaveAttribute('aria-invalid', 'true')
      expect(valueInput()).toHaveAttribute('aria-describedby', message.id)
      expect(valueInput()).toHaveFocus()
      expect(pending()).toEqual({})

      await userEvent.click(screen.getByRole('button', { name: 'Use this value' }))
      expect(screen.getByText('Enter a value')).toBeInTheDocument()
      expect(pending()).toEqual({})

      await userEvent.type(valueInput(), 'a')
      expect(screen.queryByText('Enter a value')).not.toBeInTheDocument()
      expect(valueInput()).not.toHaveAttribute('aria-invalid')
    })

    it('moves focus to the field when "Use this value" is clicked with an empty text', async () => {
      const { userEvent } = renderRows(pageRow(NODE_AMI, 'ami-0abc'))

      await openAnother(userEvent, 'ami-0abc')
      await userEvent.clear(valueInput())
      await userEvent.click(screen.getByRole('button', { name: 'Use this value' }))

      expect(valueInput()).toHaveFocus()
      expect(valueInput()).toHaveAttribute('aria-invalid', 'true')
      expect(valueInput()).toHaveAccessibleDescription('Enter a value')
      expect(pending()).toEqual({})
    })

    it('drafts a blank text exactly as typed, without "Enter a value"', async () => {
      const { userEvent } = renderRows(pageRow(NODE_AMI, 'AmazonLinux2023'))

      await openAnother(userEvent, 'Amazon Linux 2023')
      await userEvent.type(valueInput(), '   ')
      await userEvent.keyboard('{Enter}')

      expect(pending()).toEqual({ 'aws.eks.ec2.ami': '   ' })
      expect(screen.queryByText('Enter a value')).not.toBeInTheDocument()
    })

    it('starts empty on a value that is not set, so Enter drafts nothing', async () => {
      const { userEvent } = renderRows(pageRow(NODE_AMI, null))

      await openAnother(userEvent, 'Not set')
      expect(valueInput()).toHaveValue('')
      await userEvent.keyboard('{Enter}')

      expect(screen.getByText('Enter a value')).toBeInTheDocument()
      expect(pending()).toEqual({})
    })

    it('reads a stored custom value as the current value, in the trigger and the list', async () => {
      const { userEvent } = renderRows(pageRow(NODE_AMI, 'ami-0abc'))

      const button = amiTrigger('ami-0abc')
      expect(within(button).getByText('ami-0abc')).toHaveClass('font-code')
      expect(within(button).queryByText('Unknown value')).not.toBeInTheDocument()

      await userEvent.click(button)

      expect(options()[0]).toHaveAccessibleName('ami-0abc')
      expect(options()[0]).toHaveAttribute('aria-selected', 'true')
      expect(anotherOption()).toHaveAttribute('aria-selected', 'false')
    })

    it('makes no draft for the saved custom value typed again, and drops a draft when it comes back', async () => {
      const { userEvent } = renderRows(pageRow(NODE_AMI, 'ami-0abc'))

      await openAnother(userEvent, 'ami-0abc')
      await userEvent.keyboard('{Enter}')
      expect(pending()).toEqual({})
      expect(screen.queryByText('Unsaved')).not.toBeInTheDocument()

      await userEvent.click(amiTrigger('ami-0abc'))
      await userEvent.click(option(/^Bottlerocket/))
      expect(pending()).toEqual({ 'aws.eks.ec2.ami': 'Bottlerocket' })
      await userEvent.click(amiTrigger('Bottlerocket'))
      await userEvent.click(options()[0])
      expect(pending()).toEqual({})

      await openAnother(userEvent, 'ami-0abc')
      await userEvent.clear(valueInput())
      await userEvent.keyboard('ami-0def{Enter}')
      expect(pending()).toEqual({ 'aws.eks.ec2.ami': 'ami-0def' })
      await openAnother(userEvent, 'ami-0def')
      await userEvent.clear(valueInput())
      await userEvent.keyboard('ami-0abc{Enter}')

      expect(pending()).toEqual({})
      expect(screen.getByTestId('page-status')).toHaveTextContent('Node operating system: back to ami-0abc')
    })

    it('keeps "Use another value" through the search, which still starts on a match', async () => {
      const { userEvent } = renderRows(pageRow({ ...LOGS_RETENTION, accepts_other_values: true }, 90))

      await userEvent.click(trigger('Control plane log retention: 90 days'))
      const search = screen.getByRole('combobox', { name: 'Search choices' })
      await userEvent.type(search, 'nothing like it')
      expect(options().map((line) => line.textContent)).toEqual(['Use another value'])

      await userEvent.clear(search)
      await userEvent.type(search, '3653')
      expect(options()).toHaveLength(2)
      expect(activeOption()).toBe(option(/^3653 days/))

      await userEvent.keyboard('{ArrowDown}{Enter}')
      expect(valueInput()).toHaveFocus()
      await userEvent.keyboard('{Escape}')

      expect(search).toHaveFocus()
      expect(pending()).toEqual({})
    })

    it('keeps the typed text when Shift+Tab leaves the field and Tab comes back', async () => {
      const { userEvent } = renderRows(pageRow(NODE_AMI, 'ami-0abc'))

      await openAnother(userEvent, 'ami-0abc')
      await userEvent.keyboard('-new')
      await userEvent.tab({ shift: true })
      expect(listbox()).toHaveFocus()
      await userEvent.tab()

      expect(valueInput()).toHaveFocus()
      expect(valueInput()).toHaveValue('ami-0abc-new')
      expect(pending()).toEqual({})

      await userEvent.tab({ shift: true })
      await userEvent.tab({ shift: true })
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
      expect(pending()).toEqual({})
    })

    it('keeps the typed text when Tab leaves the search for the field', async () => {
      const { userEvent } = renderRows(pageRow({ ...LOGS_RETENTION, accepts_other_values: true }, 90))

      await userEvent.click(trigger('Control plane log retention: 90 days'))
      await userEvent.click(anotherOption())
      await userEvent.keyboard('400')
      const search = screen.getByRole('combobox', { name: 'Search choices' })
      search.focus()
      await userEvent.tab()

      expect(valueInput()).toHaveFocus()
      expect(valueInput()).toHaveValue('400')
      expect(pending()).toEqual({})

      search.focus()
      await userEvent.tab({ shift: true })
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
      expect(pending()).toEqual({})
    })

    it('closes on Tab past "Use this value" without a pick', async () => {
      const { userEvent } = renderRows(pageRow(NODE_AMI, 'ami-0abc'))

      await openAnother(userEvent, 'ami-0abc')
      await userEvent.keyboard('-edited')
      await userEvent.tab()
      expect(screen.getByRole('button', { name: 'Use this value' })).toHaveFocus()
      await userEvent.tab()

      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Reset' })).toHaveFocus()
      expect(pending()).toEqual({})
    })
  })

  describe('refused choices', () => {
    const refusedRow = (saved: string) =>
      pageRow(MIRRORING_MODE, saved, {
        unsupportedChoices: [
          { value: 'Cluster', reason: NO_LIFECYCLE_POLICY_REASON },
          { value: 'Disabled', reason: KAPSULE_ONLY_REASON },
        ],
      })

    it('keeps refused choices in the list, greyed, with the reason in their text', async () => {
      const { userEvent } = renderRows(refusedRow('Service'))

      await userEvent.click(trigger('Image mirroring: One repository per service'))

      const refused = option(/^No copy/)
      expect(refused).toHaveAttribute('aria-disabled', 'true')
      expect(refused).toHaveAccessibleName(new RegExp(KAPSULE_ONLY_REASON))
      expect(within(refused).getByText('No copy')).toHaveClass('text-neutral-disabled')
      expect(option(/^One repository per service/)).not.toHaveAttribute('aria-disabled')
    })

    it('reaches refused lines with Up, Down, Home and End, where Enter and a click do nothing', async () => {
      const { userEvent } = renderRows(refusedRow('Service'))

      await userEvent.click(trigger('Image mirroring: One repository per service'))
      await userEvent.keyboard('{ArrowDown}')
      expect(activeOption()).toBe(option(/^One repository for the cluster/))
      await userEvent.keyboard('{End}')
      expect(activeOption()).toBe(option(/^No copy/))
      await userEvent.keyboard('{Home}')
      expect(activeOption()).toBe(option(/^One repository per service/))
      await userEvent.keyboard('{End}{ArrowUp}')
      expect(activeOption()).toBe(option(/^One repository for the cluster/))

      await userEvent.keyboard('{Enter}')
      expect(listbox()).toBeInTheDocument()
      await userEvent.click(option(/^No copy/))
      expect(listbox()).toBeInTheDocument()
      expect(pending()).toEqual({})
    })

    it('keeps a choice refused without a reason disabled and unpickable, with no empty reason line', async () => {
      const { userEvent } = renderRows(
        pageRow(MIRRORING_MODE, 'Service', { unsupportedChoices: [{ value: 'Cluster', reason: '' }] })
      )

      await userEvent.click(trigger('Image mirroring: One repository per service'))
      const refused = option(/^One repository for the cluster/)
      expect(refused).toHaveAttribute('aria-disabled', 'true')
      expect(refused.querySelectorAll('p')).toHaveLength(2)

      await userEvent.click(refused)
      await userEvent.keyboard('{ArrowDown}{Enter}')

      expect(listbox()).toBeInTheDocument()
      expect(pending()).toEqual({})
    })

    it('shows the reason of a refused saved value under the field, and never changes it', () => {
      renderRows(refusedRow('Disabled'))

      const button = trigger('Image mirroring: No copy')
      expect(button).toHaveAttribute('aria-invalid', 'true')
      expect(button).toHaveAccessibleDescription(KAPSULE_ONLY_REASON)
      expect(screen.getByText(KAPSULE_ONLY_REASON)).toHaveClass('text-xs', 'text-negative')
      expect(pending()).toEqual({})
    })
  })

  describe('search', () => {
    it('shows a focused search above 8 choices, filters the list, and Enter picks the active line', async () => {
      const { userEvent } = renderRows(pageRow(LOGS_RETENTION, 90))

      await userEvent.click(trigger('Control plane log retention: 90 days'))
      const search = screen.getByRole('combobox', { name: 'Search choices' })
      expect(search).toHaveFocus()
      expect(search).toHaveAttribute('placeholder', 'Search')
      expect(options()).toHaveLength(22)

      await userEvent.type(search, 'about 1 year')
      expect(options().map((line) => line.getAttribute('aria-selected'))).toHaveLength(3)
      expect(search).toHaveAttribute('aria-activedescendant', options()[0].id)

      await userEvent.keyboard('{ArrowDown}{Enter}')

      expect(pending()).toEqual({ 'aws.cloudwatch.eks_logs_retention_days': 400 })
    })

    it.each([
      ['"Not set"', 90, 'Control plane log retention: 90 days'],
      ['the unknown line', 42, 'Control plane log retention: 42, Unknown value'],
    ])('starts on the first match after a search, not on %s, so Enter picks it', async (_, saved, name) => {
      const { userEvent } = renderRows(pageRow({ ...LOGS_RETENTION, can_be_unset: true }, saved))

      await userEvent.click(trigger(name))
      await userEvent.keyboard('365')
      expect(activeOption()).toBe(option(/^365 days/))
      await userEvent.keyboard('{Enter}')

      expect(pending()).toEqual({ 'aws.cloudwatch.eks_logs_retention_days': 365 })
    })

    it('names the selected line as active on the search input as soon as it opens', async () => {
      const { userEvent } = renderRows(pageRow(LOGS_RETENTION, 90))

      await userEvent.click(trigger('Control plane log retention: 90 days'))

      const search = screen.getByRole('combobox', { name: 'Search choices' })
      expect(search).toHaveFocus()
      expect(search).toHaveAttribute('aria-expanded', 'true')
      expect(search).toHaveAttribute('aria-controls', listbox().id)
      expect(search).toHaveAttribute('aria-activedescendant', option(/^90 days/).id)
      expect(listbox()).toHaveAttribute('aria-activedescendant', option(/^90 days/).id)
    })

    it('leaves Home and End to the typed search, and moves the line with them when the search is empty', async () => {
      const { userEvent } = renderRows(pageRow(LOGS_RETENTION, 90))

      await userEvent.click(trigger('Control plane log retention: 90 days'))
      await userEvent.keyboard('{End}')
      expect(activeOption()).toBe(option(/^3653 days/))

      const search = screen.getByRole('combobox', { name: 'Search choices' }) as HTMLInputElement
      await userEvent.type(search, 'year')
      await userEvent.keyboard('{ArrowDown}')
      const active = activeOption()
      await userEvent.keyboard('{Home}')

      expect(activeOption()).toBe(active)
      expect(search.selectionStart).toBe(0)
    })

    it.each([
      ['Enter', '{Enter}'],
      ['Space', ' '],
    ])('clears the search with %s on its clear button, without a pick', async (_, key) => {
      const { userEvent } = renderRows(pageRow(LOGS_RETENTION, 90))

      await userEvent.click(trigger('Control plane log retention: 90 days'))
      const search = screen.getByRole('combobox', { name: 'Search choices' })
      await userEvent.type(search, 'year')
      screen.getByRole('button', { name: 'Clear search' }).focus()
      await userEvent.keyboard(key)

      expect(search).toHaveValue('')
      expect(search).toHaveFocus()
      expect(options()).toHaveLength(22)
      expect(pending()).toEqual({})
    })

    it('draws no empty padded list when the search finds nothing', async () => {
      const { userEvent } = renderRows(pageRow(LOGS_RETENTION, 90))

      await userEvent.click(trigger('Control plane log retention: 90 days'))
      expect(listbox()).toHaveClass('p-1')
      await userEvent.type(screen.getByRole('combobox', { name: 'Search choices' }), 'zzz')

      expect(within(listbox()).queryAllByRole('option')).toHaveLength(0)
      expect(listbox()).not.toHaveClass('p-1')
      expect(screen.getByText('No result for this search')).toBeInTheDocument()
    })

    it('keeps the unknown line through the search, without the no-result text', async () => {
      const { userEvent } = renderRows(pageRow(LOGS_RETENTION, 42))

      await userEvent.click(trigger('Control plane log retention: 42, Unknown value'))
      await userEvent.type(screen.getByRole('combobox', { name: 'Search choices' }), 'zzz')

      expect(options()).toHaveLength(1)
      expect(options()[0]).toHaveAccessibleName(/^42/)
      expect(screen.queryByText('No result for this search')).not.toBeInTheDocument()
    })

    it('has no search at 8 choices or fewer, and type-ahead moves by title', async () => {
      const { userEvent } = renderRows(pageRow(TRANSITION_TO_IA, 'AFTER_30_DAYS'))

      await userEvent.click(trigger('Move cold files to cheaper storage: After 30 days'))

      expect(screen.queryByRole('combobox', { name: 'Search choices' })).not.toBeInTheDocument()
      expect(listbox()).toHaveFocus()
      expect(listbox()).toHaveAttribute('aria-activedescendant', option(/^After 30 days/).id)
      await userEvent.keyboard('n')
      expect(activeOption()).toBe(option(/^Never/))
      await userEvent.keyboard('{Enter}')
      expect(pending()).toEqual({ 'aws.eks.efs.transition_to_ia': '' })
    })
  })

  describe('keyboard', () => {
    it.each([
      ['Enter', '{Enter}'],
      ['Space', ' '],
      ['Down', '{ArrowDown}'],
    ])('opens with %s, on the selected line', async (_, key) => {
      const { userEvent } = renderRows(pageRow(CLUSTER_PROFILE, 'Large'))
      trigger('Cluster profile: Large').focus()

      await userEvent.keyboard(key)

      expect(listbox()).toHaveFocus()
      expect(activeOption()).toBe(option(/^Large/))
    })

    it('moves with Up and Down, picks with Enter, closes and gives focus back to the trigger', async () => {
      const { userEvent } = renderRows(pageRow(CLUSTER_PROFILE, 'Large'))
      trigger('Cluster profile: Large').focus()

      await userEvent.keyboard('{ArrowDown}{ArrowUp}{ArrowUp}')
      expect(activeOption()).toBe(option(/^Small/))
      await userEvent.keyboard('{ArrowDown}{Enter}')

      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
      expect(trigger('Cluster profile: Medium')).toHaveFocus()
      expect(pending()).toEqual({ 'cluster.profile': 'Medium' })
    })

    it('closes on Esc without a pick and gives focus back to the trigger', async () => {
      const { userEvent } = renderRows(pageRow(CLUSTER_PROFILE, 'Large'))
      trigger('Cluster profile: Large').focus()

      await userEvent.keyboard('{ArrowDown}{ArrowDown}{Escape}')

      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
      expect(trigger('Cluster profile: Large')).toHaveFocus()
      expect(pending()).toEqual({})
    })

    it('closes on Tab without a pick and moves on to the control after the trigger', async () => {
      const { userEvent } = renderRows(pageRow(CLUSTER_PROFILE, 'Large'))
      trigger('Cluster profile: Large').focus()

      await userEvent.keyboard('{ArrowDown}{ArrowDown}')
      await userEvent.tab()

      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Reset' })).toHaveFocus()
      expect(pending()).toEqual({})
    })

    it.each([
      ['Tab, from the last control of the page', false],
      ['Shift+Tab, from the first control of the page', true],
    ])('closes on %s without a pick or a throw', async (_, shift) => {
      const { userEvent } = renderWithProviders(
        <SettingChoiceField
          label="Cluster profile"
          settingKey="cluster.profile"
          lines={allChoiceLines(pageRow(CLUSTER_PROFILE, 'Large'))}
          value="Large"
          onPick={onPick}
        />
      )
      trigger('Cluster profile: Large').focus()

      await userEvent.keyboard('{ArrowDown}')
      await userEvent.tab({ shift })

      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
      expect(trigger('Cluster profile: Large')).toHaveFocus()
      expect(onPick).not.toHaveBeenCalled()
    })

    it('closes on Shift+Tab without a pick and moves back to the control before the trigger', async () => {
      const { userEvent } = renderRows(pageRow(CLUSTER_PROFILE, 'Large'))
      trigger('Cluster profile: Large').focus()

      await userEvent.keyboard('{ArrowDown}')
      await userEvent.tab({ shift: true })

      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
      expect(screen.getByRole('link', { name: /Open the documentation/ })).toHaveFocus()
      expect(pending()).toEqual({})
    })
  })

  describe('read-only rows', () => {
    it('shows a locked choice row with no value as "Not set", in plain text', () => {
      renderRows(
        pageRow(CLUSTER_PROFILE, null, { editable: false, valueText: NOT_SET, lockedReason: 'Set at creation.' })
      )

      const row = rowOf('Cluster profile')
      expect(screen.queryByRole('button', { name: /^Cluster profile:/ })).not.toBeInTheDocument()
      expect(within(row).getByText(NOT_SET)).not.toHaveClass('font-code')
      expect(within(row).getByText(NOT_SET).closest('.font-code')).toBeNull()
    })

    it('shows a locked or unsupported choice row as its title, an unknown value raw in mono, with no trigger', () => {
      renderRows(
        pageRow(TRANSITION_TO_IA, 'AFTER_7_DAYS', { editable: false, lockedReason: 'Set at creation.' }),
        pageRow(CLUSTER_PROFILE, 'Forbidden', { unsupported: true, editable: false })
      )

      expect(screen.queryByRole('button', { name: /^Move cold files to cheaper storage:/ })).not.toBeInTheDocument()
      expect(within(rowOf('Move cold files to cheaper storage')).getByText('After 7 days')).toBeInTheDocument()
      expect(within(rowOf('Move cold files to cheaper storage')).getByText('Set at creation.')).toBeInTheDocument()
      expect(within(rowOf('Cluster profile')).getByText('Forbidden')).toHaveClass('font-code')
    })
  })

  describe('several choices', () => {
    const ALL_LOG_TYPES = ['api', 'audit', 'authenticator', 'controllerManager', 'scheduler']
    const logTypes = (saved: unknown) => pageRow(EKS_LOGS_TYPES, saved, { valueText: '' })
    const retryOn = (saved: unknown) => pageRow(RETRY_ON, saved, { valueText: '' })
    const condition = (value: string) => option(new RegExp(`^${value}\\s`))
    const search = () => screen.getByRole('combobox', { name: 'Search choices' })

    it('shows the summary in the trigger and a multi-select listbox of check boxes', async () => {
      const { userEvent } = renderRows(logTypes(ALL_LOG_TYPES))

      await userEvent.click(trigger('Control plane logs to export: All'))

      expect(listbox()).toHaveAttribute('aria-multiselectable', 'true')
      expect(options()).toHaveLength(5)
      for (const line of options()) {
        expect(line).toHaveAttribute('aria-selected', 'true')
        const box = line.querySelector('button') as HTMLElement
        expect(box).toHaveAttribute('aria-hidden', 'true')
        expect(box).toHaveAttribute('tabindex', '-1')
        expect(box).toHaveAttribute('data-state', 'checked')
      }
      expect(within(option(/^API server/)).getByText('api')).toHaveClass('font-code')
      expect(
        within(option(/^API server/)).getByText('Requests handled by the Kubernetes API server.')
      ).toBeInTheDocument()
      expect(within(option(/^Audit/)).getByText('Good for compliance and investigations')).toBeInTheDocument()
    })

    it('keeps the panel open on a pick and sends the list in the API order', async () => {
      const { userEvent } = renderRows(logTypes(['scheduler']))

      await userEvent.click(trigger('Control plane logs to export: Scheduler'))
      await userEvent.click(option(/^Audit/))
      await userEvent.click(option(/^API server/))

      expect(listbox()).toBeInTheDocument()
      expect(option(/^Audit/)).toHaveAttribute('aria-selected', 'true')
      expect(pending()).toEqual({ 'aws.cloudwatch.eks_logs_types': ['api', 'audit', 'scheduler'] })
      expect(trigger('Control plane logs to export: 3 of 5 selected')).toHaveAttribute('aria-expanded', 'true')
      expect(screen.getByText('Was: Scheduler')).toBeInTheDocument()
    })

    it('sends [] when every log type is unchecked, read as "None"', async () => {
      const { userEvent } = renderRows(logTypes(['api', 'audit']))

      await userEvent.click(trigger('Control plane logs to export: 2 of 5 selected'))
      await userEvent.click(option(/^API server/))
      await userEvent.click(option(/^Audit/))

      expect(pending()).toEqual({ 'aws.cloudwatch.eks_logs_types': [] })
      expect(trigger('Control plane logs to export: None')).toBeInTheDocument()
    })

    it('makes no draft when the same set comes back in another order', async () => {
      const { userEvent } = renderRows(logTypes(['audit', 'api']))

      await userEvent.click(trigger('Control plane logs to export: 2 of 5 selected'))
      await userEvent.click(option(/^Scheduler/))
      expect(pending()).toEqual({ 'aws.cloudwatch.eks_logs_types': ['api', 'audit', 'scheduler'] })
      await userEvent.click(option(/^Scheduler/))

      expect(pending()).toEqual({})
      expect(screen.queryByText('Unsaved')).not.toBeInTheDocument()
    })

    it('keeps null and [] apart on a list that can be unset', async () => {
      const nullable = pageRow({ ...EKS_LOGS_TYPES, can_be_unset: true }, null, { valueText: '' })
      const { userEvent } = renderRows(nullable)

      await userEvent.click(trigger('Control plane logs to export: Not set'))
      expect(options()[0]).toHaveAttribute('aria-selected', 'true')
      await userEvent.click(option(/^Audit/))
      await userEvent.click(option(/^Audit/))

      expect(pending()).toEqual({ 'aws.cloudwatch.eks_logs_types': [] })
      expect(trigger('Control plane logs to export: None')).toBeInTheDocument()
      expect(screen.getByText('Was: Not set')).toBeInTheDocument()

      await userEvent.click(options()[0])

      expect(pending()).toEqual({})
    })

    it('sends comma text with no space, in the API order', async () => {
      const { userEvent } = renderRows(retryOn('connect-failure'))

      await userEvent.click(trigger('Retry when: connect-failure'))
      await userEvent.click(condition('reset'))

      expect(pending()).toEqual({ 'envoy.gateway_api.retry.retry_on': 'reset,connect-failure' })
    })

    it('sends null on a comma text once none is checked, read as "Not set" with no explanation', async () => {
      const { userEvent } = renderRows(retryOn('reset,5xx'))

      await userEvent.click(trigger('Retry when: 2 of 13 selected'))
      expect(options()[0]).toHaveAccessibleName(/^Not set/)
      expect(options()[0].querySelector('p')).toBeNull()
      await userEvent.click(condition('reset'))
      await userEvent.click(condition('5xx'))

      expect(pending()).toEqual({ 'envoy.gateway_api.retry.retry_on': null })
      expect(trigger('Retry when: Not set')).toBeInTheDocument()
      expect(options()[0]).toHaveAttribute('aria-selected', 'true')
    })

    it('unchecks everything with the "Not set" line', async () => {
      const { userEvent } = renderRows(retryOn('reset,5xx'))

      await userEvent.click(trigger('Retry when: 2 of 13 selected'))
      await userEvent.click(options()[0])

      expect(pending()).toEqual({ 'envoy.gateway_api.retry.retry_on': null })
      expect(options().filter((line) => line.getAttribute('aria-selected') === 'true')).toEqual([options()[0]])
    })

    it('keeps an unknown saved item as a checked line, and unchecking it removes it', async () => {
      const { userEvent } = renderRows(logTypes(['api', 'kube-proxy']))

      await userEvent.click(trigger('Control plane logs to export: 2 of 6 selected'))
      const unknown = option(/^kube-proxy/)
      expect(unknown).toHaveAttribute('aria-selected', 'true')
      expect(unknown).toHaveAccessibleName(/Unknown value/)
      expect(within(unknown).getByText('kube-proxy')).toHaveClass('font-code')
      await userEvent.click(unknown)

      expect(pending()).toEqual({ 'aws.cloudwatch.eks_logs_types': ['api'] })
      expect(option(/^kube-proxy/)).toHaveAttribute('aria-selected', 'false')

      await userEvent.click(option(/^kube-proxy/))

      expect(pending()).toEqual({})
    })

    it('never changes a saved set on open, Esc, Tab or an outside click', async () => {
      const { userEvent } = renderRows(logTypes(['audit', 'kube-proxy']))
      const button = trigger('Control plane logs to export: 2 of 6 selected')

      await userEvent.click(button)
      await userEvent.keyboard('{ArrowDown}{Escape}')
      await userEvent.keyboard('{ArrowDown}')
      await userEvent.tab()
      await userEvent.click(button)
      await userEvent.click(screen.getByRole('button', { name: 'Outside' }))

      expect(pending()).toEqual({})
    })

    it('opens on the first checked line, toggles with Enter and Space, and stays open', async () => {
      const { userEvent } = renderRows(logTypes(['authenticator', 'scheduler']))
      trigger('Control plane logs to export: 2 of 5 selected').focus()

      await userEvent.keyboard('{ArrowDown}')
      expect(listbox()).toHaveFocus()
      expect(activeOption()).toBe(option(/^Authentication/))

      await userEvent.keyboard('{Home}{Enter}')
      expect(pending()).toEqual({ 'aws.cloudwatch.eks_logs_types': ['api', 'authenticator', 'scheduler'] })
      await userEvent.keyboard('{End} ')
      expect(pending()).toEqual({ 'aws.cloudwatch.eks_logs_types': ['api', 'authenticator'] })
      expect(listbox()).toHaveFocus()

      await userEvent.keyboard('{Escape}')

      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
      expect(trigger('Control plane logs to export: 2 of 5 selected')).toHaveFocus()
    })

    it('shows the Default line and resets to every log type', async () => {
      const { userEvent } = renderRows(logTypes(['audit']))
      const row = rowOf('Control plane logs to export')

      expect(within(row).getByText('Default: All')).toBeInTheDocument()
      await userEvent.click(within(row).getByRole('button', { name: 'Reset' }))

      expect(pending()).toEqual({ 'aws.cloudwatch.eks_logs_types': ALL_LOG_TYPES })
      expect(within(row).getByText('Was: Audit')).toBeInTheDocument()
      expect(screen.getByTestId('page-status')).toHaveTextContent('Control plane logs to export: reset to All, unsaved')
    })

    it('shows the Default line of the retry conditions and resets to their comma text', async () => {
      const { userEvent } = renderRows(retryOn('5xx'))
      const row = rowOf('Retry when')

      expect(within(row).getByText('Default: 3 of 13 selected')).toBeInTheDocument()
      await userEvent.click(trigger('Retry when: 5xx'))
      expect(options()[0]).toHaveAccessibleName(/^Not set/)
      expect(within(options()[0]).queryByText('Default')).not.toBeInTheDocument()
      await userEvent.keyboard('{Escape}')
      await userEvent.click(within(row).getByRole('button', { name: 'Reset' }))

      expect(pending()).toEqual({ 'envoy.gateway_api.retry.retry_on': 'connect-failure,reset,refused-stream' })
      expect(within(row).getByText('Was: 5xx')).toBeInTheDocument()
    })

    it('counts no unknown saved item in the Default line', () => {
      renderRows(retryOn('5xx,foo'))

      expect(within(rowOf('Retry when')).getByText('Default: 3 of 13 selected')).toBeInTheDocument()
    })

    it('makes no draft when a comma text saved as "" is checked then unchecked', async () => {
      const { userEvent } = renderRows(retryOn(''))

      await userEvent.click(trigger('Retry when: None'))
      await userEvent.click(condition('reset'))
      expect(pending()).toEqual({ 'envoy.gateway_api.retry.retry_on': 'reset' })
      await userEvent.click(condition('reset'))

      expect(pending()).toEqual({})
      expect(screen.queryByText('Unsaved')).not.toBeInTheDocument()
      expect(trigger('Retry when: None')).toBeInTheDocument()
    })

    it('greys the check box of a refused choice, which a click leaves unchecked', async () => {
      const refused = pageRow(EKS_LOGS_TYPES, ['api'], {
        valueText: '',
        unsupportedChoices: [{ value: 'audit', reason: KAPSULE_ONLY_REASON }],
      })
      const { userEvent } = renderRows(refused)

      await userEvent.click(trigger('Control plane logs to export: API server'))
      const audit = option(/^Audit/)
      expect(audit).toHaveAttribute('aria-disabled', 'true')
      expect(audit.querySelector('button')).toBeDisabled()
      expect(option(/^Scheduler/).querySelector('button')).toBeEnabled()
      await userEvent.click(audit)

      expect(audit).toHaveAttribute('aria-selected', 'false')
      expect(pending()).toEqual({})
    })

    it('marks "Not set" with a check, not a check box', async () => {
      const { userEvent } = renderRows(retryOn(null))

      await userEvent.click(trigger('Retry when: Not set'))

      const [unset, serverErrors] = options()
      expect(unset.querySelector('button')).toBeNull()
      expect(unset.querySelector('.fa-check')).toHaveClass('text-brand')
      expect(serverErrors.querySelector('button')).toHaveAttribute('data-state', 'unchecked')
    })

    it('shows a lone unknown item in mono in the trigger, and a lone choice in plain text', () => {
      renderRows(logTypes(['kube-proxy']), retryOn('reset'))

      expect(within(trigger('Control plane logs to export: kube-proxy')).getByText('kube-proxy')).toHaveClass(
        'font-code'
      )
      expect(within(trigger('Retry when: reset')).getByText('reset')).not.toHaveClass('font-code')
    })

    it('shows a locked list as its titles, an unknown item raw in mono, and [] as "None"', () => {
      renderRows(
        pageRow(EKS_LOGS_TYPES, ['api', 'kube-proxy'], {
          editable: false,
          valueText: 'api, kube-proxy',
          lockedReason: 'Set by Qovery.',
        }),
        pageRow(RETRY_ON, '', { editable: false, valueText: '""' })
      )

      const logs = rowOf('Control plane logs to export')
      expect(screen.queryByRole('button', { name: /^Control plane logs to export:/ })).not.toBeInTheDocument()
      expect(within(logs).getByText('API server')).not.toHaveClass('font-code')
      expect(within(logs).getByText('kube-proxy')).toHaveClass('font-code')
      expect(within(logs).queryByText('api, kube-proxy')).not.toBeInTheDocument()
      expect(within(rowOf('Retry when')).getByText('None')).toBeInTheDocument()
    })

    describe('with a search', () => {
      it('keeps the focus on the search after a click, so letters still filter', async () => {
        const { userEvent } = renderRows(retryOn('reset'))

        await userEvent.click(trigger('Retry when: reset'))
        await userEvent.click(condition('5xx'))
        expect(search()).toHaveFocus()
        await userEvent.keyboard('retr')

        expect(search()).toHaveValue('retr')
        expect(options().map((line) => line.textContent)).toEqual([
          expect.stringMatching(/^Not set/),
          expect.stringMatching(/^retriable-4xx/),
          expect.stringMatching(/^retriable-status-codes/),
        ])
        expect(pending()).toEqual({ 'envoy.gateway_api.retry.retry_on': '5xx,reset' })
      })

      it('starts on the first match after a search, so Enter toggles it and never clears the set', async () => {
        const { userEvent } = renderRows(retryOn('reset'))

        await userEvent.click(trigger('Retry when: reset'))
        await userEvent.keyboard('retr')
        expect(activeOption()).toBe(condition('retriable-4xx'))
        await userEvent.keyboard('{Enter}')

        expect(pending()).toEqual({ 'envoy.gateway_api.retry.retry_on': 'reset,retriable-4xx' })
        expect(listbox()).toBeInTheDocument()
      })

      it('starts on no line when no choice matches, so Enter changes nothing', async () => {
        const { userEvent } = renderRows(retryOn('reset'))

        await userEvent.click(trigger('Retry when: reset'))
        await userEvent.keyboard('grpc')
        expect(options()).toHaveLength(1)
        expect(activeOption()).toBeNull()
        await userEvent.keyboard('{Enter}')

        expect(pending()).toEqual({})
      })

      it('toggles the active line with Enter and stays open', async () => {
        const { userEvent } = renderRows(retryOn('reset'))

        await userEvent.click(trigger('Retry when: reset'))
        expect(activeOption()).toBe(condition('reset'))
        await userEvent.keyboard('{ArrowDown}{Enter}')

        expect(pending()).toEqual({ 'envoy.gateway_api.retry.retry_on': 'reset,reset-before-request' })
        expect(listbox()).toBeInTheDocument()
        expect(search()).toHaveFocus()
      })

      it('types Space in the search, without a toggle', async () => {
        const { userEvent } = renderRows(retryOn('reset'))

        await userEvent.click(trigger('Retry when: reset'))
        await userEvent.keyboard('retr ')

        expect(search()).toHaveValue('retr ')
        expect(pending()).toEqual({})
        expect(condition('retriable-4xx')).toHaveAttribute('aria-selected', 'false')
      })

      it('never hides "Not set" or an unknown item', async () => {
        const { userEvent } = renderRows(retryOn('reset,envoy-ratelimited'))

        await userEvent.click(trigger('Retry when: 2 of 14 selected'))
        await userEvent.type(search(), 'zzz')

        expect(options().map((line) => line.textContent)).toEqual([
          expect.stringMatching(/^Not set/),
          expect.stringMatching(/^envoy-ratelimited/),
        ])
      })
    })

    describe('retry on status codes', () => {
      const NOTE = 'Add the codes in Status codes to retry'
      const statusCodes = (saved: unknown) => pageRow(STATUS_CODES, saved, { valueText: '' })

      it('points to the status codes setting when none is set, outside any live region', () => {
        renderRows(retryOn('reset,retriable-status-codes'), statusCodes(null))

        const note = within(rowOf('Retry when')).getByText(NOTE)
        expect(note.closest('[aria-live], [role="status"]')).toBeNull()
      })

      it('shows the note once the choice is checked, and drops it once a code is typed', async () => {
        const { userEvent } = renderRows(retryOn('reset'), statusCodes(null))
        expect(screen.queryByText(NOTE)).not.toBeInTheDocument()

        await userEvent.click(trigger('Retry when: reset'))
        await userEvent.click(condition('retriable-status-codes'))
        await userEvent.keyboard('{Escape}')
        expect(within(rowOf('Retry when')).getByText(NOTE)).toBeInTheDocument()

        await userEvent.type(screen.getByRole('textbox', { name: 'Status codes to retry' }), '503')

        expect(screen.queryByText(NOTE)).not.toBeInTheDocument()
      })

      it('shows no note when codes are set', () => {
        renderRows(retryOn('retriable-status-codes'), statusCodes('503,504'))

        expect(screen.queryByText(NOTE)).not.toBeInTheDocument()
      })
    })
  })
})
