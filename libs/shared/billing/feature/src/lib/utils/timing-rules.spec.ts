import { changeBlockedText } from './subscription-rules'
import { billAt, canApplyAt, optionTiming, scheduledByQovery, timingsOf } from './timing-rules'

const base = { direction: 'upgrade', effective_at: 'term_end', can_apply: true, conflicts: [] as unknown[] }

describe('plan change timing', () => {
  it('lists the timings offered, the default first', () => {
    expect(timingsOf({ ...base, timings: ['term_end', 'now'] })).toEqual(['term_end', 'now'])
    expect(timingsOf({ effective_at: 'now' })).toEqual(['now'])
    expect(timingsOf({ effective_at: '' })).toEqual([])
  })

  it('confirms a change now only when it fits today', () => {
    expect(canApplyAt(base, 'now')).toBe(true)
    expect(canApplyAt({ ...base, direction: 'downgrade', conflicts: [{}] }, 'now')).toBe(false)
    expect(canApplyAt({ ...base, direction: 'downgrade', conflicts: [{}] }, 'term_end')).toBe(true)
    expect(canApplyAt({ ...base, can_apply: false }, 'term_end')).toBe(false)
    expect(canApplyAt({ ...base, direction: 'same' }, 'now')).toBe(false)
  })

  it('notes when a plan in the picker would apply', () => {
    expect(optionTiming({ ...base, timings: ['term_end', 'now'] })).toBe('choice')
    expect(optionTiming({ ...base, timings: ['term_end'] })).toBe('renewal')
    expect(optionTiming({ ...base, effective_at: 'now', timings: ['now'] })).toBeNull()
    expect(optionTiming(undefined)).toBeNull()
  })

  it('shows the bill of the time picked', () => {
    const r = { bill: 'renewal', bills: { now: 'today', term_end: 'renewal' } }
    expect(billAt(r, 'now')).toBe('today')
    expect(billAt(r, undefined)).toBe('renewal')
    expect(billAt({ bill: 'only' }, 'now')).toBe('only')
  })

  it('says when Qovery scheduled the change', () => {
    expect(scheduledByQovery({ by_qovery: true })).toBe(true)
    expect(scheduledByQovery({ plan: 'GROWTH' })).toBe(false)
    expect(scheduledByQovery(null)).toBe(false)
    expect(changeBlockedText({ available: false, code: 'CHANGE_SCHEDULED_BY_QOVERY' }, 'plan')?.contact).toBe(true)
  })
})
