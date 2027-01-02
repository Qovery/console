import { type ClusterAdvancedSettingDefinition } from 'qovery-typescript-axios'

type DefinitionFields = Omit<
  ClusterAdvancedSettingDefinition,
  'key' | 'label' | 'kind' | 'category' | 'topic' | 'position'
>

function numberDefinition(
  key: string,
  label: string,
  kind: string,
  [category, topic, position]: [string, string, number],
  fields: Partial<DefinitionFields>
): ClusterAdvancedSettingDefinition {
  return {
    key,
    label,
    summary: '',
    category,
    topic,
    position,
    kind,
    stored_as: 'NUMBER',
    boolean_texts: null,
    unit: null,
    min: null,
    max: null,
    default: null,
    can_be_unset: false,
    when_unset: '',
    when_zero: '',
    special_values: [],
    common_values: [],
    most_chosen: null,
    cluster_kinds: [],
    secret_fields: [],
    docs_url: null,
    ...fields,
  }
}

/*
 * The cluster definitions response for these keys: q-core's `cluster_advanced_settings/definitions.json`, the
 * defaults and nullability of the cluster settings schema, and the `when_zero` / `special_values` / `when_unset`
 * texts q-core fills for them.
 */
export const REQUEST_TIMEOUT = numberDefinition(
  'envoy.gateway_api.http_request_timeout_seconds',
  'Request timeout',
  'DURATION',
  ['traffic', 'timeouts_and_retries', 1],
  {
    summary: 'How long the gateway waits for your services to answer. After that, visitors get a 504 error.',
    unit: 'seconds',
    min: 0,
    can_be_unset: true,
    when_unset: 'Default of the gateway',
    common_values: [
      { value: 10, explanation: 'Fail fast, for quick APIs' },
      { value: 60, explanation: 'One minute' },
      { value: 120, explanation: '2 minutes' },
      { value: 300, explanation: '5 minutes, for exports and uploads' },
      { value: 900, explanation: '15 minutes, for very long reports' },
    ],
    most_chosen: 60,
  }
)

export const MAX_REQUEST_HEADERS = numberDefinition(
  'envoy.gateway_api.http_max_request_headers_count',
  'Maximum request headers',
  'NUMBER',
  ['traffic', 'timeouts_and_retries', 5],
  { min: 100, max: 500, can_be_unset: true, cluster_kinds: ['EKS', 'GKE', 'SCW_KAPSULE', 'AKS'] }
)

export const RETRY_TIMEOUT = numberDefinition(
  'envoy.gateway_api.retry.per_try_timeout_seconds',
  'Timeout per attempt',
  'DURATION',
  ['traffic', 'timeouts_and_retries', 9],
  { unit: 'seconds', min: 1, can_be_unset: true }
)

export const MIN_INSTANCES = numberDefinition(
  'envoy.hpa.min_number_instances',
  'Minimum gateway instances',
  'NUMBER',
  ['traffic', 'gateway_capacity', 14],
  {
    min: 1,
    when_unset: 'Set by Qovery when the cluster is created: 2 on a production cluster, 1 otherwise.',
    common_values: [
      { value: 2, explanation: 'One can fail' },
      { value: 3, explanation: 'One per zone, on 3 zones' },
      { value: 5, explanation: 'Ready for sudden traffic' },
    ],
  }
)

export const MAX_INSTANCES = numberDefinition(
  'envoy.hpa.max_number_instances',
  'Maximum gateway instances',
  'NUMBER',
  ['traffic', 'gateway_capacity', 15],
  { min: 1 }
)

export const CPU_THRESHOLD = numberDefinition(
  'envoy.hpa.cpu_average_utilization_percentage_threshold',
  'Scale on CPU above',
  'PERCENT',
  ['traffic', 'gateway_capacity', 16],
  { min: 0.0, max: 1.0, can_be_unset: true }
)

export const GATEWAY_CPU_REQUEST = numberDefinition(
  'envoy.vcpu.request_in_milli_cpu',
  'Gateway CPU request',
  'NUMBER',
  ['traffic', 'gateway_capacity', 19],
  { unit: 'mCPU', min: 0 }
)

export const GATEWAY_CPU_LIMIT = numberDefinition(
  'envoy.vcpu.limit_in_milli_cpu',
  'Gateway CPU limit',
  'NUMBER',
  ['traffic', 'gateway_capacity', 20],
  { unit: 'mCPU', min: 0 }
)

export const GATEWAY_MEMORY_REQUEST = numberDefinition(
  'envoy.memory.request_in_mib',
  'Gateway memory request',
  'NUMBER',
  ['traffic', 'gateway_capacity', 21],
  { unit: 'MiB', min: 0 }
)

export const GATEWAY_MEMORY_LIMIT = numberDefinition(
  'envoy.memory.limit_in_mib',
  'Gateway memory limit',
  'NUMBER',
  ['traffic', 'gateway_capacity', 22],
  { unit: 'MiB', min: 0 }
)

export const PROXY_CPU_REQUEST = numberDefinition(
  'envoy.proxy.vcpu.request_in_milli_cpu',
  'Proxy CPU request',
  'NUMBER',
  ['traffic', 'gateway_capacity', 23],
  { unit: 'mCPU', min: 100, max: 4000, can_be_unset: true }
)

export const PROXY_MEMORY_REQUEST = numberDefinition(
  'envoy.proxy.memory.request_in_mib',
  'Proxy Memory request',
  'NUMBER',
  ['traffic', 'gateway_capacity', 24],
  { unit: 'MiB', min: 256, max: 8192, can_be_unset: true }
)

export const PROXY_MEMORY_LIMIT = numberDefinition(
  'envoy.proxy.memory.limit_in_mib',
  'Proxy Memory limit',
  'NUMBER',
  ['traffic', 'gateway_capacity', 25],
  { unit: 'MiB', min: 256, max: 8192, can_be_unset: true }
)

export const ALB_CPU_MIN = numberDefinition(
  'aws.eks.alb_controller.vpa.vcpu.min_in_milli_cpu',
  'Load balancer controller CPU minimum',
  'NUMBER',
  ['traffic', 'load_balancer', 40],
  { unit: 'mCPU', min: 0 }
)

export const ALB_CPU_MAX = numberDefinition(
  'aws.eks.alb_controller.vpa.vcpu.max_in_milli_cpu',
  'Load balancer controller CPU maximum',
  'NUMBER',
  ['traffic', 'load_balancer', 41],
  { unit: 'mCPU', min: 0 }
)

export const ALB_MEMORY_MIN = numberDefinition(
  'aws.eks.alb_controller.vpa.memory.min_in_mib',
  'Load balancer controller memory minimum',
  'NUMBER',
  ['traffic', 'load_balancer', 42],
  { unit: 'MiB', min: 0 }
)

export const ALB_MEMORY_MAX = numberDefinition(
  'aws.eks.alb_controller.vpa.memory.max_in_mib',
  'Load balancer controller memory maximum',
  'NUMBER',
  ['traffic', 'load_balancer', 43],
  { unit: 'MiB', min: 0 }
)

export const LOG_RETENTION = numberDefinition(
  'loki.log_retention_in_week',
  'Application log retention',
  'DURATION',
  ['logs_and_audit', 'log_retention', 71],
  {
    unit: 'weeks',
    min: 1,
    default: 12,
    common_values: [
      { value: 4, explanation: 'About a month' },
      { value: 12, explanation: 'About 3 months' },
      { value: 26, explanation: 'About 6 months' },
      { value: 52, explanation: 'One year, more storage' },
    ],
  }
)

export const FLOW_LOGS_RETENTION = numberDefinition(
  'aws.vpc.flow_logs_retention_days',
  'Flow log retention',
  'DURATION',
  ['logs_and_audit', 'network_flow_logs', 75],
  { unit: 'days', default: 365, when_zero: 'Kept forever' }
)

export const PLECO_TTL = numberDefinition(
  'pleco.resources_ttl',
  'Pleco resources ttl',
  'DURATION',
  ['compute_and_cost', 'nodes', 107],
  { unit: 'seconds', min: -1, default: -1, special_values: [{ value: -1, meaning: 'Off' }] }
)

export const IMAGE_RETENTION = numberDefinition(
  'registry.image_retention_time',
  'Delete unused images after',
  'DURATION',
  ['compute_and_cost', 'container_images', 108],
  {
    unit: 'seconds',
    default: 31536000,
    common_values: [
      { value: 2592000, explanation: 'Lowest storage cost' },
      { value: 7776000, explanation: 'About 3 months of rollbacks' },
      { value: 31536000, explanation: 'One year of rollbacks' },
    ],
  }
)

export const NGINX_CPU_THRESHOLD = numberDefinition(
  'nginx.hpa.cpu_utilization_percentage_threshold',
  'Hpa CPU utilization percentage threshold',
  'NUMBER',
  ['nginx_legacy', 'nginx_legacy', 126],
  { unit: 'percent', default: 50 }
)
