import { type SettingsSearchField, type SettingsSearchMatch } from '@qovery/shared/util-js'
import { type AdvancedSettingsPageCategory, type AdvancedSettingsPageRow } from './build-advanced-settings-page'
import { opensDetails, searchView, settingRowId, topicTitleRanges } from './settings-search-view'

function pageRow(key: string): AdvancedSettingsPageRow {
  return {
    key,
    label: key,
    valueText: '',
    unsupported: false,
    unsupportedChoices: [],
    saved: null,
    default: { known: false },
    editable: true,
  }
}

const CATEGORIES: AdvancedSettingsPageCategory[] = [
  {
    id: 'traffic',
    title: 'Traffic',
    hash: 'traffic',
    isOther: false,
    count: 3,
    topics: [{ id: 'timeouts', title: 'Timeouts', rows: [pageRow('a'), pageRow('b'), pageRow('c')] }],
  },
  {
    id: 'security',
    title: 'Security',
    hash: 'security',
    isOther: false,
    count: 1,
    topics: [{ id: 'isolation', title: 'Isolation', rows: [pageRow('d')] }],
  },
]

function found(fields: SettingsSearchField[], terms = ['gateway']): SettingsSearchMatch {
  return { tier: 0, fields, terms }
}

describe('searchView', () => {
  it('keeps the rows that pass, sorted by rank inside their topic, and drops empty categories', () => {
    const view = searchView(CATEGORIES, ({ key }) => key !== 'd', ['c', 'a', 'b'])

    expect(view.map(({ hash, count }) => [hash, count])).toEqual([['traffic', 3]])
    expect(view[0].topics[0].rows.map(({ key }) => key)).toEqual(['c', 'a', 'b'])
  })

  it('puts a shown row without rank after the ranked ones', () => {
    const view = searchView(CATEGORIES, () => true, ['b', 'd'])

    expect(view[0].topics[0].rows.map(({ key }) => key)).toEqual(['b', 'a', 'c'])
    expect(view[1].topics[0].rows.map(({ key }) => key)).toEqual(['d'])
  })
})

describe('opensDetails', () => {
  it.each<[string, SettingsSearchField[], boolean]>([
    ['the details alone', ['details'], true],
    ['the use case alone', ['useCase'], true],
    ['the details and the topic title', ['details', 'topicTitle'], true],
    ['the details and the label', ['label', 'details'], false],
    ['the details and the sentence', ['sentence', 'details'], false],
    ['the key alone', ['key'], false],
    ['the topic words alone', ['topicSearchWords'], false],
  ])('is %p for a match in %s', (_, fields, expected) => {
    expect(opensDetails(found(fields))).toBe(expected)
  })
})

describe('topicTitleRanges', () => {
  const rows = [pageRow('a'), pageRow('b')]

  it('marks the whole title for a row found through the topic words alone', () => {
    const matches = new Map([['a', found(['topicSearchWords'])]])

    expect(topicTitleRanges('Timeouts', rows, matches)).toEqual([[0, 8]])
  })

  it('marks the words of the title for a row found through it alone', () => {
    const matches = new Map([['a', found(['topicTitle'], ['gateway'])]])

    expect(topicTitleRanges('Gateway timeouts', rows, matches)).toEqual([[0, 7]])
  })

  it('marks nothing when every row is found through its own text', () => {
    const matches = new Map([
      ['a', found(['label', 'topicSearchWords'])],
      ['b', found(['sentence'])],
    ])

    expect(topicTitleRanges('Timeouts', rows, matches)).toBeUndefined()
  })

  it('marks nothing on a topic with no title', () => {
    expect(topicTitleRanges(undefined, rows, new Map([['a', found(['topicSearchWords'])]]))).toBeUndefined()
  })
})

describe('settingRowId', () => {
  it('keeps clear of the category hashes', () => {
    expect(settingRowId('traffic')).toBe('setting-traffic')
  })
})
