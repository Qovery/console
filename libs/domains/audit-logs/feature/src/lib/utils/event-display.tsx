import {
  type OrganizationEventResponse,
  type OrganizationEventSubTargetType,
  OrganizationEventType,
} from 'qovery-typescript-axios'
import { match } from 'ts-pattern'
import { Icon } from '@qovery/shared/ui'
import { upperCaseFirstLetter } from '@qovery/shared/util-js'

export const formatEventName = (eventType?: OrganizationEventType) =>
  eventType === OrganizationEventType.SKILL_VIEW
    ? 'Viewed in the Console'
    : match(eventType)
        .with(OrganizationEventType.MAINTENANCE_OPERATOR, () => 'Maintenance · Operator Update')
        .otherwise((type) => (type ?? '').split('_').map(upperCaseFirstLetter).join(' '))

export const formatSubTargetType = (subTargetType: OrganizationEventSubTargetType) =>
  upperCaseFirstLetter(subTargetType)?.replace(/_/g, ' ')

export const isEventResultNegative = (eventType?: OrganizationEventType): boolean =>
  eventType === OrganizationEventType.ACCESS_DENIED ||
  // A preset save the security review refused: nothing was saved.
  eventType === OrganizationEventType.SKILL_PRESET_REJECTED ||
  // IP_ALLOWLIST_WOULD_REFUSE stays neutral: Qovery let those requests through.
  eventType === OrganizationEventType.IP_ALLOWLIST_REFUSED ||
  (eventType?.toLowerCase().includes('fail') ?? false)

// id is optional in the generated type; the fallback keeps rows apart without it.
export const getEventRowId = (event: OrganizationEventResponse, index: number) =>
  event.id ?? `${event.timestamp}-${index}`

export function EventIcon({ eventType }: { eventType?: OrganizationEventType }) {
  return (
    match(eventType)
      .with(
        OrganizationEventType.CREATE,
        OrganizationEventType.ACCEPT,
        OrganizationEventType.DEPLOYED,
        OrganizationEventType.STOPPED,
        OrganizationEventType.RESTARTED,
        OrganizationEventType.UPDATE,
        OrganizationEventType.DEPLOYED_DRY_RUN,
        OrganizationEventType.TERRAFORM_FORCE_UNLOCK_SUCCEEDED,
        OrganizationEventType.TERRAFORM_MIGRATE_STATE_SUCCEEDED,
        () => <Icon iconName="circle-check" className="text-positive" />
      )
      .with(
        OrganizationEventType.DELETE_QUEUED,
        OrganizationEventType.STOP_QUEUED,
        OrganizationEventType.RESTART_QUEUED,
        OrganizationEventType.DEPLOY_QUEUED,
        OrganizationEventType.UNINSTALL_QUEUED,
        OrganizationEventType.FORCE_RUN_QUEUED,
        OrganizationEventType.FORCE_RUN_QUEUED_DELETE,
        OrganizationEventType.FORCE_RUN_QUEUED_DEPLOY,
        OrganizationEventType.FORCE_RUN_QUEUED_STOP,
        () => <Icon iconName="hourglass-start" className="text-neutral-subtle" />
      )
      .with(
        OrganizationEventType.TRIGGER_CANCEL,
        OrganizationEventType.TRIGGER_DELETE,
        OrganizationEventType.TRIGGER_DEPLOY,
        OrganizationEventType.TRIGGER_UNINSTALL,
        OrganizationEventType.TRIGGER_DEPLOY_DRY_RUN,
        OrganizationEventType.TRIGGER_FORCE_RUN,
        OrganizationEventType.TRIGGER_FORCE_RUN_DELETE,
        OrganizationEventType.TRIGGER_FORCE_RUN_DEPLOY,
        OrganizationEventType.TRIGGER_FORCE_RUN_STOP,
        OrganizationEventType.TRIGGER_REDEPLOY,
        OrganizationEventType.TRIGGER_RESTART,
        OrganizationEventType.TRIGGER_STOP,
        OrganizationEventType.TRIGGER_TERRAFORM_FORCE_UNLOCK,
        OrganizationEventType.TRIGGER_TERRAFORM_MIGRATE_STATE,
        OrganizationEventType.OPERATOR_UPDATE,
        () => <Icon iconName="rocket-launch" className="text-neutral-subtle" />
      )
      .with(OrganizationEventType.DELETE, OrganizationEventType.DELETED, () => (
        <Icon iconName="trash-can" className="text-neutral-subtle" />
      ))
      .with(OrganizationEventType.CLONE, () => <Icon iconName="copy" className="text-neutral-subtle" />)
      .with(OrganizationEventType.DRY_RUN, () => <Icon iconName="rotate-right" className="text-neutral-subtle" />)
      .with(OrganizationEventType.MAINTENANCE, OrganizationEventType.MAINTENANCE_OPERATOR, () => (
        <Icon iconName="wrench" className="text-neutral-subtle" />
      ))
      .with(OrganizationEventType.FORCE_RUN_SUCCEEDED, () => (
        <Icon iconName="circle-check" className="text-neutral-subtle" />
      ))
      .with(OrganizationEventType.REMOTE_DEBUG, () => (
        <Icon iconName="cloud-arrow-up" className="text-neutral-subtle" />
      ))
      .with(OrganizationEventType.SHELL, () => <Icon iconName="terminal" className="text-neutral-subtle" />)
      .with(OrganizationEventType.SKILL_LOAD, () => <Icon iconName="file-import" className="text-neutral-subtle" />)
      // Someone read a resolved skill in the Console. Audited, not an agent load.
      .with(OrganizationEventType.SKILL_VIEW, () => <Icon iconName="eye" className="text-neutral-subtle" />)
      // A skill preset save the security review refused: nothing was saved.
      .with(OrganizationEventType.SKILL_PRESET_REJECTED, () => (
        <Icon iconName="shield-exclamation" className="text-neutral-subtle" />
      ))
      .otherwise(() =>
        isEventResultNegative(eventType) ? <Icon iconName="circle-exclamation" className="text-negative" /> : null
      )
  )
}
