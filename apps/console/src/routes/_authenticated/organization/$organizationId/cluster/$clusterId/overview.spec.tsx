import { type z } from 'zod'
import { Route } from './overview'

describe('Cluster overview search params', () => {
  const searchSchema = Route.options.validateSearch as z.ZodType

  it('keeps the nodepool of the link', () => {
    expect(searchSchema.parse({ nodepool: 'stable' })).toEqual({ nodepool: 'stable' })
    expect(searchSchema.parse({})).toEqual({})
  })

  it.each([123, true])('ignores a nodepool the router parsed as %p', (nodepool) => {
    expect(searchSchema.parse({ nodepool })).toEqual({ nodepool: undefined })
  })
})
