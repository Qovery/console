import {
  parseCapacityReservationIds,
  toCapacityReservationIdsValue,
  validateCapacityReservationIds,
} from './capacity-reservation-ids'

describe('parseCapacityReservationIds', () => {
  it('should split ids on commas, spaces and new lines', () => {
    expect(parseCapacityReservationIds('cr-1, cr-2\ncr-3  ,\n')).toEqual(['cr-1', 'cr-2', 'cr-3'])
  })

  it('should return an empty list for an empty text', () => {
    expect(parseCapacityReservationIds('  \n ')).toEqual([])
  })
})

describe('validateCapacityReservationIds', () => {
  it('should accept valid ids', () => {
    expect(validateCapacityReservationIds(['cr-0a1b2c3d4e5f60718', 'cr-1'])).toBe(true)
    expect(validateCapacityReservationIds([])).toBe(true)
  })

  it('should reject a malformed id', () => {
    expect(validateCapacityReservationIds(['CR-1'])).toBe(
      '"CR-1" is not a valid capacity reservation id: use "cr-" followed by lowercase letters and digits.'
    )
  })

  it('should reject a duplicate id', () => {
    expect(validateCapacityReservationIds(['cr-1', 'cr-1'])).toBe('"cr-1" is listed more than once.')
  })

  it('should reject more than 30 ids', () => {
    const ids = Array.from({ length: 31 }, (_, index) => `cr-${index}`)

    expect(validateCapacityReservationIds(ids)).toBe('Enter at most 30 capacity reservation ids.')
    expect(validateCapacityReservationIds(ids.slice(0, 30))).toBe(true)
  })

  it('should reject an id longer than 64 characters', () => {
    const longId = `cr-${'a'.repeat(62)}`

    expect(validateCapacityReservationIds([longId])).toBe(`"${longId}" is longer than 64 characters.`)
    expect(validateCapacityReservationIds([longId.slice(0, 64)])).toBe(true)
  })
})

describe('toCapacityReservationIdsValue', () => {
  it('should serialize as a JSON array', () => {
    expect(JSON.stringify({ capacity_reservation_ids: toCapacityReservationIdsValue(['cr-1', 'cr-2']) })).toBe(
      '{"capacity_reservation_ids":["cr-1","cr-2"]}'
    )
    expect(JSON.stringify({ capacity_reservation_ids: toCapacityReservationIdsValue([]) })).toBe(
      '{"capacity_reservation_ids":[]}'
    )
  })
})
