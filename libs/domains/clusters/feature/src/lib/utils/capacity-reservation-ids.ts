import { type KarpenterGpuNodePoolOverride } from 'qovery-typescript-axios'

const CAPACITY_RESERVATION_ID_PATTERN = /^cr-[0-9a-z]+$/
export const MAX_CAPACITY_RESERVATION_IDS = 30
export const MAX_CAPACITY_RESERVATION_ID_LENGTH = 64

export function parseCapacityReservationIds(text: string): string[] {
  return text.split(/[\s,]+/).filter(Boolean)
}

export function validateCapacityReservationIds(ids: string[]): true | string {
  if (ids.length > MAX_CAPACITY_RESERVATION_IDS) {
    return `Enter at most ${MAX_CAPACITY_RESERVATION_IDS} capacity reservation ids.`
  }

  const seenIds = new Set<string>()
  for (const id of ids) {
    if (id.length > MAX_CAPACITY_RESERVATION_ID_LENGTH) {
      return `"${id}" is longer than ${MAX_CAPACITY_RESERVATION_ID_LENGTH} characters.`
    }
    if (!CAPACITY_RESERVATION_ID_PATTERN.test(id)) {
      return `"${id}" is not a valid capacity reservation id: use "cr-" followed by lowercase letters and digits.`
    }
    if (seenIds.has(id)) {
      return `"${id}" is listed more than once.`
    }
    seenIds.add(id)
  }

  return true
}

export function toCapacityReservationIdsValue(ids: string[]): KarpenterGpuNodePoolOverride['capacity_reservation_ids'] {
  // The client types this field as a Set (uniqueItems), but a Set serializes to {} and the API expects a JSON array.
  return ids as unknown as KarpenterGpuNodePoolOverride['capacity_reservation_ids']
}
