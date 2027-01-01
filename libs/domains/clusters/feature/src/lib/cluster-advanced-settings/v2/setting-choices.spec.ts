import { type ClusterAdvancedSettingDefinition } from 'qovery-typescript-axios'
import {
  ALL_SELECTED,
  type ChoiceLine,
  type ChoiceRow,
  DEFAULT_BADGE,
  MOST_CHOSEN_BADGE,
  NONE_SELECTED,
  UNKNOWN_VALUE,
  UNKNOWN_VALUE_HINT,
  USE_ANOTHER_VALUE,
  allChoiceLines,
  anotherValueText,
  choiceBadges,
  choiceLines,
  choiceTitle,
  currentLineIndex,
  displayedLine,
  filterChoiceLines,
  hasChoiceSearch,
  isKnownChoiceValue,
  isLineChecked,
  isRawMultiSummary,
  matchChoice,
  moveActive,
  multiChoiceLines,
  multiItemTexts,
  multiSummary,
  refusedReasonOf,
  searchStartLine,
  selectedLineIndex,
  toggleMultiValue,
  typeAhead,
} from './setting-choices'
import {
  CLUSTER_PROFILE,
  EKS_LOGS_TYPES,
  KAPSULE_ONLY_REASON,
  LOAD_BALANCER_SIZE,
  LOGS_RETENTION,
  MIRRORING_MODE,
  NODE_AMI,
  RETRY_ON,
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

describe('searchStartLine', () => {
  const checkedIn = (values: unknown[] | null) => (line: ChoiceLine) => isLineChecked(line, values)

  it('starts on the checked match, else the first match, never on "Not set" or a stored line', () => {
    const lines = filterChoiceLines(multiChoiceLines(choiceRow(RETRY_ON, 'envoy-ratelimited')), 'retr')

    expect(titles(lines)).toEqual(['Not set', 'envoy-ratelimited', 'retriable-4xx', 'retriable-status-codes'])
    expect(searchStartLine(lines, checkedIn(null))).toBe(2)
    expect(searchStartLine(lines, checkedIn(['envoy-ratelimited']))).toBe(2)
    expect(searchStartLine(lines, checkedIn(['retriable-status-codes']))).toBe(3)
  })

  it('starts on a single choice match, and on nothing when no choice matches', () => {
    const lines = allChoiceLines(choiceRow({ ...LOGS_RETENTION, can_be_unset: true }, 42))
    const isSaved = (line: ChoiceLine) => line.value === 42

    expect(searchStartLine(filterChoiceLines(lines, '365'), isSaved)).toBe(2)
    expect(searchStartLine(filterChoiceLines(lines, 'nothing like it'), isSaved)).toBe(-1)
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

describe('use another value', () => {
  const amiLines = (saved: unknown) => allChoiceLines(choiceRow(NODE_AMI, saved))

  it('ends the list with "Use another value" on a key that accepts other values, and only there', () => {
    const lines = amiLines('AmazonLinux2023')

    expect(titles(lines)).toEqual(['Amazon Linux 2023', 'Bottlerocket', 'Amazon Linux 2', USE_ANOTHER_VALUE])
    expect(lines[3]).toEqual({
      kind: 'another',
      value: undefined,
      title: USE_ANOTHER_VALUE,
      refused: false,
      badges: [],
    })
    expect(titles(amiLines('ami-0abc'))).toEqual([
      'ami-0abc',
      'Amazon Linux 2023',
      'Bottlerocket',
      'Amazon Linux 2',
      USE_ANOTHER_VALUE,
    ])
    expect(allChoiceLines(choiceRow(CLUSTER_PROFILE, 'Forbidden')).map(({ kind }) => kind)).not.toContain('another')
  })

  it('keeps "Use another value" through any search', () => {
    const lines = allChoiceLines(choiceRow({ ...LOGS_RETENTION, accepts_other_values: true }, 90))

    expect(titles(filterChoiceLines(lines, 'nothing like it'))).toStrictEqual(['Use another value'])
    expect(titles(filterChoiceLines(lines, '3653'))).toStrictEqual(['3653 days, about 10 years', 'Use another value'])
    expect(searchStartLine(filterChoiceLines(lines, 'nothing like it'), () => false)).toBe(-1)
  })

  it('holds a typed value no line holds on "Use another value", and every other value on its own line', () => {
    const lines = amiLines('ami-0abc')

    expect(currentLineIndex(lines, 'ami-0def', NODE_AMI.key)).toBe(4)
    expect(currentLineIndex(lines, 'ami-0abc', NODE_AMI.key)).toBe(0)
    expect(currentLineIndex(lines, 'Bottlerocket', NODE_AMI.key)).toBe(2)
    expect(currentLineIndex(lines, 'bottlerocket', NODE_AMI.key)).toBe(4)
    expect(currentLineIndex(lines, null, NODE_AMI.key)).toBe(-1)
    const profile = allChoiceLines(choiceRow(CLUSTER_PROFILE, 'Small'))
    expect(currentLineIndex(profile, 'Forbidden', CLUSTER_PROFILE.key)).toBe(-1)
  })

  it('folds a typed value onto a choice only for load_balancer.size', () => {
    const sizes = allChoiceLines(choiceRow({ ...LOAD_BALANCER_SIZE, accepts_other_values: true }, 'lb-s'))

    expect(currentLineIndex(sizes, 'LB-GP-M', LOAD_BALANCER_SIZE.key)).toBe(1)
    expect(currentLineIndex(amiLines('AmazonLinux2023'), 'BOTTLEROCKET', NODE_AMI.key)).toBe(3)
  })

  it('starts the text with the current value only when no choice holds it, exactly as stored', () => {
    expect(anotherValueText(amiLines('ami-0abc'), 'ami-0abc', NODE_AMI.key)).toBe('ami-0abc')
    expect(anotherValueText(amiLines('ami-0abc'), ' ami-0def ', NODE_AMI.key)).toBe(' ami-0def ')
    expect(anotherValueText(amiLines('ami-0abc'), 'Bottlerocket', NODE_AMI.key)).toBe('')
    expect(anotherValueText(amiLines('AmazonLinux2023'), 'AmazonLinux2023', NODE_AMI.key)).toBe('')
    const nullable = { ...NODE_AMI, can_be_unset: true }
    expect(anotherValueText(allChoiceLines(choiceRow(nullable, null)), null, NODE_AMI.key)).toBe('')
  })

  it('starts the text empty on a value that is not set, never as the text null', () => {
    expect(anotherValueText(amiLines(null), null, NODE_AMI.key)).toBe('')
    expect(anotherValueText(amiLines(undefined), undefined, NODE_AMI.key)).toBe('')
  })

  it('shows the current value on "Use another value" only when that line holds it', () => {
    const lines = amiLines('AmazonLinux2023')
    const another = lines[3]

    expect(displayedLine(another, another, ' ami-0def ')).toEqual({ ...another, valueText: ' ami-0def ' })
    expect(displayedLine(another, lines[0], 'AmazonLinux2023')).toBe(another)
    expect(displayedLine(another, undefined, undefined)).toBe(another)
    expect(displayedLine(lines[0], lines[0], 'AmazonLinux2023')).toBe(lines[0])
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

describe('several choices', () => {
  const ALL_LOG_TYPES = ['api', 'audit', 'authenticator', 'controllerManager', 'scheduler']
  const lineOf = (row: ChoiceRow, value: unknown) =>
    multiChoiceLines(row).find((line) => line.value === value) as ChoiceLine
  const toggle = (row: ChoiceRow, values: unknown[] | null, value: unknown) =>
    toggleMultiValue(values, lineOf(row, value), row)

  describe('multiChoiceLines', () => {
    it('lists the choices in the API order, with no "Not set" line when the setting cannot be unset', () => {
      const lines = multiChoiceLines(choiceRow(EKS_LOGS_TYPES, ['audit']))

      expect(titles(lines)).toEqual(['API server', 'Audit', 'Authentication', 'Controller manager', 'Scheduler'])
    })

    it('lists "Not set" first when the setting can be unset, with no explanation when q-core sends none', () => {
      const [unset] = multiChoiceLines(choiceRow(RETRY_ON, 'reset'))

      expect(unset).toEqual(expect.objectContaining({ kind: 'unset', value: null, explanation: undefined }))
    })

    it('explains "Not set" with when_unset when q-core sends one', () => {
      const explained = { ...RETRY_ON, when_unset: 'Envoy retries nothing.' }
      const [unset] = multiChoiceLines(choiceRow(explained, 'reset'))

      expect(unset).toMatchObject({ kind: 'unset', explanation: 'Envoy retries nothing.' })
    })

    it('shows the "Good for" text of a log type that has one', () => {
      const audit = multiChoiceLines(choiceRow(EKS_LOGS_TYPES, ['api'])).find((line) => line.value === 'audit')

      expect(audit).toMatchObject({ title: 'Audit', whenToUse: 'compliance and investigations' })
    })

    it('lists each saved item that is no choice once, as an unknown line, before the choices', () => {
      const lines = multiChoiceLines(choiceRow(EKS_LOGS_TYPES, ['kube-proxy', 'api', 'etcd', 'kube-proxy']))

      expect(lines.slice(0, 2)).toEqual([
        expect.objectContaining({
          kind: 'unknown',
          value: 'kube-proxy',
          title: 'kube-proxy',
          explanation: UNKNOWN_VALUE,
        }),
        expect.objectContaining({ kind: 'unknown', value: 'etcd' }),
      ])
      expect(lines).toHaveLength(7)
    })

    it('reads the unknown items of a comma text without the spaces around them', () => {
      const lines = multiChoiceLines(choiceRow(RETRY_ON, 'reset, envoy-ratelimited'))

      expect(lines[1]).toMatchObject({ kind: 'unknown', value: 'envoy-ratelimited' })
    })
  })

  describe('isLineChecked', () => {
    const row = choiceRow(RETRY_ON, null)
    const [unset, ...choices] = multiChoiceLines(row)

    it('checks "Not set" only for null', () => {
      expect(isLineChecked(unset, null)).toBe(true)
      expect(isLineChecked(unset, [])).toBe(false)
    })

    it('checks a choice in the values, and none for null', () => {
      expect(isLineChecked(choices[0], ['5xx'])).toBe(true)
      expect(isLineChecked(choices[0], ['reset'])).toBe(false)
      expect(isLineChecked(choices[0], null)).toBe(false)
    })
  })

  describe('toggleMultiValue', () => {
    it("adds a checked item in the API's order, whatever the order it was picked in", () => {
      const row = choiceRow(EKS_LOGS_TYPES, ['scheduler'])

      expect(toggle(row, ['scheduler'], 'api')).toEqual(['api', 'scheduler'])
      expect(toggle(row, ['scheduler', 'api'], 'audit')).toEqual(['api', 'audit', 'scheduler'])
    })

    it('removes an unchecked item, and gives [] on a list once none is left', () => {
      const row = choiceRow(EKS_LOGS_TYPES, ['api'])

      expect(toggle(row, ['api', 'audit'], 'audit')).toEqual(['api'])
      expect(toggle(row, ['api'], 'api')).toEqual([])
    })

    it('gives null on a comma text once none is left', () => {
      const row = choiceRow(RETRY_ON, 'reset')

      expect(toggle(row, ['reset'], 'reset')).toBeNull()
    })

    it('gives [] on a comma text saved as "", so unchecking back to it is the saved value', () => {
      const row = choiceRow(RETRY_ON, '')

      expect(toggle(row, ['reset'], 'reset')).toEqual([])
    })

    it('puts unknown items after the known ones, in their stored order', () => {
      const row = choiceRow(EKS_LOGS_TYPES, ['zeta', 'audit', 'alpha'])

      expect(toggle(row, ['zeta', 'audit'], 'alpha')).toEqual(['audit', 'zeta', 'alpha'])
      expect(toggle(row, ['alpha', 'audit'], 'zeta')).toEqual(['audit', 'zeta', 'alpha'])
      expect(toggle(row, ['zeta', 'audit', 'alpha'], 'zeta')).toEqual(['audit', 'alpha'])
    })

    it('gives null for the "Not set" line, whatever was checked', () => {
      const row = choiceRow(RETRY_ON, 'reset')

      expect(toggle(row, ['reset', 'connect-failure'], null)).toBeNull()
      expect(toggle(row, null, null)).toBeNull()
    })

    it('starts from none when the value was not set', () => {
      const row = choiceRow(RETRY_ON, null)

      expect(toggle(row, null, 'reset')).toEqual(['reset'])
    })
  })

  describe('multiSummary', () => {
    const lines = multiChoiceLines(choiceRow(EKS_LOGS_TYPES, ALL_LOG_TYPES))

    it('reads "Not set" for null and "None" for []', () => {
      expect(multiSummary(null, lines)).toBe('Not set')
      expect(multiSummary([], lines)).toBe(NONE_SELECTED)
    })

    it('reads the title of the one checked choice', () => {
      expect(multiSummary(['controllerManager'], lines)).toBe('Controller manager')
    })

    it('reads "All" when every line is checked, in any order', () => {
      expect(multiSummary([...ALL_LOG_TYPES].reverse(), lines)).toBe(ALL_SELECTED)
    })

    it('counts the checked lines out of all lines', () => {
      expect(multiSummary(['api', 'audit', 'scheduler'], lines)).toBe('3 of 5 selected')
    })

    it('counts unknown items in both numbers, and reads one alone as it is', () => {
      const withExtra = multiChoiceLines(choiceRow(EKS_LOGS_TYPES, ['api', 'kube-proxy']))

      expect(multiSummary(['api', 'kube-proxy'], withExtra)).toBe('2 of 6 selected')
      expect(multiSummary(['kube-proxy'], withExtra)).toBe('kube-proxy')
      expect(multiSummary([...ALL_LOG_TYPES, 'kube-proxy'], withExtra)).toBe(ALL_SELECTED)
    })

    it('leaves the "Not set" line out of the count', () => {
      const retryLines = multiChoiceLines(choiceRow(RETRY_ON, 'reset'))

      expect(multiSummary(['reset', '5xx'], retryLines)).toBe('2 of 13 selected')
    })
  })

  describe('isRawMultiSummary', () => {
    const lines = multiChoiceLines(choiceRow(EKS_LOGS_TYPES, ['api', 'kube-proxy']))

    it('is raw only for one checked item that is no choice', () => {
      expect(isRawMultiSummary(['kube-proxy'], lines)).toBe(true)
      expect(isRawMultiSummary(['kube-proxy', 'kube-proxy'], lines)).toBe(true)
      expect(isRawMultiSummary(['etcd'], lines)).toBe(true)
      expect(isRawMultiSummary(['api'], lines)).toBe(false)
      expect(isRawMultiSummary(['api', 'kube-proxy'], lines)).toBe(false)
      expect(isRawMultiSummary([], lines)).toBe(false)
      expect(isRawMultiSummary(null, lines)).toBe(false)
    })
  })

  describe('multiItemTexts', () => {
    it('reads each item as its title, an item that is no choice raw and marked unknown', () => {
      const row = choiceRow(EKS_LOGS_TYPES, null)

      expect(multiItemTexts(['api', 'kube-proxy', 'authenticator'], row)).toEqual([
        { text: 'API server', unknown: false },
        { text: 'kube-proxy', unknown: true },
        { text: 'Authentication', unknown: false },
      ])
      expect(multiItemTexts([], row)).toEqual([])
      expect(multiItemTexts(null, row)).toBeNull()
    })

    it('splits a comma text', () => {
      expect(multiItemTexts('reset, connect-failure', choiceRow(RETRY_ON, null))).toEqual([
        { text: 'reset', unknown: false },
        { text: 'connect-failure', unknown: false },
      ])
    })
  })
})
