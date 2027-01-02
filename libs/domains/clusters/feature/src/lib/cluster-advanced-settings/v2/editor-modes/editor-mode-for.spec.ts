import { type ClusterAdvancedSettingDefinition } from 'qovery-typescript-axios'
import { SETTINGS_JSON_LANGUAGE } from '@qovery/shared/ui'
import { editorModeFor } from './editor-mode-for'
import { LOG_FORMAT, LONG_TEXT, NO_DEFAULT, STATUS_CODES, modeRow } from './mode-fixtures'

const rowOf = (definition: Partial<ClusterAdvancedSettingDefinition>) => modeRow(definition)

describe('editorModeFor', () => {
  it('opens a long text as plain text', () => {
    const mode = editorModeFor(rowOf({ ...LONG_TEXT, key: 'dns.coredns.extra_config' }))
    expect(mode?.language).toBe('plaintext')
    expect(mode?.validate('a\nb').status).toBe('2 lines')
  })

  it('opens the Envoy log format as JSON', () => {
    const mode = editorModeFor(rowOf(LOG_FORMAT))
    expect(mode?.language).toBe(SETTINGS_JSON_LANGUAGE)
    expect(mode?.validate('{"path": "%REQ(:PATH)%"}').status).toBe('Valid JSON')
  })

  it('opens status codes stored as a comma text', () => {
    const mode = editorModeFor(rowOf(STATUS_CODES))
    expect(mode?.validate('502, 503').status).toBe('2 status codes')
  })

  it('picks from the kind and the storage, not from the key', () => {
    expect(editorModeFor(rowOf({ ...LONG_TEXT, key: 'any.future.snippet' }))?.language).toBe('plaintext')
    expect(editorModeFor(rowOf({ ...STATUS_CODES, key: 'envoy.gateway_api.retry.http_status_codes' }))).toBeDefined()
  })

  it('opens no editor for another kind or storage', () => {
    expect(
      editorModeFor(rowOf({ key: 'envoy.custom_http_errors', kind: 'STATUS_CODES', stored_as: 'TEXT_LIST' }))
    ).toBeUndefined()
    expect(editorModeFor(rowOf({ ...LONG_TEXT, stored_as: 'MAP' }))).toBeUndefined()
    expect(
      editorModeFor(rowOf({ key: 'envoy.default_backend.image', kind: 'TEXT', stored_as: 'TEXT' }))
    ).toBeUndefined()
    expect(editorModeFor(rowOf({ ...LOG_FORMAT, kind: 'TEXT' }))).toBeUndefined()
    expect(editorModeFor({ saved: null, default: NO_DEFAULT, definition: undefined })).toBeUndefined()
  })

  it('never opens a secret or a certificate', () => {
    expect(editorModeFor(rowOf({ ...LONG_TEXT, secret_fields: ['tls_key'] }))).toBeUndefined()
    expect(editorModeFor(rowOf({ ...LONG_TEXT, kind: 'CERTIFICATE' }))).toBeUndefined()
    expect(editorModeFor(rowOf({ ...LONG_TEXT, kind: 'CERTIFICATE_LIST' }))).toBeUndefined()
  })
})
