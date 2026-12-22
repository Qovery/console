import {
  EnvironmentNetworkIsolationReasonEnum,
  EnvironmentNetworkIsolationStateEnum,
  type EnvironmentNetworkIsolationStatusResponse,
} from 'qovery-typescript-axios'
import { type ReactNode } from 'react'
import { match } from 'ts-pattern'

export type NetworkIsolationStatusAction = 'REDEPLOY' | 'DEPLOY' | 'DEPLOYMENT_LOGS' | 'CLUSTER_ADVANCED_SETTINGS'

export interface NetworkIsolationStatusCopy {
  badgeLabel: string
  badgeColor: 'neutral' | 'green' | 'yellow'
  sentence?: ReactNode
  callout?: { color: 'neutral' | 'yellow'; text: ReactNode }
  actions: NetworkIsolationStatusAction[]
}

const APPLIED_SENTENCE =
  'Qovery applied these rules at the last deploy or restart. This is what Qovery asked the cluster to apply, not a check of its traffic.'

const KILL_SWITCH_KEY = <code className="font-code">network.isolation.disable_all_policies</code>

const STATE_COPY: Record<EnvironmentNetworkIsolationStateEnum, NetworkIsolationStatusCopy> = {
  APPLIED: { badgeLabel: 'Applied', badgeColor: 'green', sentence: APPLIED_SENTENCE, actions: [] },
  PENDING_REDEPLOY: {
    badgeLabel: 'Redeploy needed',
    badgeColor: 'yellow',
    callout: {
      color: 'yellow',
      text: 'What Qovery last applied differs from what this environment asks for now. Redeploy the environment to apply it.',
    },
    actions: ['REDEPLOY'],
  },
  NOT_APPLIED: {
    badgeLabel: 'Not applied',
    badgeColor: 'neutral',
    sentence: 'Qovery applies no isolation rules to this environment.',
    actions: [],
  },
  UNKNOWN: {
    badgeLabel: 'Unknown',
    badgeColor: 'neutral',
    sentence: "Qovery can't tell whether isolation is applied. Redeploy the environment to check again.",
    actions: ['REDEPLOY'],
  },
}

const isKnownState = (state: string): state is EnvironmentNetworkIsolationStateEnum =>
  Object.values<string>(EnvironmentNetworkIsolationStateEnum).includes(state)

const isKnownReason = (reason: string | null): reason is EnvironmentNetworkIsolationReasonEnum | null =>
  reason === null || Object.values<string>(EnvironmentNetworkIsolationReasonEnum).includes(reason)

export function getNetworkIsolationStatusCopy({
  state,
  reason,
  isolated,
}: EnvironmentNetworkIsolationStatusResponse): NetworkIsolationStatusCopy {
  if (!isKnownState(state)) {
    return STATE_COPY.UNKNOWN
  }

  const stateCopy = STATE_COPY[state]

  if (!isKnownReason(reason)) {
    return stateCopy
  }

  // A reason that comes with another state than the API documents falls back to the state's copy.
  const forState = (expected: EnvironmentNetworkIsolationStateEnum, copy: () => NetworkIsolationStatusCopy) =>
    state === expected ? copy() : stateCopy

  return match(reason)
    .with(null, () => stateCopy)
    .with('BASE_POLICY_ONLY', () =>
      forState('APPLIED', () => ({
        ...STATE_COPY.APPLIED,
        callout: {
          color: 'neutral',
          text: "The cluster's allowed namespaces and IP ranges don't apply on this cluster.",
        },
      }))
    )
    .with('ISOLATION_OFF', () =>
      forState('NOT_APPLIED', () => ({
        badgeLabel: 'Off',
        badgeColor: 'neutral',
        sentence: 'Qovery applies no isolation rules to this environment.',
        actions: [],
      }))
    )
    .with('SETTINGS_CHANGED', () =>
      forState('PENDING_REDEPLOY', () => ({
        badgeLabel: 'Redeploy needed',
        badgeColor: 'yellow',
        callout: {
          color: 'yellow',
          text: isolated
            ? "The environment's isolation settings, its services' public ports or the cluster's isolation settings changed since the last deploy or restart. Redeploy to apply them."
            : 'Isolation is turned off, but the rules of the last deployment are still in place. Redeploy the environment to remove them.',
        },
        actions: ['REDEPLOY'],
      }))
    )
    .with('NEVER_DEPLOYED', () =>
      forState('PENDING_REDEPLOY', () => ({
        badgeLabel: 'Deploy needed',
        badgeColor: 'yellow',
        callout: { color: 'yellow', text: "Isolation takes effect at the environment's first deployment." },
        actions: ['DEPLOY'],
      }))
    )
    .with('LAST_DEPLOYMENT_FAILED', () =>
      forState('PENDING_REDEPLOY', () => ({
        badgeLabel: 'Redeploy needed',
        badgeColor: 'yellow',
        callout: {
          color: 'yellow',
          text: "The last deploy or restart failed, so Qovery can't confirm these rules are in place. Check the deployment logs, fix the cause, then redeploy.",
        },
        actions: ['DEPLOYMENT_LOGS', 'REDEPLOY'],
      }))
    )
    .with('ENGINE_OUTDATED', () =>
      forState('PENDING_REDEPLOY', () => ({
        badgeLabel: 'Redeploy needed',
        badgeColor: 'yellow',
        callout: {
          color: 'yellow',
          text: "The last deployment ran on an engine version that doesn't apply network isolation. That deployment's log says how the engine gets updated for this cluster; then redeploy.",
        },
        actions: ['DEPLOYMENT_LOGS'],
      }))
    )
    .with('KILL_SWITCH_ON', () =>
      match(state)
        .with('PENDING_REDEPLOY', () => ({
          badgeLabel: 'Removal pending',
          badgeColor: 'yellow' as const,
          callout: {
            color: 'yellow' as const,
            text: (
              <>
                Network isolation is turned off for every environment on this cluster (cluster setting {KILL_SWITCH_KEY}
                ). The rules are removed at the next deploy or restart. To use isolation again, ask a cluster admin to
                turn that setting off.
              </>
            ),
          },
          actions: ['CLUSTER_ADVANCED_SETTINGS' as const],
        }))
        .with('NOT_APPLIED', () => ({
          badgeLabel: 'Not applied',
          badgeColor: 'neutral' as const,
          sentence: (
            <>
              Network isolation is turned off for every environment on this cluster (cluster setting {KILL_SWITCH_KEY}).
              To use it, ask a cluster admin to turn that setting off.
            </>
          ),
          actions: ['CLUSTER_ADVANCED_SETTINGS' as const],
        }))
        .otherwise(() => stateCopy)
    )
    .with('CLUSTER_NOT_SUPPORTED', () =>
      forState('NOT_APPLIED', () => ({
        badgeLabel: 'Not available',
        badgeColor: 'neutral',
        sentence:
          "Qovery applies nothing here, even though isolation is requested: network isolation isn't available on this cluster kind. It works on managed AWS (EKS), Azure (AKS), Google Cloud (GKE) and Scaleway (Kapsule) clusters. Clone this environment onto one of them to use it.",
        actions: [],
      }))
    )
    .with('ARGOCD_DISCOVERED', () =>
      forState('NOT_APPLIED', () => ({
        badgeLabel: 'Not applied',
        badgeColor: 'yellow',
        callout: {
          color: 'yellow',
          text: "This environment has apps imported from ArgoCD. Their workloads can run outside the environment's namespace, where isolation doesn't reach, so the environment isn't covered and Qovery doesn't report it as applied.",
        },
        actions: [],
      }))
    )
    .with('ENGINE_VERSION_UNKNOWN', () =>
      forState('UNKNOWN', () => ({
        badgeLabel: 'Unknown',
        badgeColor: 'neutral',
        sentence:
          "Qovery can't tell which engine version ran the last deployment, so it can't confirm isolation is applied. Redeploy the environment to check again.",
        actions: ['REDEPLOY'],
      }))
    )
    .exhaustive()
}
