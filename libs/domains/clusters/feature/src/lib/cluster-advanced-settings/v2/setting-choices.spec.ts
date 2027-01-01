import { type ClusterAdvancedSettingDefinition } from 'qovery-typescript-axios'
import {
  type ChoiceLine,
  type ChoiceRow,
  DEFAULT_BADGE,
  MOST_CHOSEN_BADGE,
  UNKNOWN_VALUE_HINT,
  allChoiceLines,
  choiceBadges,
  choiceLines,
  choiceTitle,
  filterChoiceLines,
  hasChoiceSearch,
  isKnownChoiceValue,
  matchChoice,
  moveActive,
  refusedReasonOf,
  selectedLineIndex,
  typeAhead,
} from './setting-choices'
import {
  CLUSTER_PROFILE,
  KAPSULE_ONLY_REASON,
  LOAD_BALANCER_SIZE,
  LOGS_RETENTION,
  MIRRORING_MODE,
  NODE_AMI,
  TRANSITION_TO_IA,
  ZONES_COUNT,
} from './setting-choices.fixtures'
import { defaultOf } from './setting-codec'

function choiceRow(
  definition: ClusterAdvancedSettingDefinition,
  saved: unknown,
  overrides: Partial<ChoiceRow> = {}
): ChoiceRow {
  return {
    key: definition.key,
    saved,
    default: defaultOf(definition, undefined),
    definition,
    unsupportedChoices: [],
    ...overrides,
  }
}

const titles = (lines: ChoiceLine[]) => lines.map(({ title }) => title)

describe('matchChoice', () => {
  it('matches a number choice exactly, never its text', () => {
    expect(matchChoice(3, ZONES_COUNT, ZONES_COUNT.key)).toEqual({ choice: ZONES_COUNT.choices?.[2], folded: false })
    expect(matchChoice('3', ZONES_COUNT, ZONES_COUNT.key)).toEqual({ folded: false })
  })

  it('matches the "" choice of the EFS transition as "Never"', () => {
    expect(matchChoice('', TRANSITION_TO_IA, TRANSITION_TO_IA.key).choice?.title).toBe('Never')
    expect(matchChoice(null, TRANSITION_TO_IA, TRANSITION_TO_IA.key)).toEqual({ folded: false })
  })

  it('folds the case of the load balancer size only', () => {
    expect(matchChoice('LB-S', LOAD_BALANCER_SIZE, LOAD_BALANCER_SIZE.key)).toEqual({
      choice: LOAD_BALANCER_SIZE.choices?.[0],
      folded: true,
    })
    expect(matchChoice('medium', CLUSTER_PROFILE, CLUSTER_PROFILE.key)).toEqual({ folded: false })
  })
})

describe('choiceTitle', () => {
  it('gives the title of a choice, of a folded spelling, and the raw text of an unknown value', () => {
    expect(choiceTitle('AFTER_7_DAYS', choiceRow(TRANSITION_TO_IA, ''))).toBe('After 7 days')
    expect(choiceTitle('', choiceRow(TRANSITION_TO_IA, ''))).toBe('Never')
    expect(choiceTitle('LB-S', choiceRow(LOAD_BALANCER_SIZE, 'LB-S'))).toBe('Small')
    expect(choiceTitle('Forbidden', choiceRow(CLUSTER_PROFILE, 'Forbidden'))).toBe('Forbidden')
    expect(choiceTitle(4, choiceRow(ZONES_COUNT, 4))).toBe('4')
    expect(choiceTitle(null, choiceRow(CLUSTER_PROFILE, null))).toBe('Not set')
  })
})

describe('choiceBadges', () => {
  it('marks the certain default and the most chosen choice', () => {
    const row = choiceRow(CLUSTER_PROFILE, 'Small')

    expect(choiceBadges('Medium', row)).toEqual([DEFAULT_BADGE, MOST_CHOSEN_BADGE])
    expect(choiceBadges('Small', row)).toEqual([])
  })

  it('gives no Default badge when the default is uncertain or unknown', () => {
    const uncertain = choiceRow(CLUSTER_PROFILE, 'Small', {
      default: defaultOf(CLUSTER_PROFILE, { default: 'Large', default_uncertain: true }),
    })
    const unknown = choiceRow(ZONES_COUNT, 3, { default: { known: false } })

    expect(choiceBadges('Large', uncertain)).toEqual([])
    expect(choiceBadges('Medium', uncertain)).toEqual([MOST_CHOSEN_BADGE])
    expect(choiceBadges(3, unknown)).toEqual([])
  })
})

describe('choiceLines', () => {
  it('lists the choices in the API order with their value, explanation, "Good for" and caution', () => {
    const lines = choiceLines(choiceRow(MIRRORING_MODE, 'Service'))

    expect(titles(lines)).toEqual(['One repository per service', 'One repository for the cluster', 'No copy'])
    expect(lines[1]).toEqual({
      kind: 'choice',
      value: 'Cluster',
      title: 'One repository for the cluster',
      valueText: 'Cluster',
      explanation: 'Fewer repositories. The registry must support lifecycle policies (EKS, GKE, AKS).',
      whenToUse: undefined,
      caution: 'Refused on Scaleway Kapsule.',
      refused: false,
      refusedReason: undefined,
      badges: [],
    })
    expect(choiceLines(choiceRow(CLUSTER_PROFILE, 'Small'))[0].whenToUse).toBe(
      'development, staging, small internal tools'
    )
  })

  it('keeps the mono value even when it equals the title, and shows "" for the empty text', () => {
    const profile = choiceLines(choiceRow(CLUSTER_PROFILE, 'Small'))
    const transition = choiceLines(choiceRow(TRANSITION_TO_IA, 'AFTER_30_DAYS'))

    expect(profile[0]).toMatchObject({ title: 'Small', valueText: 'Small' })
    expect(transition[6]).toMatchObject({ title: 'Never', value: '', valueText: '""' })
  })

  it('keeps empty texts out of the line', () => {
    const [first] = choiceLines(choiceRow(TRANSITION_TO_IA, 'AFTER_30_DAYS'))

    expect(first.explanation).toBeUndefined()
    expect(first.whenToUse).toBeUndefined()
    expect(first.caution).toBeUndefined()
  })

  it('marks refused choices with their reason, in place of "Good for"', () => {
    const row = choiceRow(CLUSTER_PROFILE, 'Small', {
      unsupportedChoices: [{ value: 'ExtraLarge', reason: 'Not on this plan.' }],
    })

    expect(choiceLines(row)[3]).toMatchObject({
      refused: true,
      refusedReason: 'Not on this plan.',
      whenToUse: undefined,
    })
    expect(choiceLines(row)[0]).toMatchObject({ refused: false, refusedReason: undefined })
  })

  it('keeps a choice refused with an empty reason refused, without a reason', () => {
    const row = choiceRow(CLUSTER_PROFILE, 'Small', { unsupportedChoices: [{ value: 'Large', reason: '' }] })

    expect(choiceLines(row)[2]).toMatchObject({ refused: true, refusedReason: undefined, whenToUse: undefined })
    expect(refusedReasonOf('Large', row)).toBeUndefined()
  })

  it('lists an unknown stored value first, with its hint, and keeps the choices', () => {
    const lines = choiceLines(choiceRow(CLUSTER_PROFILE, 'Forbidden'))

    expect(lines[0]).toEqual({
      kind: 'unknown',
      value: 'Forbidden',
      title: 'Forbidden',
      explanation: UNKNOWN_VALUE_HINT,
      refused: false,
      badges: [],
    })
    expect(titles(lines.slice(1))).toEqual(['Small', 'Medium', 'Large', 'Extra large'])
  })

  it('lists no unknown line for a known value or a folded spelling', () => {
    expect(choiceLines(choiceRow(CLUSTER_PROFILE, 'Small'))).toHaveLength(4)
    expect(choiceLines(choiceRow(LOAD_BALANCER_SIZE, 'LB-S'))).toHaveLength(4)
  })

  it('lists a custom value on a key that accepts other values without the unknown hint', () => {
    const [first] = choiceLines(choiceRow(NODE_AMI, 'ami-0abc'))

    expect(first).toEqual({
      kind: 'other',
      value: 'ami-0abc',
      title: 'ami-0abc',
      explanation: undefined,
      refused: false,
      badges: [],
    })
  })

  it('lists "Not set" first only when the setting can be unset, with when_unset as its explanation', () => {
    const nullable = { ...CLUSTER_PROFILE, can_be_unset: true, when_unset: 'Qovery picks the profile.' }

    expect(choiceLines(choiceRow(CLUSTER_PROFILE, 'Small')).some(({ kind }) => kind === 'unset')).toBe(false)
    expect(choiceLines(choiceRow(nullable, 'Small'))[0]).toEqual({
      kind: 'unset',
      value: null,
      title: 'Not set',
      explanation: 'Qovery picks the profile.',
      refused: false,
      badges: [],
    })
    expect(choiceLines(choiceRow({ ...nullable, when_unset: '' }, null))[0].explanation).toBeUndefined()
    expect(choiceLines(choiceRow(nullable, null))).toHaveLength(5)
  })

  it('reads a null on a setting that cannot be unset as an unknown value', () => {
    expect(choiceLines(choiceRow(CLUSTER_PROFILE, null))[0]).toMatchObject({ kind: 'unknown', value: null })
  })
})

describe('filterChoiceLines', () => {
  it('filters choices by title, value or explanation, and never hides Not set or the unknown line', () => {
    const nullable = { ...LOGS_RETENTION, can_be_unset: true }
    const lines = allChoiceLines(choiceRow(nullable, 42))

    expect(titles(filterChoiceLines(lines, 'about 1 year'))).toEqual([
      'Not set',
      '42',
      '365 days, about 1 year',
      '400 days, about 1 year',
      '545 days, about 1 year',
    ])
    expect(titles(filterChoiceLines(lines, '3653'))).toEqual(['Not set', '42', '3653 days, about 10 years'])
    expect(titles(filterChoiceLines(lines, 'nothing like it'))).toEqual(['Not set', '42'])
    expect(filterChoiceLines(lines, '  ')).toBe(lines)
  })

  it('searches only above 8 choices', () => {
    expect(hasChoiceSearch(allChoiceLines(choiceRow(LOGS_RETENTION, 90)))).toBe(true)
    expect(hasChoiceSearch(allChoiceLines(choiceRow(CLUSTER_PROFILE, 'Forbidden')))).toBe(false)
    const eight = { ...LOGS_RETENTION, choices: LOGS_RETENTION.choices?.slice(0, 8) }
    const nine = { ...LOGS_RETENTION, choices: LOGS_RETENTION.choices?.slice(0, 9) }
    expect(hasChoiceSearch(allChoiceLines(choiceRow(eight, 'x')))).toBe(false)
    expect(hasChoiceSearch(allChoiceLines(choiceRow(nine, 1)))).toBe(true)
  })
})

describe('selectedLineIndex', () => {
  it('selects the exact line, the folded line, or the unknown line', () => {
    const profile = allChoiceLines(choiceRow(CLUSTER_PROFILE, 'Large'))
    const sizes = allChoiceLines(choiceRow(LOAD_BALANCER_SIZE, 'LB-S'))
    const unknown = allChoiceLines(choiceRow(CLUSTER_PROFILE, 'Forbidden'))

    expect(selectedLineIndex(profile, 'Large', CLUSTER_PROFILE.key)).toBe(2)
    expect(selectedLineIndex(sizes, 'LB-S', LOAD_BALANCER_SIZE.key)).toBe(0)
    expect(selectedLineIndex(unknown, 'Forbidden', CLUSTER_PROFILE.key)).toBe(0)
    expect(selectedLineIndex(unknown, 'Small', CLUSTER_PROFILE.key)).toBe(1)
  })
})

describe('isKnownChoiceValue and refusedReasonOf', () => {
  it('knows choices and folded spellings, and null only when the setting can be unset', () => {
    expect(isKnownChoiceValue('', choiceRow(TRANSITION_TO_IA, ''))).toBe(true)
    expect(isKnownChoiceValue('LB-S', choiceRow(LOAD_BALANCER_SIZE, 'LB-S'))).toBe(true)
    expect(isKnownChoiceValue('Forbidden', choiceRow(CLUSTER_PROFILE, 'Forbidden'))).toBe(false)
    expect(isKnownChoiceValue(null, choiceRow(CLUSTER_PROFILE, null))).toBe(false)
    expect(isKnownChoiceValue(null, choiceRow({ ...CLUSTER_PROFILE, can_be_unset: true }, null))).toBe(true)
  })

  it('gives the reason of a refused value, folded spellings included', () => {
    const row = choiceRow(MIRRORING_MODE, 'Disabled', {
      unsupportedChoices: [{ value: 'Disabled', reason: KAPSULE_ONLY_REASON }],
    })
    const sizes = choiceRow(LOAD_BALANCER_SIZE, 'LB-GP-XL', {
      unsupportedChoices: [{ value: 'lb-gp-xl', reason: 'Too big here.' }],
    })

    expect(refusedReasonOf('Disabled', row)).toBe(KAPSULE_ONLY_REASON)
    expect(refusedReasonOf('Service', row)).toBeUndefined()
    expect(refusedReasonOf('LB-GP-XL', sizes)).toBe('Too big here.')
  })
})

describe('keyboard moves', () => {
  const lines = allChoiceLines(choiceRow(TRANSITION_TO_IA, 'AFTER_30_DAYS'))

  it('moves with Up, Down, Home and End, and stops at the ends', () => {
    expect(moveActive(lines, 0, 'ArrowDown')).toBe(1)
    expect(moveActive(lines, 6, 'ArrowDown')).toBe(6)
    expect(moveActive(lines, 3, 'ArrowUp')).toBe(2)
    expect(moveActive(lines, 0, 'ArrowUp')).toBe(0)
    expect(moveActive(lines, -1, 'ArrowUp')).toBe(6)
    expect(moveActive(lines, 4, 'Home')).toBe(0)
    expect(moveActive(lines, 1, 'End')).toBe(6)
    expect(moveActive([], 0, 'ArrowDown')).toBe(-1)
  })

  it('moves to the next title starting with the letter, and refines with more letters', () => {
    expect(typeAhead(lines, 0, 'a')).toBe(1)
    expect(typeAhead(lines, 5, 'a')).toBe(0)
    expect(typeAhead(lines, 0, 'n')).toBe(6)
    expect(typeAhead(lines, 1, 'after 9')).toBe(5)
    expect(typeAhead(lines, 2, 'z')).toBe(2)
  })
})
