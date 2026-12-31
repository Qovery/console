import { useNavigate, useParams } from '@tanstack/react-router'
import clsx from 'clsx'
import posthog from 'posthog-js'
import { useEffect, useState } from 'react'
import {
  clusterRequestWithMetricsEnabled,
  useCluster,
  useDeployCluster,
  useEditCluster,
} from '@qovery/domains/clusters/feature'
import { useBillingPaywall } from '@qovery/shared/billing/feature'
import { Button, toast, useModalConfirmation } from '@qovery/shared/ui'
import { useSupportChat } from '@qovery/shared/util-hooks'
import { twMerge } from '@qovery/shared/util-js'

export function EnableObservabilityContent({ className }: { className?: string }) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="h4 max-w-sm truncate text-neutral">Observability is here!</h2>
      <div className={twMerge('flex flex-col leading-relaxed', className)}>
        <p className="leading-normal text-neutral">
          We've just released our brand-new Observability feature, now available for everyone. <br />
          Why is this exciting?
        </p>
        <ul className="list-disc pl-5 text-neutral">
          <li>
            <strong>1-click setup</strong>: Dev + Ops friendly
          </li>
          <li>
            <strong>Zero maintenance</strong>: Qovery manages it for you within your infrastructure
          </li>
          <li>
            <strong>Your data stays in your infrastructure</strong>
          </li>
          <li>
            <strong>Correlated infrastructure and application events</strong>: troubleshoot with ease
          </li>
          <li>
            <strong>Faster recovery</strong>: strong MTTR (Mean Time to Repair) reduction
          </li>
          <li>
            <strong>Built to be used by Software Engineers</strong>: troubleshoot and recover directly from your
            application
          </li>
        </ul>
      </div>
    </div>
  )
}

export function EnableObservabilityVideo() {
  const [showIframe, setShowIframe] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => {
      setShowIframe(true)
    }, 200)

    return () => clearTimeout(timer)
  }, [])

  return (
    <div className="relative box-content aspect-video max-h-[80svh] w-full">
      <iframe
        src="https://app.supademo.com/embed/cmfcqnhn97zlz39ozsterxe7n?embed_v=2&utm_source=embed"
        loading="lazy"
        title="Monitor application performance in real time"
        allow="clipboard-write"
        allowFullScreen
        className={clsx(
          'absolute left-0 top-0 h-full w-full',
          showIframe ? 'animate-[fadein_0.12s_ease-in-out_forwards' : 'rounded bg-surface-neutral',
          !showIframe && 'invisible'
        )}
      />
    </div>
  )
}

export type EnableObservabilitySource = 'monitoring-teaser' | 'logs-placeholder' | 'logs-timeframe-lock'

export function EnableObservabilityButton({
  source,
  clusterId,
  callback,
  text = 'Turn on Observe',
}: {
  source: EnableObservabilitySource
  clusterId: string
  callback?: () => void
  text?: string
}) {
  const { organizationId = '' } = useParams({ strict: false })
  const navigate = useNavigate()
  const { showChat } = useSupportChat()
  const { data: cluster, isInitialLoading: isClusterLoading } = useCluster({ organizationId, clusterId })
  const { mutateAsync: editCluster } = useEditCluster({ silently: true })
  const { mutateAsync: deployCluster } = useDeployCluster({ silently: true })
  const { openModalConfirmation } = useModalConfirmation()
  const paywall = useBillingPaywall(
    organizationId,
    { actions: ['observe.enable'] },
    { onContactSales: showChat, variant: 'page' }
  )
  const locked = paywall.locked('observe.enable')
  const loading = paywall.pending || (!locked && isClusterLoading)

  if (cluster?.metrics_parameters?.enabled) {
    return (
      <p className="text-sm text-neutral-subtle">
        Observe is on for this cluster. This service doesn't report Observe metrics yet.
      </p>
    )
  }

  const confirm = () => {
    if (!cluster) return
    openModalConfirmation({
      title: 'Turn on Observe',
      description:
        'Every service on this cluster gets Observe metrics. The cluster redeploys to install Observe: about 15 to 20 minutes, no downtime. To confirm, enter the name of the cluster:',
      name: cluster.name,
      action: async () => {
        try {
          await editCluster({ organizationId, clusterId, clusterRequest: clusterRequestWithMetricsEnabled(cluster) })
        } catch (error) {
          // A 402 opens the paywall: close the confirmation. Other errors are already notified and keep it open for a retry.
          if ((error as { response?: { status?: number } })?.response?.status === 402) return
          throw error
        }
        try {
          await deployCluster({ organizationId, clusterId })
        } catch {
          toast(
            'warning',
            `Observe is saved for ${cluster.name}, not installed yet`,
            'Update the cluster to install it.',
            () =>
              navigate({
                to: '/organization/$organizationId/cluster/$clusterId/overview',
                params: { organizationId, clusterId },
              }),
            'Go to the cluster'
          )
          return
        }
        toast(
          'success',
          'Observe is being installed',
          `${cluster.name} redeploys: about 15 to 20 minutes, no downtime.`,
          () =>
            navigate({
              to: '/organization/$organizationId/cluster/$clusterId/cluster-logs',
              params: { organizationId, clusterId },
            }),
          'See cluster logs'
        )
      },
    })
  }

  return (
    <>
      <Button
        color="brand"
        variant="solid"
        type="button"
        size="md"
        loading={loading}
        onClick={() => {
          if (loading) return
          if (!locked && !cluster) {
            toast('error', 'Cluster unavailable', "Observe can't be turned on: the cluster could not be loaded.")
            return
          }
          callback?.()
          posthog.capture('observe-contact-us-clicked', { source, path: locked ? 'paywall' : 'enable' })
          if (locked) paywall.open('observe.enable')
          else paywall.proceed('observe.enable', confirm)
        }}
      >
        {text}
      </Button>
      {paywall.element}
    </>
  )
}
