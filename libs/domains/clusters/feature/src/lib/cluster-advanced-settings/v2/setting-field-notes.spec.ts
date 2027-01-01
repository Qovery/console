import { type ClusterAdvancedSettingDefinition } from 'qovery-typescript-axios'
import { type AdvancedSettingsPageRow } from './build-advanced-settings-page'
import { RETRY_ON, STATUS_CODES } from './setting-choices.fixtures'
import { type FieldInput, defaultOf } from './setting-codec'
import { type Drafts, draftsReducer } from './setting-drafts'
import { RETRY_ON_KEY, settingFieldNotes } from './setting-field-notes'

const NOTE = 'Add the codes in Status codes to retry'

function pageRow(definition: ClusterAdvancedSettingDefinition, saved: unknown): AdvancedSettingsPageRow {
  return {
    key: definition.key,
    label: definition.label ?? definition.key,
    valueText: String(saved),
    unsupported: false,
    unsupportedChoices: [],
    saved,
    default: defaultOf(definition, undefined),
    definition,
    editable: true,
  }
}

const edit = (drafts: Drafts, row: AdvancedSettingsPageRow, input: FieldInput) =>
  draftsReducer(drafts, { type: 'edit', row, input })

describe('settingFieldNotes', () => {
  it('points to the status codes when retry_on holds status codes and none is set', () => {
    for (const codes of [null, '', '  ', ',', ' , ', [], ['', ' ']]) {
      const rows = [pageRow(RETRY_ON, 'reset,retriable-status-codes'), pageRow(STATUS_CODES, codes)]

      expect(settingFieldNotes(rows, {})).toEqual({ [RETRY_ON_KEY]: NOTE })
    }
  })

  it('adds no note when codes are set', () => {
    for (const codes of ['503', ',503', ['503']]) {
      const rows = [pageRow(RETRY_ON, 'retriable-status-codes'), pageRow(STATUS_CODES, codes)]

      expect(settingFieldNotes(rows, {})).toEqual({})
    }
  })

  it('adds no note when the status codes setting cannot be edited', () => {
    const readOnly = { ...pageRow(STATUS_CODES, null), editable: false }
    const unsupported = { ...pageRow(STATUS_CODES, null), unsupported: true }

    for (const statusCodes of [readOnly, unsupported]) {
      expect(settingFieldNotes([pageRow(RETRY_ON, 'retriable-status-codes'), statusCodes], {})).toEqual({})
    }
  })

  it('points to the status codes when their draft holds only commas', () => {
    const statusCodes = pageRow(STATUS_CODES, '503')
    const rows = [pageRow(RETRY_ON, 'retriable-status-codes'), statusCodes]

    const commas = edit({}, statusCodes, { type: 'text', text: ',' })

    expect(settingFieldNotes(rows, commas)).toEqual({ [RETRY_ON_KEY]: NOTE })
  })

  it('adds no note when retry_on does not hold status codes, or is not set', () => {
    expect(settingFieldNotes([pageRow(RETRY_ON, 'reset'), pageRow(STATUS_CODES, null)], {})).toEqual({})
    expect(settingFieldNotes([pageRow(RETRY_ON, null), pageRow(STATUS_CODES, null)], {})).toEqual({})
  })

  it('follows the drafts of both settings', () => {
    const retryOn = pageRow(RETRY_ON, 'reset')
    const statusCodes = pageRow(STATUS_CODES, null)
    const rows = [retryOn, statusCodes]

    const checked = edit({}, retryOn, { type: 'multi', values: ['reset', 'retriable-status-codes'] })
    expect(settingFieldNotes(rows, checked)).toEqual({ [RETRY_ON_KEY]: NOTE })

    const withCodes = edit(checked, statusCodes, { type: 'text', text: '503' })
    expect(settingFieldNotes(rows, withCodes)).toEqual({})
  })

  it('takes the label from the status codes definition', () => {
    const rows = [
      pageRow(RETRY_ON, 'retriable-status-codes'),
      pageRow({ ...STATUS_CODES, label: 'Codes to retry' }, null),
    ]

    expect(settingFieldNotes(rows, {})).toEqual({ [RETRY_ON_KEY]: 'Add the codes in Codes to retry' })
  })

  it('adds no note when the status codes setting is not on the page', () => {
    expect(settingFieldNotes([pageRow(RETRY_ON, 'retriable-status-codes')], {})).toEqual({})
  })
})
