import { useQueryClient } from '@tanstack/react-query'
import { useParams } from '@tanstack/react-router'
import { type Cluster, type ClusterStatus } from 'qovery-typescript-axios'
import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { mutations } from '@qovery/domains/clusters/data-access'
import { ModalContext, useModal } from '@qovery/shared/ui'
import { queries } from '@qovery/state/util-queries'
import { ClusterUpdateModal } from '../../cluster-update-modal/cluster-update-modal'
import { useClusterStatus } from '../../hooks/use-cluster-status/use-cluster-status'
import { useCluster } from '../../hooks/use-cluster/use-cluster'
import { useWideCredentialsInstructions } from '../../hooks/use-wide-credentials-instructions/use-wide-credentials-instructions'
import {
  type ClusterUpdateLine,
  type SavedToast,
  clusterUpdateLine,
  deployProblemText,
  isFinalClusterStatus,
  offersClusterUpdate,
  savedToast,
} from './cluster-update-line'

const STATUS_POLL_INTERVAL_MS = 4_000

export interface SavedCluster {
  organizationId: string
  clusterId: string
}

// The outcome of a deploy started from the page that closed its confirmation: `id` asks the page to move focus.
export interface DeployAnswer {
  id: number
  problem?: string
}

type ClusterDeployAnswer = DeployAnswer & SavedCluster

// The confirmation the page opened, and the deploy it started: a deploy from anywhere else is not the page's.
interface DeployWatcher extends SavedCluster {
  open: boolean
  mutationId?: number
}

function WatchedClusterUpdateModal({ cluster, watch }: { cluster: Cluster; watch: () => () => void }) {
  const modalContext = useContext(ModalContext)
  const isMountedRef = useRef(false)
  useEffect(() => {
    isMountedRef.current = true
    const stopWatching = watch()
    return () => {
      isMountedRef.current = false
      stopWatching()
    }
  }, [watch])
  // The confirmation closes the shared modal once its deploy succeeds, even after it was dismissed: the modal shown
  // then is another one.
  const guardedContext = useMemo(
    () => ({
      ...modalContext,
      setOpenModal: (open: boolean) => {
        if (open || isMountedRef.current) modalContext.setOpenModal(open)
      },
    }),
    [modalContext]
  )
  return (
    <ModalContext.Provider value={guardedContext}>
      <ClusterUpdateModal cluster={cluster} />
    </ModalContext.Provider>
  )
}

function isSameCluster(a: SavedCluster | undefined, b: SavedCluster | undefined): boolean {
  return a !== undefined && b !== undefined && a.organizationId === b.organizationId && a.clusterId === b.clusterId
}

function pollWhileNotFinal(status: ClusterStatus | undefined): number | false {
  return status?.status !== undefined && !isFinalClusterStatus(status.status) ? STATUS_POLL_INTERVAL_MS : false
}

export interface ClusterUpdate {
  line?: ClusterUpdateLine
  canUpdate: boolean
  deployAnswer?: DeployAnswer
  // Opens the header's Update for the cluster that was saved; does nothing once the page shows another one.
  openUpdate: (saved: SavedCluster) => Promise<void>
  // Read when the save answers, not when it was sent.
  toastAfterSave: (saved: SavedCluster) => { variant: SavedToast; canUpdate: boolean }
}

export function useClusterUpdate(): ClusterUpdate {
  const { organizationId = '', clusterId = '' } = useParams({ strict: false })
  const queryClient = useQueryClient()
  const { openModal, closeModal } = useModal()
  const { openInstructions } = useWideCredentialsInstructions()
  const { data: cluster, refetch: refetchCluster } = useCluster({ organizationId, clusterId })
  // Same query key as the wide-credentials poll: both observers read the same cache entry.
  const { data: status } = useClusterStatus({ organizationId, clusterId, refetchInterval: pollWhileNotFinal })
  const [deployAnswer, setDeployAnswer] = useState<ClusterDeployAnswer>()
  const deployAnswerIdRef = useRef(0)
  // Dropped during render, like the save answer: it belongs to its own cluster only.
  const isDeployAnswerHere = isSameCluster(deployAnswer, { organizationId, clusterId })
  if (deployAnswer && !isDeployAnswerHere) setDeployAnswer(undefined)

  const state = {
    deploymentStatus: cluster?.deployment_status,
    status: status?.status,
    isDeployed: status?.is_deployed,
  }
  const line = cluster && status ? clusterUpdateLine(state) : undefined
  const canUpdate = cluster !== undefined && offersClusterUpdate(cluster, state)

  const pageRef = useRef<SavedCluster>(undefined)
  const latestRef = useRef({ cluster, status })
  const watchedDeployRef = useRef<DeployWatcher>(undefined)
  const settledRef = useRef<{ clusterId: string; final?: boolean }>(undefined)

  useEffect(() => {
    pageRef.current = { organizationId, clusterId }
    latestRef.current = { cluster, status }
    return () => {
      pageRef.current = undefined
    }
  })

  // `clusters.list` has no poll: its `deployment_status` is fetched again once an update ends.
  const final = status?.status === undefined ? undefined : isFinalClusterStatus(status.status)
  useEffect(() => {
    const previous = settledRef.current
    settledRef.current = { clusterId, final }
    if (previous?.clusterId === clusterId && previous.final === false && final === true) {
      queryClient.invalidateQueries({ queryKey: queries.clusters.list({ organizationId }).queryKey })
    }
  }, [final, clusterId, organizationId, queryClient])

  // The deploy runs in the header's modal, unchanged: its outcome is read from the mutation cache.
  useEffect(
    () =>
      queryClient.getMutationCache().subscribe((event) => {
        const watched = watchedDeployRef.current
        if (event.type !== 'updated' || !watched) return
        const { mutation, action } = event
        if (mutation.options.mutationFn !== mutations.deployCluster) return
        if (!isSameCluster(mutation.state.variables as SavedCluster | undefined, watched)) return
        if (action.type === 'loading') {
          if (!watched.open) return
          watched.mutationId = mutation.mutationId
          setDeployAnswer(undefined)
          return
        }
        if (mutation.mutationId !== watched.mutationId) return
        if (action.type !== 'success' && action.type !== 'error') return
        // Only the status and `detail` are read: the error carries the request.
        const problem = action.type === 'error' ? deployProblemText(action.error) : undefined
        if (action.type === 'error' && problem === undefined) {
          // The confirmation stays open, as the header's does: only another Confirm from it is watched.
          watched.mutationId = undefined
          if (!watched.open) watchedDeployRef.current = undefined
          return
        }
        if (action.type === 'success') {
          queryClient.invalidateQueries({
            queryKey: queries.clusters.list({ organizationId: watched.organizationId }).queryKey,
          })
        }
        // Closed here, in the commit that moves focus: after a failure it would stay open over the answer. Once
        // dismissed, the modal shown is another one.
        watchedDeployRef.current = undefined
        if (watched.open) closeModal()
        deployAnswerIdRef.current += 1
        setDeployAnswer({
          organizationId: watched.organizationId,
          clusterId: watched.clusterId,
          id: deployAnswerIdRef.current,
          problem,
        })
      }),
    [queryClient, closeModal]
  )

  const openUpdate = async (saved: SavedCluster) => {
    if (!isSameCluster(pageRef.current, saved)) return
    // Wide credentials can be required after the page loaded.
    const result = await refetchCluster()
    if (!isSameCluster(pageRef.current, saved)) return
    // A read that succeeds without the cluster means it is gone or out of reach.
    const fresh = result.isError ? latestRef.current.cluster : result.data
    const latestStatus = latestRef.current.status
    if (!fresh) return
    if (fresh.wide_permissions?.require_wide_access_to_deploy === true) {
      openInstructions()
      return
    }
    if (!offersClusterUpdate(fresh, { status: latestStatus?.status, isDeployed: latestStatus?.is_deployed })) return
    // Set on the confirmation's mount, so a closed confirmation leaves no watcher behind.
    const watch = () => {
      const watcher: DeployWatcher = { ...saved, open: true }
      watchedDeployRef.current = watcher
      return () => {
        watcher.open = false
        if (watchedDeployRef.current === watcher && watcher.mutationId === undefined) {
          watchedDeployRef.current = undefined
        }
      }
    }
    openModal({ content: <WatchedClusterUpdateModal cluster={fresh} watch={watch} /> })
  }

  const toastAfterSave = (saved: SavedCluster) => {
    if (!isSameCluster(pageRef.current, saved)) return { variant: 'applied' as const, canUpdate: false }
    const { cluster: latestCluster, status: latestStatus } = latestRef.current
    return {
      variant: savedToast(latestStatus?.status),
      canUpdate:
        latestCluster !== undefined &&
        offersClusterUpdate(latestCluster, { status: latestStatus?.status, isDeployed: latestStatus?.is_deployed }),
    }
  }

  return {
    line,
    canUpdate,
    deployAnswer:
      isDeployAnswerHere && deployAnswer ? { id: deployAnswer.id, problem: deployAnswer.problem } : undefined,
    openUpdate,
    toastAfterSave,
  }
}
