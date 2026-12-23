import {
  type BlueprintStackListDeployment,
  type BlueprintStackListItem,
  type BlueprintStackListMember,
  type StateEnum,
} from 'qovery-typescript-axios'
import { match } from 'ts-pattern'
import { upperCaseFirstLetter } from '@qovery/shared/util-js'
import { getBlueprintUpdateVersion, isBlueprintTag } from '../../service-blueprint-update-flow/blueprint-update-utils'

export type StackListStatus = 'DEPLOYING' | 'DELETING' | 'RUNNING' | 'ERROR' | 'UNKNOWN'
export type StackOperationStatus = 'DEPLOYING' | 'DELETING' | 'DEPLOYED' | 'DEPLOYMENT_ERROR' | 'DELETE_ERROR'

export type StackMemberStatus = StateEnum | 'ERROR'

export type StackMemberEntry<TService> =
  | { kind: 'service'; member: BlueprintStackListMember; status: StackMemberStatus; service: TService }
  | { kind: 'not-created' | 'not-listed'; member: BlueprintStackListMember; status?: StackMemberStatus }

export interface StackGroup<TService> {
  stack: BlueprintStackListItem
  status: StackListStatus
  operationStatus?: StackOperationStatus
  lastOperationAt?: string
  // Every member but the publisher: the publisher's state is the stack's own
  members: StackMemberEntry<TService>[]
  failedMemberLabel?: string
  isPublicationFailed: boolean
}

export function getStackStatus(deployment?: BlueprintStackListDeployment | null): {
  status: StackListStatus
  operationStatus?: StackOperationStatus
} {
  if (!deployment) return { status: 'UNKNOWN' }
  const isDelete = deployment.phase === 'DELETING'

  return match(deployment.status)
    .with('DEPLOYING', () =>
      isDelete
        ? { status: 'DELETING' as const, operationStatus: 'DELETING' as const }
        : { status: 'DEPLOYING' as const, operationStatus: 'DEPLOYING' as const }
    )
    .with('RUNNING', () => ({ status: 'RUNNING' as const, operationStatus: 'DEPLOYED' as const }))
    .with('FAILED', () => ({
      status: 'ERROR' as const,
      operationStatus: isDelete ? ('DELETE_ERROR' as const) : ('DEPLOYMENT_ERROR' as const),
    }))
    .exhaustive()
}

// The stack's failed_member wins: that member may have no service yet, or a stale status
export function getStackMemberStatus(
  member: BlueprintStackListMember,
  deployment?: BlueprintStackListDeployment | null
): StackMemberStatus | undefined {
  if (deployment?.status === 'FAILED' && deployment.failed_member === member.stage) return 'ERROR'
  return member.status ?? undefined
}

export function getStackMemberLabel(member: BlueprintStackListMember, service?: { name: string }) {
  if (service) return service.name
  return member.service_type === 'PUBLISHER' ? `${upperCaseFirstLetter(member.stage)} publication` : member.stage
}

export function getStackVersion(tag?: string | null) {
  return tag && isBlueprintTag(tag) ? getBlueprintUpdateVersion(tag) : undefined
}

export function groupServicesByStack<TService extends { id: string; name: string }>(
  services: TService[],
  stacks: BlueprintStackListItem[]
): { services: TService[]; stacks: StackGroup<TService>[] } {
  const servicesById = new Map(services.map((service) => [service.id, service]))
  const memberServiceIds = new Set(
    stacks.flatMap(({ members }) => members.flatMap(({ service_id }) => (service_id ? [service_id] : [])))
  )

  return {
    services: services.filter(({ id }) => !memberServiceIds.has(id)),
    stacks: stacks.map((stack) => {
      const deployment = stack.latest_deployment
      const failedMember = deployment?.failed_member
        ? stack.members.find(({ stage }) => stage === deployment.failed_member)
        : undefined
      const serviceOf = (member: BlueprintStackListMember) =>
        member.service_id ? servicesById.get(member.service_id) : undefined

      return {
        stack,
        ...getStackStatus(deployment),
        lastOperationAt: deployment ? deployment.terminated_at ?? deployment.started_at : undefined,
        members: stack.members
          .filter(({ service_type }) => service_type !== 'PUBLISHER')
          .map((member): StackMemberEntry<TService> => {
            const service = serviceOf(member)
            const status = getStackMemberStatus(member, deployment)
            // A listed service with no status was never deployed
            if (service) return { kind: 'service', member, status: status ?? 'READY', service }
            return { kind: member.service_id ? 'not-listed' : 'not-created', member, status }
          }),
        failedMemberLabel: failedMember
          ? getStackMemberLabel(failedMember, serviceOf(failedMember))
          : deployment?.failed_member ?? undefined,
        isPublicationFailed: deployment?.status === 'FAILED' && failedMember?.service_type === 'PUBLISHER',
      }
    }),
  }
}
