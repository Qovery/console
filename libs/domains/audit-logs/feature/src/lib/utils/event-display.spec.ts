import { OrganizationEventType } from 'qovery-typescript-axios'
import { getEventRowId, isEventResultNegative } from './event-display'

describe('isEventResultNegative', () => {
  it.each([
    OrganizationEventType.DEPLOY_FAILED,
    OrganizationEventType.TERRAFORM_FORCE_UNLOCK_FAILED,
    OrganizationEventType.POLICY_FAILED,
    OrganizationEventType.ACCESS_DENIED,
    OrganizationEventType.SKILL_PRESET_REJECTED,
    OrganizationEventType.IP_ALLOWLIST_REFUSED,
  ])('should treat %s as negative', (eventType) => {
    expect(isEventResultNegative(eventType)).toBe(true)
  })

  it.each([
    OrganizationEventType.IP_ALLOWLIST_WOULD_REFUSE,
    OrganizationEventType.UPDATE,
    OrganizationEventType.DEPLOY_QUEUED,
    OrganizationEventType.MCP,
    OrganizationEventType.TERRAFORM_FORCE_UNLOCK_SUCCEEDED,
  ])('should not treat %s as negative', (eventType) => {
    expect(isEventResultNegative(eventType)).toBe(false)
  })

  it('should not treat an event with no type as negative', () => {
    expect(isEventResultNegative(undefined)).toBe(false)
  })
})

describe('getEventRowId', () => {
  it('should use the event id', () => {
    expect(getEventRowId({ id: 'event-1', timestamp: '2026-12-28T13:54:00Z' }, 3)).toBe('event-1')
  })

  it('should fall back to the timestamp and the index when the id is missing', () => {
    expect(getEventRowId({ timestamp: '2026-12-28T13:54:00Z' }, 3)).toBe('2026-12-28T13:54:00Z-3')
  })
})
