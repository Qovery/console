import { type ClusterNodeDto, type NodePodInfoDto, type NodePoolInfoDto } from 'qovery-ws-typescript-axios'
import { getNodepoolName } from '@qovery/domains/clusters/feature'

export interface WorkloadResources {
  cpuMilli: number
  memoryMib: number
  pods: number
}

export interface NodepoolPods {
  name: string
  podCount: number
}

export interface ServiceWorkload extends WorkloadResources {
  id: string
  name: string
  environmentId: string
  environmentName: string
  projectId: string
  projectName: string
  // Kubernetes namespaces the service's pods run in, the one with the most pods first
  namespaces: string[]
  // Nodepools the service's pods run on, the one with the most pods first
  nodepools: NodepoolPods[]
}

export interface EnvironmentWorkload extends WorkloadResources {
  id: string
  name: string
  projectId: string
  projectName: string
  // Kubernetes namespaces the environment's pods run in, the one with the most pods first
  namespaces: string[]
  // Nodepools the environment's pods run on, the one with the most pods first
  nodepools: NodepoolPods[]
  services: ServiceWorkload[]
}

export interface NamespaceWorkload extends WorkloadResources {
  name: string
  nodepools: NodepoolPods[]
}

export interface ClusterWorkloads {
  capacity: { cpuMilli: number; memoryMib: number }
  allocated: WorkloadResources
  environments: EnvironmentWorkload[]
  services: ServiceWorkload[]
  // Pods not linked to a Qovery service (Kubernetes system, add-ons, Qovery agents...)
  system: WorkloadResources & { namespaces: NamespaceWorkload[]; nodepools: NodepoolPods[] }
}

export type WorkloadSortKey = 'cpu' | 'memory'

// Succeeded and failed pods no longer hold their requests on the node
const isActivePod = (pod: NodePodInfoDto) => pod.status_phase !== 'SUCCEEDED' && pod.status_phase !== 'FAILED'

const emptyResources = (): WorkloadResources => ({ cpuMilli: 0, memoryMib: 0, pods: 0 })

const addPod = (target: WorkloadResources, pod: NodePodInfoDto) => {
  target.cpuMilli += pod.cpu_milli_request ?? 0
  target.memoryMib += pod.memory_mib_request ?? 0
  target.pods += 1
}

type PodCounts = Map<string, Map<string, number>>

const SYSTEM_ID = 'system'

const countPod = (counts: PodCounts, id: string, group: string) => {
  const podsByGroup = counts.get(id) ?? new Map<string, number>()
  podsByGroup.set(group, (podsByGroup.get(group) ?? 0) + 1)
  counts.set(id, podsByGroup)
}

const groupsByPods = (counts: PodCounts, id: string) =>
  [...(counts.get(id) ?? new Map<string, number>())].sort(([, a], [, b]) => b - a)

const namespacesByPods = (counts: PodCounts, id: string) => groupsByPods(counts, id).map(([name]) => name)

const nodepoolsByPods = (counts: PodCounts, id: string): NodepoolPods[] =>
  groupsByPods(counts, id).map(([name, podCount]) => ({ name, podCount }))

const BUILT_IN_NODEPOOLS = ['default', 'stable', 'gpu', 'cronjob', 'qovery-default-private', 'qovery-default-public']

export function listNodepoolOptions(
  nodePools: Pick<NodePoolInfoDto, 'name'>[] = [],
  nodes: Pick<ClusterNodeDto, 'labels'>[] = []
): string[] {
  const names = new Set([...nodePools.map(({ name }) => name), ...nodes.flatMap((node) => getNodepoolName(node) ?? [])])

  return [
    ...BUILT_IN_NODEPOOLS.filter((name) => names.has(name)),
    ...[...names].filter((name) => !BUILT_IN_NODEPOOLS.includes(name)).sort(),
  ]
}

export const sortWorkloads = <T extends WorkloadResources>(items: T[], sortKey: WorkloadSortKey): T[] =>
  [...items].sort((a, b) =>
    sortKey === 'cpu'
      ? b.cpuMilli - a.cpuMilli || b.memoryMib - a.memoryMib
      : b.memoryMib - a.memoryMib || b.cpuMilli - a.cpuMilli
  )

export function calculateClusterWorkloads(nodes: ClusterNodeDto[] = []): ClusterWorkloads {
  const capacity = { cpuMilli: 0, memoryMib: 0 }
  const allocated = emptyResources()
  const environments = new Map<string, EnvironmentWorkload>()
  const services = new Map<string, ServiceWorkload>()
  const system = emptyResources()
  const namespaces = new Map<string, NamespaceWorkload>()
  const environmentNamespaces: PodCounts = new Map()
  const serviceNamespaces: PodCounts = new Map()
  const environmentNodepools: PodCounts = new Map()
  const serviceNodepools: PodCounts = new Map()
  const systemNodepools: PodCounts = new Map()
  const systemNamespaceNodepools: PodCounts = new Map()

  for (const node of nodes) {
    const nodepool = getNodepoolName(node)
    capacity.cpuMilli += node.resources_capacity.cpu_milli
    capacity.memoryMib += node.resources_capacity.memory_mib

    for (const pod of node.pods ?? []) {
      if (!isActivePod(pod)) continue
      addPod(allocated, pod)

      const info = pod.qovery_service_info
      if (!info) {
        addPod(system, pod)
        let namespace = namespaces.get(pod.namespace)
        if (!namespace) {
          namespace = { name: pod.namespace, nodepools: [], ...emptyResources() }
          namespaces.set(pod.namespace, namespace)
        }
        addPod(namespace, pod)
        if (nodepool) {
          countPod(systemNodepools, SYSTEM_ID, nodepool)
          countPod(systemNamespaceNodepools, pod.namespace, nodepool)
        }
        continue
      }

      let environment = environments.get(info.environment_id)
      if (!environment) {
        environment = {
          id: info.environment_id,
          name: info.environment_name,
          projectId: info.project_id,
          projectName: info.project_name,
          namespaces: [],
          nodepools: [],
          services: [],
          ...emptyResources(),
        }
        environments.set(info.environment_id, environment)
      }
      addPod(environment, pod)

      countPod(environmentNamespaces, info.environment_id, pod.namespace)
      countPod(serviceNamespaces, info.service_id, pod.namespace)
      if (nodepool) {
        countPod(environmentNodepools, info.environment_id, nodepool)
        countPod(serviceNodepools, info.service_id, nodepool)
      }

      let service = services.get(info.service_id)
      if (!service) {
        service = {
          id: info.service_id,
          name: info.service_name,
          environmentId: info.environment_id,
          environmentName: info.environment_name,
          projectId: info.project_id,
          projectName: info.project_name,
          namespaces: [],
          nodepools: [],
          ...emptyResources(),
        }
        services.set(info.service_id, service)
        environment.services.push(service)
      }
      addPod(service, pod)
    }
  }

  // Services are shared by reference between the environments and the flat list
  for (const service of services.values()) {
    service.namespaces = namespacesByPods(serviceNamespaces, service.id)
    service.nodepools = nodepoolsByPods(serviceNodepools, service.id)
  }

  return {
    capacity,
    allocated,
    environments: sortWorkloads([...environments.values()], 'cpu').map((environment) => ({
      ...environment,
      namespaces: namespacesByPods(environmentNamespaces, environment.id),
      nodepools: nodepoolsByPods(environmentNodepools, environment.id),
      services: sortWorkloads(environment.services, 'cpu'),
    })),
    services: sortWorkloads([...services.values()], 'cpu'),
    system: {
      ...system,
      namespaces: sortWorkloads([...namespaces.values()], 'cpu').map((namespace) => ({
        ...namespace,
        nodepools: nodepoolsByPods(systemNamespaceNodepools, namespace.name),
      })),
      nodepools: nodepoolsByPods(systemNodepools, SYSTEM_ID),
    },
  }
}
