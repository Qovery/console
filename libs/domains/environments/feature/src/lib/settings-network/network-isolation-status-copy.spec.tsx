import {
  EnvironmentNetworkIsolationReasonEnum,
  EnvironmentNetworkIsolationStateEnum,
  type EnvironmentNetworkIsolationStatusResponse,
} from 'qovery-typescript-axios'
import { type ReactNode } from 'react'
import { renderWithProviders } from '@qovery/shared/util-tests'
import { type NetworkIsolationStatusCopy, getNetworkIsolationStatusCopy } from './network-isolation-status-copy'

const textOf = (node: ReactNode) => renderWithProviders(<div>{node}</div>).container.textContent ?? ''

const copyOf = (status: EnvironmentNetworkIsolationStatusResponse) => {
  const copy = getNetworkIsolationStatusCopy(status)
  return {
    badgeLabel: copy.badgeLabel,
    badgeColor: copy.badgeColor,
    sentence: copy.sentence === undefined ? undefined : textOf(copy.sentence),
    callout: copy.callout && { color: copy.callout.color, text: textOf(copy.callout.text) },
    actions: copy.actions,
  }
}

const APPLIED_SENTENCE =
  'Qovery applied these rules at the last deploy or restart. This is what Qovery asked the cluster to apply, not a check of its traffic.'
const KILL_SWITCH_KEY = 'network.isolation.disable_all_policies'

type ExpectedCopy = Omit<NetworkIsolationStatusCopy, 'sentence' | 'callout'> & {
  sentence?: string
  callout?: { color: 'neutral' | 'yellow'; text: string }
}

const STATE_FALLBACK: Record<EnvironmentNetworkIsolationStateEnum, ExpectedCopy> = {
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

type Reason = EnvironmentNetworkIsolationReasonEnum | null
type State = EnvironmentNetworkIsolationStateEnum

// The documented pairs. Every other pair falls back to the state's copy.
const documented = (state: State, reason: Reason, isolated: boolean): ExpectedCopy | undefined => {
  const key = `${state}/${reason}`
  switch (key) {
    case 'APPLIED/null':
      return STATE_FALLBACK.APPLIED
    case 'APPLIED/BASE_POLICY_ONLY':
      return {
        ...STATE_FALLBACK.APPLIED,
        callout: {
          color: 'neutral',
          text: "The cluster's allowed namespaces and IP ranges don't apply on this cluster.",
        },
      }
    case 'NOT_APPLIED/ISOLATION_OFF':
      return {
        badgeLabel: 'Off',
        badgeColor: 'neutral',
        sentence: 'Qovery applies no isolation rules to this environment.',
        actions: [],
      }
    case 'PENDING_REDEPLOY/SETTINGS_CHANGED':
      return {
        badgeLabel: 'Redeploy needed',
        badgeColor: 'yellow',
        callout: {
          color: 'yellow',
          text: isolated
            ? "The environment's isolation settings, its services' public ports or the cluster's isolation settings changed since the last deploy or restart. Redeploy to apply them."
            : 'Isolation is turned off, but the rules of the last deployment are still in place. Redeploy the environment to remove them.',
        },
        actions: ['REDEPLOY'],
      }
    case 'PENDING_REDEPLOY/NEVER_DEPLOYED':
      return {
        badgeLabel: 'Deploy needed',
        badgeColor: 'yellow',
        callout: { color: 'yellow', text: "Isolation takes effect at the environment's first deployment." },
        actions: ['DEPLOY'],
      }
    case 'PENDING_REDEPLOY/LAST_DEPLOYMENT_FAILED':
      return {
        badgeLabel: 'Redeploy needed',
        badgeColor: 'yellow',
        callout: {
          color: 'yellow',
          text: "The last deploy or restart failed, so Qovery can't confirm these rules are in place. Check the deployment logs, fix the cause, then redeploy.",
        },
        actions: ['DEPLOYMENT_LOGS', 'REDEPLOY'],
      }
    case 'PENDING_REDEPLOY/ENGINE_OUTDATED':
      return {
        badgeLabel: 'Redeploy needed',
        badgeColor: 'yellow',
        callout: {
          color: 'yellow',
          text: "The last deployment ran on an engine version that doesn't apply network isolation. That deployment's log says how the engine gets updated for this cluster; then redeploy.",
        },
        actions: ['DEPLOYMENT_LOGS'],
      }
    case 'PENDING_REDEPLOY/KILL_SWITCH_ON':
      return {
        badgeLabel: 'Removal pending',
        badgeColor: 'yellow',
        callout: {
          color: 'yellow',
          text: `Network isolation is turned off for every environment on this cluster (cluster setting ${KILL_SWITCH_KEY}). The rules are removed at the next deploy or restart. To use isolation again, ask a cluster admin to turn that setting off.`,
        },
        actions: ['CLUSTER_ADVANCED_SETTINGS'],
      }
    case 'NOT_APPLIED/KILL_SWITCH_ON':
      return {
        badgeLabel: 'Not applied',
        badgeColor: 'neutral',
        sentence: `Network isolation is turned off for every environment on this cluster (cluster setting ${KILL_SWITCH_KEY}). To use it, ask a cluster admin to turn that setting off.`,
        actions: ['CLUSTER_ADVANCED_SETTINGS'],
      }
    case 'NOT_APPLIED/CLUSTER_NOT_SUPPORTED':
      return {
        badgeLabel: 'Not available',
        badgeColor: 'neutral',
        sentence:
          "Qovery applies nothing here, even though isolation is requested: network isolation isn't available on this cluster kind. It works on managed AWS (EKS), Azure (AKS), Google Cloud (GKE) and Scaleway (Kapsule) clusters. Clone this environment onto one of them to use it.",
        actions: [],
      }
    case 'NOT_APPLIED/ARGOCD_DISCOVERED':
      return {
        badgeLabel: 'Not applied',
        badgeColor: 'yellow',
        callout: {
          color: 'yellow',
          text: "This environment has apps imported from ArgoCD. Their workloads can run outside the environment's namespace, where isolation doesn't reach, so the environment isn't covered and Qovery doesn't report it as applied.",
        },
        actions: [],
      }
    case 'UNKNOWN/ENGINE_VERSION_UNKNOWN':
      return {
        badgeLabel: 'Unknown',
        badgeColor: 'neutral',
        sentence:
          "Qovery can't tell which engine version ran the last deployment, so it can't confirm isolation is applied. Redeploy the environment to check again.",
        actions: ['REDEPLOY'],
      }
    default:
      return undefined
  }
}

const STATES = Object.values(EnvironmentNetworkIsolationStateEnum)
const REASONS: Reason[] = [null, ...Object.values(EnvironmentNetworkIsolationReasonEnum)]
const CASES = STATES.flatMap((state) =>
  REASONS.flatMap((reason) => [true, false].map((isolated) => [state, reason, isolated] as const))
)

describe('getNetworkIsolationStatusCopy', () => {
  it.each(CASES)('maps %s / %s with isolated %s', (state, reason, isolated) => {
    const expected = documented(state, reason, isolated) ?? STATE_FALLBACK[state]

    expect(copyOf({ state, reason, isolated })).toEqual({
      sentence: undefined,
      callout: undefined,
      ...expected,
    })
  })

  it.each(CASES)('never claims more than Qovery applied for %s / %s with isolated %s', (state, reason, isolated) => {
    const { badgeLabel, sentence, callout } = copyOf({ state, reason, isolated })
    const text = [badgeLabel, sentence, callout?.text].join(' ')

    expect(text).not.toMatch(/enforced|secure|protected|firewall|blocks all traffic/i)
    expect(text).not.toMatch(/turn on .*below|other environments can connect|update the engine/i)
  })

  it.each(CASES.filter(([state]) => state !== 'APPLIED'))(
    'never shows a success colour for %s / %s with isolated %s',
    (state, reason, isolated) => {
      expect(copyOf({ state, reason, isolated }).badgeColor).not.toBe('green')
    }
  )

  it.each(STATES)('falls back to the copy of %s for a reason it does not know', (state) => {
    const status = {
      state,
      reason: 'A_FUTURE_REASON',
      isolated: true,
    } as unknown as EnvironmentNetworkIsolationStatusResponse

    expect(copyOf(status)).toEqual({ sentence: undefined, callout: undefined, ...STATE_FALLBACK[state] })
  })

  it('falls back to the unknown copy for a state it does not know', () => {
    const status = {
      state: 'A_FUTURE_STATE',
      reason: null,
      isolated: true,
    } as unknown as EnvironmentNetworkIsolationStatusResponse

    expect(copyOf(status)).toEqual({ sentence: undefined, callout: undefined, ...STATE_FALLBACK.UNKNOWN })
  })
})
