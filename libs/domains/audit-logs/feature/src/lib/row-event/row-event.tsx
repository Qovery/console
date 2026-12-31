import { Link, useParams } from '@tanstack/react-router'
import clsx from 'clsx'
import {
  type OrganizationEventResponse,
  OrganizationEventSubTargetType,
  OrganizationEventTargetType,
  OrganizationEventType,
} from 'qovery-typescript-axios'
import { type MouseEvent, useState } from 'react'
import { match } from 'ts-pattern'
import { type ValidTargetIds } from '@qovery/domains/audit-logs/data-access'
import {
  CodeDiffEditor,
  CodeEditor,
  type DiffStats,
  Icon,
  Skeleton,
  Tooltip,
  Truncate,
  Link as UiLink,
} from '@qovery/shared/ui'
import { dateFullFormat, dateUTCString } from '@qovery/shared/util-dates'
import { EventOriginIcon } from '@qovery/shared/util-icons'
import { twMerge, upperCaseFirstLetter } from '@qovery/shared/util-js'
import { SERVICE_TARGET_TYPES, getTargetTypeLabel } from '../utils/target-type-selection-utils'

export interface RowEventProps {
  event: OrganizationEventResponse
  expanded: boolean
  columnsWidth: string
  setExpanded: (expanded: boolean) => void
  isPlaceholder?: boolean
  validTargetIds?: ValidTargetIds
  hideTargetColumns?: boolean
}

export const formatEventName = (eventType?: OrganizationEventType) =>
  eventType === OrganizationEventType.SKILL_VIEW
    ? 'Viewed in the Console'
    : match(eventType)
        .with(OrganizationEventType.MAINTENANCE_OPERATOR, () => 'Maintenance · Operator Update')
        .otherwise((type) => (type ?? '').split('_').map(upperCaseFirstLetter).join(' '))

export const formatSubTargetType = (subTargetType: OrganizationEventSubTargetType) =>
  upperCaseFirstLetter(subTargetType)?.replace(/_/g, ' ')

export const isFailedEventType = (eventType?: OrganizationEventType) =>
  eventType === OrganizationEventType.ACCESS_DENIED ||
  // A preset save the security review refused: nothing was saved.
  eventType === OrganizationEventType.SKILL_PRESET_REJECTED ||
  Boolean(eventType?.toLowerCase().includes('fail'))

const serviceOverviewUrl = (organizationId: string, projectId: string, environmentId: string, serviceId: string) =>
  `/organization/${organizationId}/project/${projectId}/environment/${environmentId}/service/${serviceId}/overview`

const projectSettingsUrl = (organizationId: string, projectId: string) =>
  `/organization/${organizationId}/project/${projectId}/settings/general`

const environmentUrl = (organizationId: string, projectId: string, environmentId: string) =>
  `/organization/${organizationId}/project/${projectId}/environment/${environmentId}`

const clusterSettingsUrl = (organizationId: string, clusterId: string) =>
  `/organization/${organizationId}/cluster/${clusterId}/settings`

const organizationSettingsUrl = (organizationId: string) => `/organization/${organizationId}/settings`

const membersSettingsUrl = (organizationId: string) => `${organizationSettingsUrl(organizationId)}/members`

const webhookSettingsUrl = (organizationId: string) => `${organizationSettingsUrl(organizationId)}/notifications`

const containerRegistriesSettingsUrl = (organizationId: string) =>
  `${organizationSettingsUrl(organizationId)}/container-registries`

const helmRepositoriesSettingsUrl = (organizationId: string) =>
  `${organizationSettingsUrl(organizationId)}/helm-repositories`

/**
 * A skill preset save the security review refused (event SKILL_PRESET_REJECTED):
 * "Rejected by the security review · 2 findings (rule check, model review)". Null for other events.
 */
const securityRejectionSummary = (event: OrganizationEventResponse) => {
  if (event.event_type !== OrganizationEventType.SKILL_PRESET_REJECTED) return null
  let findings: { source?: string }[] = []
  try {
    const parsed = JSON.parse(event.change ?? '{}')
    findings = Array.isArray(parsed?.findings) ? parsed.findings : []
  } catch {
    // An unreadable payload still shows as a rejection.
  }
  const sources = [
    findings.some(({ source }) => source !== 'MODEL') && 'rule check',
    findings.some(({ source }) => source === 'MODEL') && 'model review',
  ].filter(Boolean)
  const count = `${findings.length} ${findings.length === 1 ? 'finding' : 'findings'}`
  return `Rejected by the security review · ${count}${sources.length ? ` (${sources.join(', ')})` : ''}`
}

const skillPresetsSettingsUrl = (organizationId: string) => `/organization/${organizationId}/agents/skill-presets`

// A deployment's execution id: `<deployment request uuid>-<version>`, the id the deployment log routes take.
const EXECUTION_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-\d+$/i

const getExecutionId = (change?: string): string | undefined => {
  try {
    const executionId: unknown = JSON.parse(change ?? '{}')?.execution_id
    return typeof executionId === 'string' && EXECUTION_ID_PATTERN.test(executionId) ? executionId : undefined
  } catch {
    return undefined
  }
}

export const getEventIcon = (eventType?: OrganizationEventType) =>
  match(eventType)
    .with(
      OrganizationEventType.CREATE,
      OrganizationEventType.ACCEPT,
      OrganizationEventType.DEPLOYED,
      OrganizationEventType.STOPPED,
      OrganizationEventType.RESTARTED,
      OrganizationEventType.UPDATE,
      OrganizationEventType.DEPLOYED,
      OrganizationEventType.STOPPED,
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
      OrganizationEventType.TRIGGER_CANCEL,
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
    .with(OrganizationEventType.REMOTE_DEBUG, () => <Icon iconName="cloud-arrow-up" className="text-neutral-subtle" />)
    .with(OrganizationEventType.SHELL, () => <Icon iconName="terminal" className="text-neutral-subtle" />)
    .with(OrganizationEventType.SKILL_LOAD, () => <Icon iconName="file-import" className="text-neutral-subtle" />)
    // Someone read a resolved skill in the Console. Audited, not an agent load.
    .with(OrganizationEventType.SKILL_VIEW, () => <Icon iconName="eye" className="text-neutral-subtle" />)
    // A skill preset save the security review refused: nothing was saved.
    .with(OrganizationEventType.SKILL_PRESET_REJECTED, () => (
      <Icon iconName="shield-exclamation" className="text-neutral-subtle" />
    ))
    .otherwise(() =>
      isFailedEventType(eventType) ? <Icon iconName="circle-exclamation" className="text-negative" /> : null
    )

export function RowEvent(props: RowEventProps) {
  const { event, expanded, setExpanded, isPlaceholder, columnsWidth, validTargetIds, hideTargetColumns = false } = props
  const { organizationId = '' } = useParams({ strict: false })
  const [diffStats, setDiffStats] = useState<DiffStats>({ additions: 0, deletions: 0 })

  // Check if target still exists
  const checkTargetExists = (targetType: OrganizationEventTargetType): boolean => {
    const { target_id } = event

    if (!validTargetIds || !target_id) return true // If no validation data, assume exists

    switch (targetType) {
      case OrganizationEventTargetType.APPLICATION:
      case OrganizationEventTargetType.CONTAINER:
      case OrganizationEventTargetType.JOB:
      case OrganizationEventTargetType.HELM:
      case OrganizationEventTargetType.TERRAFORM:
      case OrganizationEventTargetType.DATABASE:
      case OrganizationEventTargetType.AGENTIC_WORKFLOW:
        return validTargetIds.services.has(target_id)
      case OrganizationEventTargetType.PROJECT:
        return validTargetIds.projects.has(target_id)
      case OrganizationEventTargetType.ENVIRONMENT:
        return validTargetIds.environments.has(target_id)
      default:
        return true // For other types, assume they exist
    }
  }

  const renderLink = (targetType: OrganizationEventTargetType) => {
    const { event_type, target_name, project_id, environment_id, target_id } = event

    const targetExists = checkTargetExists(targetType)

    const customLink = (url: string, content = target_name) => (
      <Link
        className="cursor-pointer truncate font-medium transition"
        to={url}
        onMouseEnter={(e) => e.currentTarget.closest('.group\\/target')?.classList.add('hovering-link')}
        onMouseLeave={(e) => e.currentTarget.closest('.group\\/target')?.classList.remove('hovering-link')}
      >
        {content}
      </Link>
    )

    const generateServiceLink = () =>
      customLink(serviceOverviewUrl(organizationId, project_id!, environment_id!, target_id!))

    const linkConfig: Partial<Record<OrganizationEventTargetType, () => JSX.Element>> = {
      [OrganizationEventTargetType.APPLICATION]: generateServiceLink,
      [OrganizationEventTargetType.CONTAINER]: generateServiceLink,
      [OrganizationEventTargetType.JOB]: generateServiceLink,
      [OrganizationEventTargetType.HELM]: generateServiceLink,
      [OrganizationEventTargetType.TERRAFORM]: generateServiceLink,
      [OrganizationEventTargetType.AGENTIC_WORKFLOW]: generateServiceLink,
      [OrganizationEventTargetType.ORGANIZATION]: () =>
        customLink(
          // Not in the generated enum yet: skill preset edits and loads are organization events.
          event.sub_target_type === OrganizationEventSubTargetType.SKILL_PRESET
            ? skillPresetsSettingsUrl(organizationId)
            : organizationSettingsUrl(organizationId)
        ),
      [OrganizationEventTargetType.MEMBERS_AND_ROLES]: () => customLink(membersSettingsUrl(organizationId)),
      [OrganizationEventTargetType.PROJECT]: () => customLink(projectSettingsUrl(organizationId, target_id!)),
      [OrganizationEventTargetType.ENVIRONMENT]: () =>
        customLink(environmentUrl(organizationId, project_id!, target_id!), target_name),
      [OrganizationEventTargetType.DATABASE]: generateServiceLink,
      [OrganizationEventTargetType.CLUSTER]: () => customLink(clusterSettingsUrl(organizationId, target_id!)),
      [OrganizationEventTargetType.WEBHOOK]: () => customLink(webhookSettingsUrl(organizationId)),
      [OrganizationEventTargetType.CONTAINER_REGISTRY]: () =>
        customLink(containerRegistriesSettingsUrl(organizationId)),
      [OrganizationEventTargetType.ENTERPRISE_CONNECTION]: () => customLink(membersSettingsUrl(organizationId)),
      [OrganizationEventTargetType.HELM_REPOSITORY]: () => customLink(helmRepositoriesSettingsUrl(organizationId)),
    }

    const renderTargetLink = linkConfig[targetType]
    if (event_type !== OrganizationEventType.DELETE && targetExists && renderTargetLink) {
      return renderTargetLink()
    }

    return <span className="truncate">{target_name}</span>
  }

  const renderDeploymentLogsLink = () => {
    const { event_type, target_type, project_id, environment_id, target_id } = event
    const executionId = getExecutionId(event.change)
    const targetExists = target_type && event_type !== OrganizationEventType.DELETE && checkTargetExists(target_type)
    if (!executionId || !targetExists || !project_id || !target_id) return null

    const linkProps = {
      color: 'subtle',
      size: 'sm',
      className: 'shrink-0',
      'aria-label': 'Deployment logs',
      onClick: (clickEvent: MouseEvent<HTMLAnchorElement>) => clickEvent.stopPropagation(),
    } as const

    if (SERVICE_TARGET_TYPES.has(target_type) && environment_id) {
      return (
        <Tooltip content="Deployment logs">
          <UiLink
            to="/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/deployments/logs/$executionId"
            params={{
              organizationId,
              projectId: project_id,
              environmentId: environment_id,
              serviceId: target_id,
              executionId,
            }}
            {...linkProps}
          >
            <Icon iconName="scroll" />
          </UiLink>
        </Tooltip>
      )
    }

    if (target_type === OrganizationEventTargetType.ENVIRONMENT) {
      return (
        <Tooltip content="Deployment logs">
          <UiLink
            to="/organization/$organizationId/project/$projectId/environment/$environmentId/deployment/$deploymentId"
            params={{ organizationId, projectId: project_id, environmentId: target_id, deploymentId: executionId }}
            {...linkProps}
          >
            <Icon iconName="scroll" />
          </UiLink>
        </Tooltip>
      )
    }

    return null
  }

  const isEventTypeFailed = isFailedEventType(event.event_type)
  const eventIcon = getEventIcon(event.event_type)

  const isSuccess = match(event.event_type)
    .with(
      OrganizationEventType.CREATE,
      OrganizationEventType.ACCEPT,
      OrganizationEventType.DEPLOYED,
      OrganizationEventType.STOPPED,
      OrganizationEventType.RESTARTED,
      OrganizationEventType.UPDATE,
      () => true
    )
    .otherwise(() => false)

  return (
    <>
      <div
        data-testid="row-event"
        className={twMerge(
          clsx(
            'group grid h-12 cursor-pointer items-center border-b border-neutral py-2.5 text-sm font-normal text-neutral last:border-b-0 hover:bg-surface-neutral-subtle'
          )
        )}
        style={{ gridTemplateColumns: columnsWidth }}
        onClick={() => setExpanded(!expanded)}
      >
        <div className="flex min-w-0 items-center justify-between gap-3 pl-2">
          <Skeleton height={10} width={130} show={isPlaceholder}>
            <div className="flex items-center gap-3">
              <Icon
                iconName="chevron-down"
                className={`block cursor-pointer text-neutral-subtle ${expanded ? 'rotate-180' : ''}`}
              />
              {event.timestamp && (
                <Tooltip content={dateUTCString(event.timestamp)}>
                  <span className="truncate">{dateFullFormat(event.timestamp, undefined, 'dd MMM, y, HH:mm:ss')}</span>
                </Tooltip>
              )}
            </div>
          </Skeleton>
          <Skeleton height={10} width={16} show={isPlaceholder}>
            {eventIcon}
          </Skeleton>
        </div>
        <div className="min-w-0 px-5" data-testid="tag">
          <Skeleton height={10} width={80} show={isPlaceholder}>
            <div className="flex min-w-0 items-center gap-2">
              <span className="block truncate whitespace-nowrap">
                <span className={isEventTypeFailed ? 'text-negative' : 'text-brand'}>
                  {formatEventName(event.event_type)}
                </span>
                {event.sub_target_type && (
                  <span className="text-neutral"> : {formatSubTargetType(event.sub_target_type)}</span>
                )}
                {securityRejectionSummary(event) && (
                  <span className="text-neutral-subtle"> · {securityRejectionSummary(event)}</span>
                )}
              </span>
              {renderDeploymentLogsLink()}
            </div>
          </Skeleton>
        </div>
        {!hideTargetColumns && (
          <>
            <div className="min-w-0 px-4">
              <Skeleton height={10} width={80} show={isPlaceholder}>
                <Tooltip
                  content={
                    <div>
                      {event.project_name && (
                        <span>
                          Project: {event.project_name} <br />
                        </span>
                      )}
                      {event.environment_name && (
                        <span>
                          Environment: {event.environment_name} <br />
                        </span>
                      )}
                      Target: {event.target_name}
                    </div>
                  }
                >
                  {(() => {
                    const targetExists =
                      event.target_type &&
                      event.event_type !== OrganizationEventType.DELETE &&
                      checkTargetExists(event.target_type)

                    return (
                      <div
                        className={`flex items-center gap-1 truncate pr-2 ${
                          targetExists
                            ? '-translate-x-5 transition-transform duration-200 hover:text-brand group-hover:translate-x-0'
                            : ''
                        }`}
                      >
                        {targetExists && (
                          <Icon
                            iconName="arrow-right"
                            className="opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                          />
                        )}
                        {event.target_type && renderLink(event.target_type)}
                      </div>
                    )
                  })()}
                </Tooltip>
              </Skeleton>
            </div>
            <div className="min-w-0 px-4 text-neutral-subtle">
              <Skeleton height={10} width={80} show={isPlaceholder}>
                <>{getTargetTypeLabel(event.target_type ?? '')}</>
              </Skeleton>
            </div>
          </>
        )}
        <div className="min-w-0 px-4">
          <Skeleton height={10} width={80} show={isPlaceholder} className="truncate text-neutral-subtle">
            <Truncate truncateLimit={40} text={event.triggered_by ?? ''} />
          </Skeleton>
        </div>
        <div className="min-w-0 px-4">
          <Skeleton height={16} width={80} show={isPlaceholder} className="justify-end">
            <Tooltip content={event.user_agent} disabled={!event.user_agent} side="right">
              <div className="truncate text-neutral-subtle">
                {upperCaseFirstLetter(event.origin)?.replace('_', ' ')}
                {event.user_agent && <Icon iconName="info-circle" iconStyle="regular" className="ml-1.5" />}
                <span className="ml-1.5 inline-block">
                  <EventOriginIcon origin={event.origin} />
                </span>
              </div>
            </Tooltip>
          </Skeleton>
        </div>
      </div>
      {expanded &&
      event.event_type === OrganizationEventType.UPDATE &&
      event.original_change &&
      event.change &&
      event.original_change !== event.change ? (
        <div className="relative flex flex-col border-b border-neutral bg-background" data-testid="expanded-panel">
          <div className="flex h-7 items-center justify-between border-b border-b-neutral bg-surface-neutral-subtle px-4 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-bold text-positive">+{diffStats.additions}</span>
              <span className="font-bold text-negative">-{diffStats.deletions}</span>
              <span className="text-neutral-subtle">lines changed</span>
            </div>
          </div>
          <CodeDiffEditor
            key={event.timestamp}
            original={JSON.stringify(JSON.parse(event.original_change), null, 2)}
            modified={JSON.stringify(JSON.parse(event.change), null, 2)}
            language="json"
            height={`${Math.min(JSON.stringify(JSON.parse(event.change || ''), null, 2).split('\n').length * 18, 350)}px`}
            onDiffStatsChange={setDiffStats}
          />
        </div>
      ) : (
        expanded && (
          <div className="relative flex flex-col border-b border-b-neutral" data-testid="expanded-panel">
            <CodeEditor
              key={event.timestamp}
              value={JSON.stringify(JSON.parse(event.change || ''), null, 2)}
              language="json"
              height={`${Math.min(JSON.stringify(JSON.parse(event.change || ''), null, 2).split('\n').length * 18, 350)}px`}
              readOnly
              options={{
                overviewRulerLanes: 0,
                renderLineHighlight: 'none',
                scrollBeyondLastLine: false,
                automaticLayout: true,
                lineNumbers: 'on',
                selectOnLineNumbers: false,
                stickyScroll: {
                  enabled: false,
                },
                guides: {
                  indentation: false,
                },
              }}
              className={isEventTypeFailed ? 'audit-logs-failed-code-editor' : 'audit-logs-simple-code-editor'}
            />
          </div>
        )
      )}
    </>
  )
}

export default RowEvent
