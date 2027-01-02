import { type AdvancedSettingUnmetRequirement } from 'qovery-typescript-axios'
import {
  type NotesDefinition,
  type SettingNoteTarget,
  type SettingNotesInput,
  type SettingNotesRow,
  TERRAFORM_PROVIDER,
  buildSettingNotes,
  holds,
  holdsAValue,
} from './setting-notes'

const TOGGLE: NotesDefinition = { kind: 'TOGGLE', stored_as: 'BOOLEAN' }
const TEXT_TOGGLE: NotesDefinition = {
  kind: 'TOGGLE',
  stored_as: 'BOOLEAN_TEXT',
  boolean_texts: { on: 'on', off: 'off' },
}
const NUMBER: NotesDefinition = { kind: 'NUMBER', stored_as: 'NUMBER', unit: 'seconds' }
const TEXT: NotesDefinition = { kind: 'TEXT', stored_as: 'TEXT' }
const MULTI_CHOICE_CSV: NotesDefinition = { kind: 'MULTI_CHOICE', stored_as: 'COMMA_TEXT' }
const MULTI_CHOICE_LIST: NotesDefinition = { kind: 'MULTI_CHOICE', stored_as: 'TEXT_LIST' }

const STATIC_IP = 'aws.vpc.enable_static_ip'
const KARPENTER = 'karpenter.enabled'

function target(overrides: Partial<SettingNoteTarget> = {}): SettingNoteTarget {
  return {
    label: 'Karpenter',
    definition: TOGGLE,
    rendered: true,
    effectiveValue: false,
    hasDraft: false,
    hidden: false,
    ...overrides,
  }
}

function notesOf({
  row = {},
  hasDraft = false,
  effectiveValue = null,
  historyAvailable = true,
  saveRefused = false,
  targets = {},
}: {
  row?: Partial<SettingNotesRow>
  hasDraft?: boolean
  effectiveValue?: unknown
  historyAvailable?: boolean
  saveRefused?: boolean
  targets?: Record<string, SettingNoteTarget>
}) {
  const input: SettingNotesInput = {
    row: { key: STATIC_IP, definition: TOGGLE, ...row },
    hasDraft,
    effectiveValue,
    historyAvailable,
    saveRefused,
    lookup: (key) => targets[key],
  }
  return buildSettingNotes(input)
}

const texts = (notes: ReturnType<typeof notesOf>) =>
  notes.map(({ text }) => text.map((part) => (typeof part === 'string' ? part : `**${part.strong}**`)).join(''))

describe('holdsAValue', () => {
  it.each([
    ['a toggle that is on', true, TOGGLE, true],
    ['a toggle that is off', false, TOGGLE, false],
    ['a text toggle that is on', 'on', TEXT_TOGGLE, true],
    ['a text toggle that is off', 'off', TEXT_TOGGLE, false],
    ['a number', 0, NUMBER, true],
    ['a null number', null, NUMBER, false],
    ['a text', 'x', TEXT, true],
    ['an empty text', '', TEXT, false],
    ['a list', ['a'], MULTI_CHOICE_LIST, true],
    ['an empty list', [], MULTI_CHOICE_LIST, false],
  ])('reads %s', (_, value, definition, expected) => {
    expect(holdsAValue(value, definition)).toBe(expected)
  })
})

describe('buildSettingNotes', () => {
  it('gives no note to a row at its default with no draft on a consistent cluster', () => {
    expect(
      notesOf({
        row: {
          definition: {
            ...TOGGLE,
            requires: [{ key: KARPENTER, value: true, scope: 'CLUSTER' }],
            impact: [{ type: 'DOWNTIME', text: 'Nodes restart.' }],
          },
          lastChange: { changed_at: '2026-01-01T00:00:00Z', origin: TERRAFORM_PROVIDER },
          conflictsWith: [KARPENTER],
        },
        effectiveValue: false,
        targets: { [KARPENTER]: target({ effectiveValue: true }) },
      })
    ).toEqual([])
  })

  describe('Set with Terraform', () => {
    const TERRAFORM_NOTE =
      'Last set with Terraform. Update your code too, or the next terraform apply reverts this change.'

    it('shows on a draft whose last change came from Terraform, as a warning', () => {
      const notes = notesOf({
        row: { lastChange: { changed_at: '2026-01-01T00:00:00Z', origin: TERRAFORM_PROVIDER } },
        hasDraft: true,
      })

      expect(texts(notes)).toEqual([TERRAFORM_NOTE])
      expect(notes[0]).toMatchObject({ kind: 'terraform', tone: 'warning' })
    })

    it('is gone without a draft', () => {
      expect(notesOf({ row: { lastChange: { changed_at: null, origin: TERRAFORM_PROVIDER } } })).toEqual([])
    })

    it.each([
      ['an UNKNOWN origin', { lastChange: { changed_at: null, origin: 'UNKNOWN' } }, true],
      ['no last change', { lastChange: undefined }, true],
      [
        'a later change from the console',
        { lastChange: { changed_at: '2026-02-01T00:00:00Z', origin: 'CONSOLE' } },
        true,
      ],
      ['history that could not be read', { lastChange: { changed_at: null, origin: TERRAFORM_PROVIDER } }, false],
    ])('says nothing with %s', (_, row, historyAvailable) => {
      expect(notesOf({ row, hasDraft: true, historyAvailable })).toEqual([])
    })
  })

  describe('impacts', () => {
    const impact = [
      { type: 'SERVICES_REDEPLOY', text: 'API redeploy text' },
      { type: 'FUTURE_IMPACT', text: 'Something new happens.' },
      { type: 'PENDING_INSTANCES', text: 'API pending text' },
      { type: 'CLOUD_COST', text: 'Costs more.' },
      { type: 'DOWNTIME', text: 'Nodes restart.' },
    ]

    it('shows nothing without a draft', () => {
      expect(notesOf({ row: { definition: { ...TOGGLE, impact } }, effectiveValue: true })).toEqual([])
    })

    it('shows each impact with a draft, in order, with their tones', () => {
      const notes = notesOf({ row: { definition: { ...TOGGLE, impact } }, hasDraft: true, effectiveValue: true })

      expect(notes.map(({ kind, tone }) => [kind, tone])).toEqual([
        ['downtime', 'warning'],
        ['cost', 'warning'],
        ['pending', 'warning'],
        ['redeploy', 'info'],
        ['impact', 'info'],
      ])
      expect(texts(notes)).toEqual([
        'Nodes restart.',
        'Costs more.',
        'Instances that cannot be placed stay pending.',
        'Services use this value after their next deployment.',
        'Something new happens.',
      ])
    })

    it('skips an impact the API sends with an empty text', () => {
      const notes = notesOf({
        row: {
          definition: {
            ...TOGGLE,
            impact: [
              { type: 'DOWNTIME', text: '' },
              { type: 'FUTURE_IMPACT', text: '' },
            ],
          },
        },
        hasDraft: true,
      })

      expect(notes).toEqual([])
    })
  })

  describe('Needs', () => {
    const requiresKarpenter = {
      definition: { ...TOGGLE, requires: [{ key: KARPENTER, value: true, scope: 'CLUSTER' }] },
    }
    const unmetKarpenter: AdvancedSettingUnmetRequirement = {
      key: KARPENTER,
      label: 'Karpenter',
      needed_value: true,
      scope: 'CLUSTER',
    }
    const NEEDS_KARPENTER = 'Needs **Karpenter** turned on. The save is refused until it is.'

    it('takes the context answer while the target has no draft', () => {
      const notes = notesOf({
        row: { ...requiresKarpenter, unmetRequirements: [unmetKarpenter] },
        effectiveValue: true,
        targets: { [KARPENTER]: target({ effectiveValue: false }) },
      })

      expect(texts(notes)).toEqual([NEEDS_KARPENTER])
      expect(notes[0]).toMatchObject({ kind: 'needs', tone: 'warning', target: KARPENTER })
    })

    it('trusts the context over the saved value while the target has no draft', () => {
      const notes = notesOf({
        row: requiresKarpenter,
        effectiveValue: true,
        targets: { [KARPENTER]: target({ effectiveValue: false }) },
      })

      expect(notes).toEqual([])
    })

    it('is gone once the target is drafted to the needed value, and back once that draft is undone', () => {
      const row = { ...requiresKarpenter, unmetRequirements: [unmetKarpenter] }

      expect(
        notesOf({
          row,
          effectiveValue: true,
          targets: { [KARPENTER]: target({ effectiveValue: true, hasDraft: true }) },
        })
      ).toEqual([])
      expect(texts(notesOf({ row, effectiveValue: true, targets: { [KARPENTER]: target() } }))).toEqual([
        NEEDS_KARPENTER,
      ])
    })

    it('appears when the target is drafted off while the row holds a value', () => {
      const notes = notesOf({
        row: requiresKarpenter,
        effectiveValue: true,
        targets: { [KARPENTER]: target({ effectiveValue: false, hasDraft: true }) },
      })

      expect(texts(notes)).toEqual([NEEDS_KARPENTER])
    })

    it('says nothing while the row holds no value', () => {
      expect(
        notesOf({
          row: { ...requiresKarpenter, unmetRequirements: [unmetKarpenter] },
          effectiveValue: false,
          targets: { [KARPENTER]: target({ effectiveValue: false, hasDraft: true }) },
        })
      ).toEqual([])
    })

    it('never evaluates locally a target the context hides', () => {
      const notes = notesOf({
        row: requiresKarpenter,
        effectiveValue: true,
        targets: { [KARPENTER]: target({ effectiveValue: false, hasDraft: true, hidden: true }) },
      })

      expect(notes).toEqual([])
    })

    it('offers no "Go to setting" when the target is not rendered', () => {
      const notes = notesOf({
        row: { ...requiresKarpenter, unmetRequirements: [unmetKarpenter] },
        effectiveValue: true,
        targets: { [KARPENTER]: target({ rendered: false }) },
      })

      expect(notes[0].target).toBeUndefined()
    })

    it('shows a requirement that is not a setting as plain text, without a target', () => {
      const notes = notesOf({
        row: {
          unmetRequirements: [
            {
              key: null,
              label: 'A Docker Hub container registry with credentials in the organization',
              needed_value: true,
              scope: 'ORGANIZATION',
            },
          ],
        },
        effectiveValue: true,
      })

      expect(texts(notes)).toEqual([
        'Needs a Docker Hub container registry with credentials in the organization. The save is refused until there is one.',
      ])
      expect(notes[0].target).toBeUndefined()
    })

    it.each([
      ['An', 'An S3 bucket', 'Needs an S3 bucket. The save is refused until there is one.'],
      ['The', 'The organization registry', 'Needs the organization registry. The save is refused until there is one.'],
      ['no article', 'Another registry', 'Needs Another registry. The save is refused until there is one.'],
    ])('lowercases a leading article only (%s)', (_, label, expected) => {
      const notes = notesOf({
        row: { unmetRequirements: [{ key: null, label, needed_value: true, scope: 'ORGANIZATION' }] },
        effectiveValue: true,
      })

      expect(texts(notes)).toEqual([expected])
    })

    describe('after a refused save on the row', () => {
      it('drops the refusal sentence from a keyed note and keeps its "Go to setting"', () => {
        const notes = notesOf({
          row: { ...requiresKarpenter, unmetRequirements: [unmetKarpenter] },
          effectiveValue: true,
          saveRefused: true,
          targets: { [KARPENTER]: target() },
        })

        expect(texts(notes)).toEqual(['Needs **Karpenter** turned on.'])
        expect(notes[0].target).toBe(KARPENTER)
      })

      it('drops the refusal sentence from a note on a drafted target', () => {
        const notes = notesOf({
          row: requiresKarpenter,
          effectiveValue: true,
          saveRefused: true,
          targets: { [KARPENTER]: target({ hasDraft: true, effectiveValue: false }) },
        })

        expect(texts(notes)).toEqual(['Needs **Karpenter** turned on.'])
      })

      it('keeps a keyless note without its refusal sentence', () => {
        const notes = notesOf({
          row: { unmetRequirements: [{ key: null, label: 'A registry', needed_value: true, scope: 'ORGANIZATION' }] },
          effectiveValue: true,
          saveRefused: true,
        })

        expect(texts(notes)).toEqual(['Needs a registry.'])
      })
    })

    it('shows no note for a requirement with neither key nor label', () => {
      const notes = notesOf({
        row: { unmetRequirements: [{ key: null, label: '', needed_value: true, scope: 'ORGANIZATION' }] },
        effectiveValue: true,
      })

      expect(notes).toEqual([])
    })

    it.each([
      ['set to a value', NUMBER, 30, 'Needs **Karpenter** set to 30 seconds. The save is refused until it is.'],
      [
        'to include a value',
        MULTI_CHOICE_CSV,
        'audit',
        'Needs **Karpenter** to include audit. The save is refused until it is.',
      ],
      ['turned on, as a text toggle holds it', TEXT_TOGGLE, 'on', NEEDS_KARPENTER],
    ])('words a need %s', (_, definition, value, expected) => {
      const notes = notesOf({
        row: { definition: { ...TOGGLE, requires: [{ key: KARPENTER, value, scope: 'CLUSTER' }] } },
        effectiveValue: true,
        targets: { [KARPENTER]: target({ definition, effectiveValue: null, hasDraft: true }) },
      })

      expect(texts(notes)).toEqual([expected])
    })

    describe('agreement between the context and the local check', () => {
      const AGREEMENT: [string, NotesDefinition, unknown, unknown, boolean][] = [
        ['a toggle on', TOGGLE, true, true, true],
        ['a toggle off', TOGGLE, false, true, false],
        ['a text toggle on', TEXT_TOGGLE, 'on', 'on', true],
        ['a number', NUMBER, 30, 30, true],
        ['another number', NUMBER, 60, 30, false],
        ['a multi choice text with the value', MULTI_CHOICE_CSV, 'api, audit', 'audit', true],
        ['a multi choice text without it', MULTI_CHOICE_CSV, 'api', 'audit', false],
        ['a multi choice list with the value', MULTI_CHOICE_LIST, ['api', 'audit'], 'audit', true],
        ['a multi choice list without it', MULTI_CHOICE_LIST, [], 'audit', false],
      ]

      it.each(AGREEMENT)('agrees on %s', (_, definition, value, needed, met) => {
        const row = { definition: { ...TOGGLE, requires: [{ key: KARPENTER, value: needed, scope: 'CLUSTER' }] } }
        const fromContext = notesOf({
          row: { ...row, unmetRequirements: met ? [] : [{ ...unmetKarpenter, needed_value: needed }] },
          effectiveValue: true,
          targets: { [KARPENTER]: target({ definition, effectiveValue: value }) },
        })
        const local = notesOf({
          row,
          effectiveValue: true,
          targets: { [KARPENTER]: target({ definition, effectiveValue: value, hasDraft: true }) },
        })

        expect(holds(value, needed, definition)).toBe(met)
        expect(fromContext).toHaveLength(met ? 0 : 1)
        expect(local).toEqual(fromContext)
      })
    })
  })

  describe('Conflict', () => {
    const NGINX = 'nginx.enabled'

    it('shows on a row while both hold a value, with "Go to setting"', () => {
      const notes = notesOf({
        row: { conflictsWith: [NGINX] },
        effectiveValue: true,
        targets: { [NGINX]: target({ label: 'NGINX', effectiveValue: true }) },
      })

      expect(texts(notes)).toEqual(['Use one of the two: remove **NGINX** first.'])
      expect(notes[0]).toMatchObject({ kind: 'conflict', tone: 'warning', target: NGINX })
    })

    it('says nothing while the other holds no value', () => {
      expect(
        notesOf({
          row: { conflictsWith: [NGINX] },
          effectiveValue: true,
          targets: { [NGINX]: target({ label: 'NGINX', effectiveValue: false, hasDraft: true }) },
        })
      ).toEqual([])
    })
  })

  it('shows the unsupported reason as an info note', () => {
    const notes = notesOf({ row: { unsupportedReason: 'Only on clusters with Karpenter.' }, effectiveValue: true })

    expect(texts(notes)).toEqual(['Only on clusters with Karpenter.'])
    expect(notes[0]).toMatchObject({ kind: 'unsupported', tone: 'info' })
  })

  it('orders Needs, Conflict, Terraform, then impacts, then Not supported', () => {
    const notes = notesOf({
      row: {
        definition: {
          ...TOGGLE,
          requires: [{ key: KARPENTER, value: true, scope: 'CLUSTER' }],
          impact: [
            { type: 'SERVICES_REDEPLOY', text: '' },
            { type: 'DOWNTIME', text: 'Nodes restart.' },
          ],
        },
        conflictsWith: ['nginx.enabled'],
        lastChange: { changed_at: null, origin: TERRAFORM_PROVIDER },
        unsupportedReason: 'Only on clusters with Karpenter.',
      },
      hasDraft: true,
      effectiveValue: true,
      targets: {
        [KARPENTER]: target({ hasDraft: true }),
        'nginx.enabled': target({ label: 'NGINX', effectiveValue: true }),
      },
    })

    expect(notes.map(({ kind }) => kind)).toEqual([
      'needs',
      'conflict',
      'terraform',
      'downtime',
      'redeploy',
      'unsupported',
    ])
  })
})
