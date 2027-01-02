import { type ClusterAdvancedSettingDefinition } from 'qovery-typescript-axios'
import { useState } from 'react'
import { act, renderWithProviders, screen, waitFor, within } from '@qovery/shared/util-tests'
import { type AdvancedSettingsPageRow } from './build-advanced-settings-page'
import { CPU_THRESHOLD, IMAGE_RETENTION, REQUEST_TIMEOUT } from './number-fixtures'
import { type RowConflict } from './save-problem'
import { CLUSTER_PROFILE, EKS_LOGS_TYPES } from './setting-choices.fixtures'
import { defaultOf } from './setting-codec'
import { type DraftEntry, draftsReducer, useAdvancedSettingsDrafts } from './setting-drafts'
import { type SettingNote } from './setting-notes'
import { SettingRow } from './setting-row'
import { NOT_SET } from './setting-value-text'

jest.mock('@monaco-editor/react', () => jest.requireActual('./test-fixtures/monaco-editor-mock'))

const POLICY_EVENT_LOGS: ClusterAdvancedSettingDefinition = {
  key: 'aws.eks.vpc_cni.enable_policy_event_logs',
  label: 'Policy event logs',
  kind: 'TOGGLE',
  stored_as: 'BOOLEAN_TEXT',
  boolean_texts: { on: 'true', off: 'false' },
  can_be_unset: false,
  default: 'false',
}

const TAG: ClusterAdvancedSettingDefinition = {
  key: 'envoy.default_backend.tag',
  label: 'Default backend tag',
  kind: 'TEXT',
  stored_as: 'TEXT',
  boolean_texts: null,
  can_be_unset: false,
  default: '1.10',
}

const COREDNS_EXTRA_CONFIG: ClusterAdvancedSettingDefinition = {
  key: 'dns.coredns.extra_config',
  label: 'CoreDNS extra config',
  kind: 'LONG_TEXT',
  stored_as: 'TEXT',
  boolean_texts: null,
  can_be_unset: false,
  default: '',
}

const COREFILE = 'example.com:53 {\n  forward . 10.0.0.10\n}'
const COREFILE_SECOND_LINE = 'forward . 10.0.0.10'

const CUSTOM_HTTP_ERRORS: ClusterAdvancedSettingDefinition = {
  key: 'nginx.controller.custom_http_errors',
  label: 'Custom HTTP errors',
  kind: 'STATUS_CODES',
  stored_as: 'COMMA_TEXT',
  boolean_texts: null,
  can_be_unset: true,
  default: null,
}

function pageRow(definition: ClusterAdvancedSettingDefinition, saved: unknown): AdvancedSettingsPageRow {
  return {
    key: definition.key,
    label: definition.label ?? definition.key,
    valueText: String(saved),
    unsupported: false,
    saved,
    default: defaultOf(definition, undefined),
    definition,
    editable: true,
    unsupportedChoices: [],
  }
}

function TwoInstances({
  row,
  firstTopicName,
  notes,
  onGoToSetting,
}: {
  row: AdvancedSettingsPageRow
  firstTopicName?: string
  notes?: SettingNote[]
  onGoToSetting?: (key: string) => void
}) {
  const [drafts, dispatch] = useAdvancedSettingsDrafts('cluster-id')
  const [announcement, setAnnouncement] = useState('')

  return (
    <>
      <div role="status" data-testid="page-status">
        {announcement}
      </div>
      {['first', 'second'].map((name) => (
        <ul key={name} aria-label={name}>
          <SettingRow
            row={row}
            draft={drafts[row.key]}
            topicName={name === 'first' ? firstTopicName : undefined}
            notes={notes}
            id={name === 'second' ? `setting-${row.key}` : undefined}
            onGoToSetting={onGoToSetting}
            dispatch={dispatch}
            announce={setAnnouncement}
          />
        </ul>
      ))}
    </>
  )
}

const NEEDS_NOTE: SettingNote = {
  id: 'needs-karpenter.enabled',
  kind: 'needs',
  tone: 'warning',
  text: ['Needs ', { strong: 'Karpenter' }, ' turned on. The save is refused until it is.'],
  target: 'karpenter.enabled',
}
const REDEPLOY_NOTE: SettingNote = {
  id: 'impact-0',
  kind: 'redeploy',
  tone: 'info',
  text: ['Services use this value after their next deployment.'],
}
const NEEDS_TEXT = 'Needs Karpenter turned on. The save is refused until it is.'

const instance = (name: string) => within(screen.getByRole('list', { name }))
const editorDialog = () => screen.getByRole('dialog', { name: 'CoreDNS extra config' })
const editorText = () => within(editorDialog()).getByRole('textbox', { name: 'CoreDNS extra config' })
const corefileTrigger = (name: string) =>
  instance(name).getByRole('button', { name: 'Open editor for CoreDNS extra config: example.com:53 {, 3 lines' })

describe('SettingRow', () => {
  it('keeps two rows of the same key in step, and Undo focuses the field of the row it was clicked in', async () => {
    const { userEvent } = renderWithProviders(<TwoInstances row={pageRow(POLICY_EVENT_LOGS, 'false')} />)

    await userEvent.click(instance('first').getByRole('switch', { name: 'Policy event logs' }))

    for (const name of ['first', 'second']) {
      expect(instance(name).getByRole('switch', { name: 'Policy event logs' })).toBeChecked()
      expect(instance(name).getByText('Unsaved')).toBeInTheDocument()
      expect(instance(name).getByText('Was: Off')).toBeInTheDocument()
    }

    await userEvent.click(instance('second').getByRole('button', { name: 'Undo' }))

    expect(instance('second').getByRole('switch', { name: 'Policy event logs' })).toHaveFocus()
    for (const name of ['first', 'second']) {
      expect(instance(name).getByRole('switch', { name: 'Policy event logs' })).not.toBeChecked()
      expect(instance(name).queryByText('Unsaved')).not.toBeInTheDocument()
    }
    expect(screen.getByTestId('page-status')).toHaveTextContent('Policy event logs: back to Off')
  })

  it('gives each row its own ids, even for the same key', async () => {
    const { userEvent } = renderWithProviders(<TwoInstances row={pageRow(TAG, '1.10')} />)

    await userEvent.clear(instance('first').getByRole('textbox', { name: 'Default backend tag' }))

    const errors = screen.getAllByText('Enter a value')
    expect(errors).toHaveLength(2)
    expect(errors[0].id).not.toBe(errors[1].id)
    for (const name of ['first', 'second']) {
      const input = instance(name).getByRole('textbox', { name: 'Default backend tag' })
      expect(input).toHaveAttribute('aria-invalid', 'true')
      expect(input).toHaveAccessibleDescription('Enter a value')
    }
    const [firstUndo, secondUndo] = screen.getAllByRole('button', { name: 'Undo' })
    expect(firstUndo.getAttribute('aria-describedby')).not.toBe(secondUndo.getAttribute('aria-describedby'))
  })

  it('keeps "1.10" on a text setting as typed, and clears the error once the text is back', async () => {
    const { userEvent } = renderWithProviders(<TwoInstances row={pageRow(TAG, '1.10')} />)
    const input = instance('first').getByRole('textbox', { name: 'Default backend tag' })

    await userEvent.clear(input)
    await userEvent.type(input, '1.10')

    expect(input).toHaveValue('1.10')
    expect(input).not.toHaveAttribute('aria-invalid')
    expect(input).not.toHaveAccessibleDescription()
    expect(screen.queryByText('Enter a value')).not.toBeInTheDocument()
    expect(screen.queryByText('Unsaved')).not.toBeInTheDocument()
  })

  it('clears the draft when a text setting saved as "" is typed into and emptied again', async () => {
    const { userEvent } = renderWithProviders(<TwoInstances row={pageRow(TAG, '')} />)
    const input = instance('first').getByRole('textbox', { name: 'Default backend tag' })

    await userEvent.type(input, 'a')
    expect(instance('first').getByText('Unsaved')).toBeInTheDocument()

    await userEvent.clear(input)

    expect(screen.queryByText('Unsaved')).not.toBeInTheDocument()
    expect(screen.queryByText('Enter a value')).not.toBeInTheDocument()
    expect(screen.queryByText(/^Was:/)).not.toBeInTheDocument()
  })

  it('still asks for a value when a non-nullable text setting saved as "x" is cleared', async () => {
    const { userEvent } = renderWithProviders(<TwoInstances row={pageRow(TAG, 'x')} />)
    const input = instance('first').getByRole('textbox', { name: 'Default backend tag' })

    await userEvent.clear(input)

    expect(instance('first').getByText('Enter a value')).toBeInTheDocument()
    expect(instance('first').getByText('Unsaved')).toBeInTheDocument()
    expect(instance('first').getByText('Was: x')).toBeInTheDocument()
  })

  it('shows no "Enter a value" after Reset, typing and deleting on a text setting whose default is ""', async () => {
    const row = pageRow({ ...COREDNS_EXTRA_CONFIG, kind: 'TEXT' }, 'forward . 10.0.0.10')
    const { userEvent } = renderWithProviders(<TwoInstances row={row} />)

    await userEvent.click(instance('first').getByRole('button', { name: 'Reset' }))
    const input = instance('first').getByRole('textbox', { name: 'CoreDNS extra config' })
    await userEvent.type(input, 'a')
    await userEvent.clear(input)

    expect(input).toHaveValue('')
    expect(input).not.toHaveAttribute('aria-invalid')
    expect(screen.queryByText('Enter a value')).not.toBeInTheDocument()
    expect(instance('first').getByText('Was: forward . 10.0.0.10')).toBeInTheDocument()
  })

  describe('multi-line text', () => {
    it('shows the first line and the line count on the editor trigger, never the whole text', () => {
      renderWithProviders(<TwoInstances row={pageRow(COREDNS_EXTRA_CONFIG, COREFILE)} />)

      expect(within(corefileTrigger('first')).getByText('example.com:53 {')).toBeInTheDocument()
      expect(within(corefileTrigger('first')).getByText('3 lines')).toBeInTheDocument()
      expect(screen.getByRole('list', { name: 'first' })).not.toHaveTextContent(COREFILE_SECOND_LINE)
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    })

    it('shows a setting with no editor as text, with no field to type in', async () => {
      const row = pageRow({ ...COREDNS_EXTRA_CONFIG, kind: 'TEXT' }, COREFILE)
      const { userEvent } = renderWithProviders(<TwoInstances row={row} />)

      expect(instance('first').getByText('example.com:53 {')).toBeInTheDocument()
      expect(instance('first').getByText('3 lines')).toBeInTheDocument()
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /^Open editor/ })).not.toBeInTheDocument()

      await userEvent.click(instance('first').getByText('example.com:53 {'))
      await userEvent.keyboard('x')

      expect(screen.queryByText('Unsaved')).not.toBeInTheDocument()
    })

    it('counts CRLF line breaks as lines', () => {
      renderWithProviders(<TwoInstances row={pageRow(COREDNS_EXTRA_CONFIG, 'first\r\nsecond')} />)

      expect(instance('first').getByText('first')).toBeInTheDocument()
      expect(instance('first').getByText('2 lines')).toBeInTheDocument()
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    })

    it('shows the first line that is not blank for a value that starts with a line break', () => {
      renderWithProviders(<TwoInstances row={pageRow(COREDNS_EXTRA_CONFIG, '\n  \nexample.com:53 {\n}')} />)

      expect(
        instance('first').getByRole('button', {
          name: 'Open editor for CoreDNS extra config: example.com:53 {, 4 lines',
        })
      ).toBeInTheDocument()
    })

    it('names the trigger of a value of blank lines by its line count alone', () => {
      renderWithProviders(<TwoInstances row={pageRow(COREDNS_EXTRA_CONFIG, '\n  \n')} />)

      expect(
        instance('first').getByRole('button', { name: 'Open editor for CoreDNS extra config: 3 lines' })
      ).toBeInTheDocument()
    })

    it('says "3 lines" after "Was:" and in the announcement, and focuses the trigger after Undo', async () => {
      const { userEvent } = renderWithProviders(<TwoInstances row={pageRow(COREDNS_EXTRA_CONFIG, COREFILE)} />)

      await userEvent.click(instance('first').getByRole('button', { name: 'Reset' }))

      expect(instance('first').getByText('Was: 3 lines')).toBeInTheDocument()
      expect(instance('first').getByRole('textbox', { name: 'CoreDNS extra config' })).toHaveFocus()

      await userEvent.click(instance('second').getByRole('button', { name: 'Undo' }))

      expect(screen.getByTestId('page-status')).toHaveTextContent(/^CoreDNS extra config: back to 3 lines$/)
      expect(corefileTrigger('second')).toHaveFocus()
      expect(corefileTrigger('first')).toBeInTheDocument()
    })

    it('says "3 lines" after "Default:" and in the reset announcement, and focuses the trigger after Reset', async () => {
      const row = pageRow({ ...COREDNS_EXTRA_CONFIG, default: COREFILE }, 'one line')
      const { userEvent } = renderWithProviders(<TwoInstances row={row} />)

      expect(instance('first').getByText('Default: 3 lines')).toBeInTheDocument()
      expect(screen.getByRole('list', { name: 'first' })).not.toHaveTextContent(COREFILE_SECOND_LINE)

      await userEvent.click(instance('first').getByRole('button', { name: 'Reset' }))

      expect(screen.getByTestId('page-status')).toHaveTextContent(/^CoreDNS extra config: reset to 3 lines, unsaved$/)
      expect(corefileTrigger('first')).toHaveFocus()
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    })

    it('says "3 lines" after "Default for new clusters:", never the whole text', () => {
      const row: AdvancedSettingsPageRow = {
        ...pageRow(COREDNS_EXTRA_CONFIG, 'one line'),
        default: { known: true, value: COREFILE, uncertain: true },
      }
      renderWithProviders(<TwoInstances row={row} />)

      expect(instance('first').getByText('Default for new clusters: 3 lines')).toBeInTheDocument()
      expect(screen.getByRole('list', { name: 'first' })).not.toHaveTextContent(COREFILE_SECOND_LINE)
    })

    it('keeps the input for a one-line text, with the editor button at its end', () => {
      renderWithProviders(<TwoInstances row={pageRow(COREDNS_EXTRA_CONFIG, 'example.com:53')} />)

      expect(instance('first').getByRole('textbox', { name: 'CoreDNS extra config' })).toHaveValue('example.com:53')
      expect(
        instance('first').getByRole('button', { name: 'Open editor for CoreDNS extra config' })
      ).toBeInTheDocument()
      expect(screen.queryByText(/lines?$/)).not.toBeInTheDocument()
    })

    it('shows a read-only value on several lines as its summary and reason, with a View button and no Confirm', async () => {
      const row = { ...pageRow(COREDNS_EXTRA_CONFIG, COREFILE), editable: false, lockedReason: 'Set by Qovery.' }
      const { userEvent } = renderWithProviders(<TwoInstances row={row} />)

      expect(instance('first').getByText('example.com:53 {')).toBeInTheDocument()
      expect(instance('first').getByText('3 lines')).toBeInTheDocument()
      expect(instance('first').getByText('Set by Qovery.')).toBeInTheDocument()
      expect(screen.getByRole('list', { name: 'first' })).not.toHaveTextContent(COREFILE_SECOND_LINE)

      const view = instance('first').getByRole('button', { name: 'View CoreDNS extra config' })
      await userEvent.click(view)

      expect(editorText()).toHaveValue(COREFILE)
      expect(editorText()).toHaveAttribute('readonly')
      expect(within(editorDialog()).queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument()

      await userEvent.click(within(editorDialog()).getByRole('button', { name: 'Close' }))

      await waitFor(() => expect(view).toHaveFocus())
    })

    it('opens a read-only value on one line in View, with no Confirm', async () => {
      const row = {
        ...pageRow(COREDNS_EXTRA_CONFIG, 'example.com:53'),
        editable: false,
        lockedReason: 'Set by Qovery.',
      }
      const { userEvent } = renderWithProviders(<TwoInstances row={row} />)

      expect(instance('first').getByText('example.com:53')).toBeInTheDocument()
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument()

      await userEvent.click(instance('first').getByRole('button', { name: 'View CoreDNS extra config' }))

      expect(editorText()).toHaveValue('example.com:53')
      expect(editorText()).toHaveAttribute('readonly')
      expect(within(editorDialog()).queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument()
    })

    it('offers no View on a locked row with no value, even though it holds the default', () => {
      const row = {
        ...pageRow({ ...COREDNS_EXTRA_CONFIG, default: COREFILE }, COREFILE),
        valueText: NOT_SET,
        editable: false,
        lockedReason: 'Set by Qovery.',
      }
      renderWithProviders(<TwoInstances row={row} />)

      expect(instance('first').getByText(NOT_SET)).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /^(View|Open editor)/ })).not.toBeInTheDocument()
      expect(screen.getByRole('list', { name: 'first' })).not.toHaveTextContent(COREFILE_SECOND_LINE)
    })
  })

  describe('the editor', () => {
    it('confirms a value on several lines as a draft, and focuses the trigger that replaced the button', async () => {
      const { userEvent } = renderWithProviders(<TwoInstances row={pageRow(COREDNS_EXTRA_CONFIG, 'example.com:53')} />)

      await userEvent.click(instance('first').getByRole('button', { name: 'Open editor for CoreDNS extra config' }))
      await userEvent.clear(editorText())
      await userEvent.paste(COREFILE)
      await userEvent.click(within(editorDialog()).getByRole('button', { name: 'Confirm' }))

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(instance('first').getByText('Unsaved')).toBeInTheDocument()
      expect(instance('first').getByText('Was: example.com:53')).toBeInTheDocument()
      expect(screen.getByTestId('page-status')).toHaveTextContent('CoreDNS extra config: unsaved change')
      await waitFor(() => expect(corefileTrigger('first')).toHaveFocus())
    })

    it('dispatches nothing on an untouched Confirm, and focuses the button again', async () => {
      const dispatch = jest.fn()
      const { userEvent } = renderWithProviders(
        <ul>
          <SettingRow row={pageRow(COREDNS_EXTRA_CONFIG, 'example.com:53')} dispatch={dispatch} announce={jest.fn()} />
        </ul>
      )
      const button = screen.getByRole('button', { name: 'Open editor for CoreDNS extra config' })

      await userEvent.click(button)
      await userEvent.click(within(editorDialog()).getByRole('button', { name: 'Confirm' }))

      expect(dispatch).not.toHaveBeenCalled()
      await waitFor(() => expect(button).toHaveFocus())
    })

    it('clears the draft when the codes confirmed are the saved ones, written another way', async () => {
      const { userEvent } = renderWithProviders(<TwoInstances row={pageRow(CUSTOM_HTTP_ERRORS, '502, 503')} />)
      const input = instance('first').getByRole('textbox', { name: 'Custom HTTP errors' })

      await userEvent.type(input, '{Backspace}4')
      expect(instance('first').getByText('Unsaved')).toBeInTheDocument()

      await userEvent.click(instance('first').getByRole('button', { name: 'Open editor for Custom HTTP errors' }))
      const dialog = screen.getByRole('dialog', { name: 'Custom HTTP errors' })
      const text = within(dialog).getByRole('textbox', { name: 'Custom HTTP errors' })
      expect(text).toHaveValue('502\n504')
      await userEvent.clear(text)
      await userEvent.paste('502\n503')
      await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm' }))

      expect(screen.queryByText('Unsaved')).not.toBeInTheDocument()
      expect(input).toHaveValue('502, 503')
      expect(screen.getByTestId('page-status')).toHaveTextContent('Custom HTTP errors: back to 502, 503')
    })

    it.each([
      { kind: 'a definition with secret fields', overrides: { secret_fields: ['password'] } },
      { kind: 'a certificate', overrides: { kind: 'CERTIFICATE' } },
      { kind: 'a certificate list', overrides: { kind: 'CERTIFICATE_LIST' } },
    ])('opens no editor on $kind, editable or read-only', ({ overrides }) => {
      const definition = { ...COREDNS_EXTRA_CONFIG, ...overrides }
      renderWithProviders(
        <>
          <TwoInstances row={pageRow(definition, COREFILE)} />
          <ul>
            <SettingRow
              row={{ ...pageRow(definition, 'one line'), editable: false }}
              dispatch={jest.fn()}
              announce={jest.fn()}
            />
          </ul>
        </>
      )

      expect(screen.queryByRole('button', { name: /^(Open editor|View)/ })).not.toBeInTheDocument()
      expect(screen.getAllByText('3 lines')).toHaveLength(2)
    })
  })

  describe('with a topic name', () => {
    it('shows the topic name after the label and before the badge, in that copy only', async () => {
      const { userEvent } = renderWithProviders(
        <TwoInstances row={pageRow(POLICY_EVENT_LOGS, 'false')} firstTopicName="Network policies" />
      )

      await userEvent.click(instance('first').getByRole('switch', { name: 'Policy event logs, in Network policies' }))

      const topicName = instance('first').getByText('Network policies')
      expect(topicName).toHaveClass('text-sm', 'font-normal', 'text-neutral-subtle')
      expect(topicName.parentElement).toHaveTextContent(/^Policy event logs, in Network policiesUnsaved$/)
      expect(instance('first').getByText(', in')).toHaveClass('sr-only')
      expect(instance('second').queryByText('Network policies')).not.toBeInTheDocument()
      expect(instance('second').getByRole('switch', { name: 'Policy event logs' })).toBeChecked()
    })

    it('names a text field after its label and topic, in that copy only', () => {
      renderWithProviders(<TwoInstances row={pageRow(TAG, '1.10')} firstTopicName="Default backend" />)

      expect(
        instance('first').getByRole('textbox', { name: 'Default backend tag, in Default backend' })
      ).toBeInTheDocument()
      expect(instance('second').getByRole('textbox', { name: 'Default backend tag' })).toBeInTheDocument()
    })

    it('names the copy key button after the key and topic, in that copy only', () => {
      renderWithProviders(<TwoInstances row={pageRow(TAG, '1.10')} firstTopicName="Default backend" />)

      expect(instance('first').getByRole('button', { name: `Copy ${TAG.key}, in Default backend` })).toHaveTextContent(
        TAG.key
      )
      expect(instance('second').getByRole('button', { name: `Copy ${TAG.key}` })).toBeInTheDocument()
    })

    it('shows the topic name on a read-only row', () => {
      const row = { ...pageRow(TAG, '1.10'), editable: false }
      renderWithProviders(<TwoInstances row={row} firstTopicName="Default backend" />)

      expect(instance('first').getByText('Default backend')).toBeInTheDocument()
      expect(instance('second').queryByText('Default backend')).not.toBeInTheDocument()
    })
  })

  describe('a conflict', () => {
    const NOW = new Date('2027-01-01T12:00:00Z')
    const row = pageRow(TAG, '1.10')
    const draft: DraftEntry = {
      input: { type: 'text', text: '1.11' },
      base: '1.10',
      parsed: { ok: true, value: '1.11' },
    }
    const theirs = (changedAt: string | null): RowConflict => ({
      currentValue: '1.12',
      changedAt,
      origin: 'TERRAFORM_PROVIDER',
      input: draft.input,
    })
    const renderRow = (conflict?: RowConflict) =>
      renderWithProviders(
        <ul>
          <SettingRow row={row} draft={draft} conflict={conflict} dispatch={jest.fn()} announce={jest.fn()} />
        </ul>
      )

    beforeEach(() => {
      jest.useFakeTimers({ now: NOW })
    })

    afterEach(() => {
      jest.useRealTimers()
    })

    it('keeps its time current while the choice waits, as a description, never a live region', () => {
      renderRow(theirs(new Date(NOW.getTime() - 2 * 60_000).toISOString()))

      expect(screen.getByText('Changed to 1.12 by Terraform, 2 minutes ago.')).toBeInTheDocument()

      act(() => jest.advanceTimersByTime(60_000))

      const line = screen.getByText('Changed to 1.12 by Terraform, 3 minutes ago.')
      expect(screen.getByRole('textbox', { name: 'Default backend tag' })).toHaveAccessibleDescription(line.textContent)
      expect(line.closest('[aria-live], [role="status"], [role="alert"]')).toBeNull()
    })

    it('runs no timer without a conflict, or for a conflict without a date', () => {
      renderRow()
      expect(jest.getTimerCount()).toBe(0)

      renderRow(theirs(null))
      expect(screen.getByText('Changed to 1.12 by Terraform.')).toBeInTheDocument()
      expect(jest.getTimerCount()).toBe(0)
    })

    describe.each([
      {
        kind: 'choice',
        row: pageRow(CLUSTER_PROFILE, 'Small'),
        draft: { input: { type: 'choice', value: 'Large' }, base: 'Small', parsed: { ok: true, value: 'Large' } },
        currentValue: 'ExtraLarge',
        changed: 'Changed to Extra large by Terraform.',
      },
      {
        kind: 'multi-choice',
        row: pageRow(EKS_LOGS_TYPES, ['api']),
        draft: {
          input: { type: 'multi', values: ['api', 'audit'] },
          base: ['api'],
          parsed: { ok: true, value: ['api', 'audit'] },
        },
        currentValue: ['scheduler'],
        changed: 'Changed to Scheduler by Terraform.',
      },
    ] satisfies {
      kind: string
      row: AdvancedSettingsPageRow
      draft: DraftEntry
      currentValue: unknown
      changed: string
    }[])('on a $kind field', ({ row: choiceRow, draft: choiceDraft, currentValue, changed }) => {
      const trigger = () => screen.getByRole('button', { name: new RegExp(`^${choiceRow.label}: `) })

      it('shows a warning tied to the field, with the titles the list shows, and no red border', () => {
        renderWithProviders(
          <ul>
            <SettingRow
              row={choiceRow}
              draft={choiceDraft}
              conflict={{ currentValue, changedAt: null, origin: 'TERRAFORM_PROVIDER', input: choiceDraft.input }}
              dispatch={jest.fn()}
              announce={jest.fn()}
            />
          </ul>
        )

        const line = screen.getByText(changed).closest('p') as HTMLElement
        expect(line).toHaveClass('text-warning')
        expect(line.querySelector('.fa-triangle-exclamation')).not.toBeNull()
        expect(trigger()).toHaveAttribute('aria-invalid', 'true')
        expect(trigger()).toHaveAccessibleDescription(changed)
        expect(trigger()).not.toHaveClass('border-negative')
      })

      it('keeps the red border for a refused value', () => {
        renderWithProviders(
          <ul>
            <SettingRow
              row={choiceRow}
              draft={choiceDraft}
              apiError="Not on this plan."
              dispatch={jest.fn()}
              announce={jest.fn()}
            />
          </ul>
        )

        expect(trigger()).toHaveAttribute('aria-invalid', 'true')
        expect(trigger()).toHaveAccessibleDescription('Not on this plan.')
        expect(trigger()).toHaveClass('border-negative')
      })
    })

    describe.each([
      {
        kind: 'duration',
        row: pageRow(IMAGE_RETENTION, 31536000),
        typed: '60',
        currentValue: 2592000,
        shown: '30 days (about 1 month)',
        role: 'combobox',
      },
      {
        kind: 'percent',
        row: pageRow(CPU_THRESHOLD, 0.5),
        typed: '70%',
        currentValue: 0.8,
        shown: '80%',
        role: 'textbox',
      },
    ] as const)('on a $kind field', ({ row: numberRow, typed, currentValue, shown, role }) => {
      const input = { type: 'number', text: typed } as const
      const numberDraft = draftsReducer({}, { type: 'edit', row: numberRow, input })[numberRow.key]
      const field = () => screen.getByRole(role, { name: numberRow.label })
      const renderNumberRow = (props: { conflict?: RowConflict; apiError?: string }, announce = jest.fn()) =>
        renderWithProviders(
          <ul>
            <SettingRow row={numberRow} draft={numberDraft} {...props} dispatch={jest.fn()} announce={announce} />
          </ul>
        )

      it('writes the value in its unit in the conflict line and Use theirs, tied to the field with no red border', async () => {
        jest.useRealTimers()
        const announce = jest.fn()
        const changed = `Changed to ${shown} by Terraform.`
        const { userEvent } = renderNumberRow(
          { conflict: { currentValue, changedAt: null, origin: 'TERRAFORM_PROVIDER', input } },
          announce
        )

        const line = screen.getByText(changed).closest('p') as HTMLElement
        expect(line).toHaveClass('text-warning')
        expect(field()).toHaveAttribute('aria-invalid', 'true')
        expect(field().getAttribute('aria-describedby')?.split(' ')).toContain(line.id)
        expect(field().closest('[data-testid="input"]')).not.toHaveClass('input--error')
        expect(screen.getByRole('button', { name: 'Keep mine' })).toBeInTheDocument()

        await userEvent.click(screen.getByRole('button', { name: 'Use theirs' }))

        expect(announce).toHaveBeenCalledWith(`${numberRow.label}: back to ${shown}`)
      })

      it('shows a refused value under the field, with the red border', () => {
        renderNumberRow({ apiError: 'Not on this plan.' })

        const error = screen.getByText('Not on this plan.')
        expect(error).toHaveClass('text-negative')
        expect(field()).toHaveAttribute('aria-invalid', 'true')
        expect(field().getAttribute('aria-describedby')?.split(' ')).toContain(error.id)
        expect(field().closest('[data-testid="input"]')).toHaveClass('input--error')
      })
    })

    it.each([
      { currentValue: ['api', 'audit'], changed: 'Changed to API server, Audit by Terraform.' },
      {
        currentValue: ['api', 'audit', 'authenticator', 'controllerManager', 'scheduler'],
        changed: 'Changed to API server, Audit, Authentication, Controller manager, Scheduler by Terraform.',
      },
      { currentValue: ['api', 'kube-proxy'], changed: 'Changed to API server, kube-proxy by Terraform.' },
      { currentValue: [], changed: 'Changed to None by Terraform.' },
      { currentValue: null, changed: 'Changed to Not set by Terraform.' },
    ])('names each item of a multi-choice conflict set to $currentValue', ({ currentValue, changed }) => {
      const multiDraft: DraftEntry = {
        input: { type: 'multi', values: ['api'] },
        base: ['scheduler'],
        parsed: { ok: true, value: ['api'] },
      }
      renderWithProviders(
        <ul>
          <SettingRow
            row={pageRow(EKS_LOGS_TYPES, ['scheduler'])}
            draft={multiDraft}
            conflict={{ currentValue, changedAt: null, origin: 'TERRAFORM_PROVIDER', input: multiDraft.input }}
            dispatch={jest.fn()}
            announce={jest.fn()}
          />
        </ul>
      )

      expect(screen.getByText(changed)).toBeInTheDocument()
    })

    it('announces with Use theirs the items the conflict line names', async () => {
      const multiDraft: DraftEntry = {
        input: { type: 'multi', values: ['api'] },
        base: ['scheduler'],
        parsed: { ok: true, value: ['api'] },
      }
      const row = pageRow(EKS_LOGS_TYPES, ['scheduler'])
      const announce = jest.fn()
      const { userEvent } = renderWithProviders(
        <ul>
          <SettingRow
            row={row}
            draft={multiDraft}
            conflict={{
              currentValue: ['api', 'audit'],
              changedAt: null,
              origin: 'TERRAFORM_PROVIDER',
              input: multiDraft.input,
            }}
            dispatch={jest.fn()}
            announce={announce}
          />
        </ul>
      )

      await userEvent.click(screen.getByRole('button', { name: 'Use theirs' }))

      expect(announce).toHaveBeenCalledWith(`${row.label}: back to API server, Audit`)
    })
  })

  it('tabs from the field to Undo', async () => {
    const { userEvent } = renderWithProviders(<TwoInstances row={pageRow(POLICY_EVENT_LOGS, 'false')} />)
    const toggle = instance('first').getByRole('switch', { name: 'Policy event logs' })

    await userEvent.click(toggle)
    await userEvent.tab()

    expect(instance('first').getByRole('button', { name: 'Undo' })).toHaveFocus()
  })

  describe('notes', () => {
    it.each<[string, ClusterAdvancedSettingDefinition, 'combobox' | 'textbox']>([
      ['with common values', REQUEST_TIMEOUT, 'combobox'],
      ['without common values', { ...REQUEST_TIMEOUT, common_values: [], most_chosen: null }, 'textbox'],
    ])(
      'describes a number field with its unit, meaning, error, Locked line, then warnings (%s)',
      (_, definition, role) => {
        const lockedReason = 'It can be replaced, not emptied.'
        renderWithProviders(
          <ul>
            <SettingRow
              row={{ ...pageRow(definition, 60), lockedReason }}
              notes={[NEEDS_NOTE, REDEPLOY_NOTE]}
              apiError="Refused by the API."
              dispatch={jest.fn()}
              announce={jest.fn()}
            />
          </ul>
        )

        expect(screen.getByRole(role, { name: 'Request timeout' })).toHaveAccessibleDescription(
          `seconds 1 minute Refused by the API. ${lockedReason} ${NEEDS_TEXT}`
        )
      }
    )

    it('shows the same notes in both copies, with ids unique per copy, and only the category copy owns setting-<key>', () => {
      renderWithProviders(<TwoInstances row={pageRow(TAG, '1.10')} notes={[NEEDS_NOTE, REDEPLOY_NOTE]} />)

      const needs = Array.from(document.querySelectorAll('[data-accent-color] li > span')).filter(
        ({ textContent }) => textContent === NEEDS_TEXT
      )
      expect(needs).toHaveLength(2)
      expect(needs[0].id).not.toBe(needs[1].id)
      expect(document.getElementById(`setting-${TAG.key}`)).toBe(instance('second').getAllByRole('listitem')[0])
      expect(instance('first').getAllByRole('listitem')[0]).not.toHaveAttribute('id')
    })

    it('describes the field with its warning notes only', () => {
      renderWithProviders(<TwoInstances row={pageRow(TAG, '1.10')} notes={[NEEDS_NOTE, REDEPLOY_NOTE]} />)

      expect(instance('first').getByRole('textbox', { name: 'Default backend tag' })).toHaveAccessibleDescription(
        NEEDS_TEXT
      )
    })

    it('describes the switch with its warning notes', () => {
      renderWithProviders(<TwoInstances row={pageRow(POLICY_EVENT_LOGS, 'false')} notes={[NEEDS_NOTE]} />)

      expect(instance('first').getByRole('switch', { name: 'Policy event logs' })).toHaveAccessibleDescription(
        NEEDS_TEXT
      )
    })

    it('describes the field with a warning behind "Show more" while collapsed', () => {
      const warnings = ['A', 'B', 'C', 'D'].map(
        (name): SettingNote => ({
          id: `needs-${name}`,
          kind: 'needs',
          tone: 'warning',
          text: [`Needs ${name}.`],
        })
      )
      renderWithProviders(<TwoInstances row={pageRow(TAG, '1.10')} notes={warnings} />)

      expect(instance('first').getByRole('button', { name: 'Show 1 more note' })).toHaveAttribute(
        'aria-expanded',
        'false'
      )
      expect(instance('first').getByRole('textbox', { name: 'Default backend tag' })).toHaveAccessibleDescription(
        'Needs A. Needs B. Needs C. Needs D.'
      )
    })

    it('describes a text field with its error, then its warning notes', async () => {
      const { userEvent } = renderWithProviders(<TwoInstances row={pageRow(TAG, '1.10')} notes={[NEEDS_NOTE]} />)
      const input = instance('first').getByRole('textbox', { name: 'Default backend tag' })

      await userEvent.clear(input)

      expect(input).toHaveAccessibleDescription(`Enter a value ${NEEDS_TEXT}`)
    })

    it('describes the field of a setting that can be replaced, not emptied, with its locked line', () => {
      const lockedReason = 'It can be replaced, not emptied.'
      renderWithProviders(
        <>
          <TwoInstances row={{ ...pageRow(TAG, '1.10'), lockedReason }} notes={[NEEDS_NOTE]} />
          <ul aria-label="switch">
            <SettingRow
              row={{ ...pageRow(POLICY_EVENT_LOGS, 'false'), lockedReason }}
              dispatch={jest.fn()}
              announce={jest.fn()}
            />
          </ul>
        </>
      )

      expect(instance('first').getByRole('textbox', { name: 'Default backend tag' })).toHaveAccessibleDescription(
        `${lockedReason} ${NEEDS_TEXT}`
      )
      expect(instance('switch').getByRole('switch', { name: 'Policy event logs' })).toHaveAccessibleDescription(
        lockedReason
      )
    })

    it('calls "Go to setting" with the target key', async () => {
      const onGoToSetting = jest.fn()
      const { userEvent } = renderWithProviders(
        <TwoInstances row={pageRow(TAG, '1.10')} notes={[NEEDS_NOTE]} onGoToSetting={onGoToSetting} />
      )

      await userEvent.click(instance('first').getByRole('button', { name: 'Go to setting' }))

      expect(onGoToSetting).toHaveBeenCalledWith('karpenter.enabled')
    })

    it('offers no "Go to setting" without a target', () => {
      renderWithProviders(
        <TwoInstances
          row={pageRow(TAG, '1.10')}
          notes={[{ ...NEEDS_NOTE, target: undefined }]}
          onGoToSetting={jest.fn()}
        />
      )

      expect(screen.queryByRole('button', { name: 'Go to setting' })).not.toBeInTheDocument()
    })
  })
})
