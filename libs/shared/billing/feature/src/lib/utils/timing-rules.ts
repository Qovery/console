// When a plan change applies, from pricing-api's web/src/billing-kit/rules.ts.
import type { EffectiveAt } from '@qovery/shared/billing/data-access'

interface TimedQuote {
  direction: string
  effective_at: string
  can_apply: boolean
  conflicts: unknown[]
  timings?: EffectiveAt[]
}

/** When a quoted change may apply, the default first (an older server: the quote's own time). */
export function timingsOf(q: { effective_at: string; timings?: EffectiveAt[] }): EffectiveAt[] {
  if (q.timings && q.timings.length > 0) return q.timings
  return q.effective_at === 'now' || q.effective_at === 'term_end' ? [q.effective_at] : []
}

/** Whether the change can be confirmed at that time: one made now must fit today's usage. */
export function canApplyAt(q: TimedQuote, at: EffectiveAt): boolean {
  if (at === q.effective_at) return q.can_apply
  if (q.direction === 'same') return false
  return at === 'term_end' || q.conflicts.length === 0
}

/** The plan picker's note on when a plan would apply: a choice, the renewal, or nothing (now). */
export function optionTiming(q?: {
  direction: string
  effective_at: string
  timings?: EffectiveAt[]
}): 'choice' | 'renewal' | null {
  if (!q || q.direction === 'same') return null
  const ts = timingsOf(q)
  if (ts.length > 1) return 'choice'
  return ts[0] === 'term_end' ? 'renewal' : null
}

/** The bill for a time the customer picked, else the quoted one. */
export function billAt<B>(
  result: { bill?: B; bills?: Partial<Record<EffectiveAt, B>> },
  at?: EffectiveAt
): B | undefined {
  return (at && result.bills?.[at]) || result.bill
}

/** A scheduled change agreed with Qovery: the console cannot undo it. */
export function scheduledByQovery(s?: object | null): boolean {
  return !!(s && (s as { by_qovery?: boolean }).by_qovery)
}
