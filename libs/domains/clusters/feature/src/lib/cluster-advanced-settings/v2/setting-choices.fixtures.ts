import { type ClusterAdvancedSettingDefinition } from 'qovery-typescript-axios'

// Cluster CHOICE and MULTI_CHOICE definitions as q-core serves them: `stored_as` follows the Kotlin type of each setting.
function choiceDefinition(
  definition: Omit<ClusterAdvancedSettingDefinition, 'kind' | 'boolean_texts' | 'can_be_unset'> &
    Partial<Pick<ClusterAdvancedSettingDefinition, 'kind' | 'can_be_unset'>>
): ClusterAdvancedSettingDefinition {
  return {
    kind: 'CHOICE',
    boolean_texts: null,
    can_be_unset: false,
    cluster_kinds: [],
    secret_fields: [],
    ...definition,
  }
}

export const CLUSTER_PROFILE = choiceDefinition({
  key: 'cluster.profile',
  label: 'Cluster profile',
  summary: 'How big the cluster is meant to be. Bigger costs more and runs more.',
  category: 'compute_and_cost',
  topic: 'nodes',
  stored_as: 'TEXT',
  default: 'Medium',
  most_chosen: 'Medium',
  choices: [
    {
      value: 'Small',
      title: 'Small',
      explanation: '3 to 5 nodes, 12 to 20 vCPUs, about 50 to 100 pods.',
      when_to_use: 'development, staging, small internal tools',
    },
    {
      value: 'Medium',
      title: 'Medium',
      explanation: '6 to 10 nodes, 48 to 80 vCPUs, about 200 to 400 pods.',
      when_to_use: 'most production apps',
    },
    {
      value: 'Large',
      title: 'Large',
      explanation: '11 to 20 nodes, 176 to 320 vCPUs, about 500 to 1,000 pods.',
      when_to_use: 'high traffic, many microservices',
    },
    {
      value: 'ExtraLarge',
      title: 'Extra large',
      explanation: 'More than 20 nodes, 400 vCPUs and 1,000 pods.',
      when_to_use: 'intensive data processing, AI workloads',
    },
  ],
})

export const ZONES_COUNT = choiceDefinition({
  key: 'cluster.zones_count',
  label: 'Availability zones',
  summary: 'How many zones the nodes run in. Set before the first deployment, it cannot change after.',
  category: 'compute_and_cost',
  topic: 'nodes',
  stored_as: 'NUMBER',
  default: 3,
  choices: [
    {
      value: 1,
      title: '1',
      caution: 'Only on EKS with Karpenter, AKS and Kapsule, and refused on a production cluster.',
    },
    { value: 2, title: '2', caution: 'Only on EKS with Karpenter, AKS and Kapsule.' },
    { value: 3, title: '3' },
  ],
})

const RETENTION_DAYS: [number, string][] = [
  [0, '0'],
  [1, '1 day'],
  [3, '3 days'],
  [5, '5 days'],
  [7, '7 days'],
  [14, '14 days'],
  [30, '30 days'],
  [60, '60 days'],
  [90, '90 days'],
  [120, '120 days'],
  [150, '150 days'],
  [180, '180 days'],
  [365, '365 days, about 1 year'],
  [400, '400 days, about 1 year'],
  [545, '545 days, about 1 year'],
  [731, '731 days, about 2 years'],
  [1827, '1827 days, about 5 years'],
  [2192, '2192 days, about 6 years'],
  [2557, '2557 days, about 7 years'],
  [2922, '2922 days, about 8 years'],
  [3288, '3288 days, about 9 years'],
  [3653, '3653 days, about 10 years'],
]

export const LOGS_RETENTION = choiceDefinition({
  key: 'aws.cloudwatch.eks_logs_retention_days',
  label: 'Control plane log retention',
  summary: 'How long CloudWatch keeps the control plane logs.',
  category: 'logs_and_audit',
  topic: 'log_retention',
  stored_as: 'NUMBER',
  default: 90,
  choices: RETENTION_DAYS.map(([value, title]) => ({ value, title })),
})

export const TRANSITION_TO_IA = choiceDefinition({
  key: 'aws.eks.efs.transition_to_ia',
  label: 'Move cold files to cheaper storage',
  summary: 'Moves files nobody opens to storage that costs about 95% less. Reading them back is charged.',
  category: 'compute_and_cost',
  topic: 'shared_storage',
  stored_as: 'TEXT',
  default: 'AFTER_30_DAYS',
  choices: [
    { value: 'AFTER_1_DAY', title: 'After 1 day' },
    { value: 'AFTER_7_DAYS', title: 'After 7 days' },
    { value: 'AFTER_14_DAYS', title: 'After 14 days' },
    { value: 'AFTER_30_DAYS', title: 'After 30 days' },
    { value: 'AFTER_60_DAYS', title: 'After 60 days' },
    { value: 'AFTER_90_DAYS', title: 'After 90 days' },
    { value: '', title: 'Never', explanation: 'Every file stays in standard storage.' },
  ],
})

export const LOAD_BALANCER_SIZE = choiceDefinition({
  key: 'load_balancer.size',
  label: 'Load balancer size',
  summary: 'How much traffic the load balancer can carry.',
  category: 'traffic',
  topic: 'load_balancer',
  stored_as: 'TEXT',
  default: 'lb-s',
  choices: [
    { value: 'lb-s', title: 'Small', explanation: 'Up to 200 Mbps.' },
    { value: 'lb-gp-m', title: 'Medium', explanation: 'Up to 500 Mbps.' },
    { value: 'lb-gp-l', title: 'Large', explanation: 'Up to 1 Gbps.' },
    { value: 'lb-gp-xl', title: 'Extra large', explanation: 'Up to 4 Gbps.' },
  ],
})

export const MIRRORING_MODE = choiceDefinition({
  key: 'registry.mirroring_mode',
  label: 'Image mirroring',
  summary: 'Where Qovery copies the images you deploy.',
  category: 'compute_and_cost',
  topic: 'container_images',
  stored_as: 'TEXT',
  default: 'Service',
  choices: [
    {
      value: 'Service',
      title: 'One repository per service',
      explanation: 'Better isolation, more repositories. Works on every cluster.',
    },
    {
      value: 'Cluster',
      title: 'One repository for the cluster',
      explanation: 'Fewer repositories. The registry must support lifecycle policies (EKS, GKE, AKS).',
      caution: 'Refused on Scaleway Kapsule.',
    },
    {
      value: 'Disabled',
      title: 'No copy',
      explanation: 'Pods pull from the original registry, with its credentials.',
      caution: 'Only on Scaleway Kapsule',
    },
  ],
})

export const NODE_AMI = choiceDefinition({
  key: 'aws.eks.ec2.ami',
  label: 'Node operating system',
  summary: 'The system the nodes run. Your containers do not change.',
  category: 'compute_and_cost',
  topic: 'nodes',
  stored_as: 'TEXT',
  default: 'AmazonLinux2023',
  accepts_other_values: true,
  choices: [
    {
      value: 'AmazonLinux2023',
      title: 'Amazon Linux 2023',
      explanation: 'The current Amazon image.',
      when_to_use: 'almost everyone',
    },
    {
      value: 'Bottlerocket',
      title: 'Bottlerocket',
      explanation: 'A minimal system focused on security and easy maintenance.',
    },
    {
      value: 'AmazonLinux2',
      title: 'Amazon Linux 2',
      explanation: 'The previous Amazon image.',
      caution: 'Deprecated, stops working after Kubernetes 1.32',
    },
  ],
})

export const EKS_LOGS_TYPES = choiceDefinition({
  key: 'aws.cloudwatch.eks_logs_types',
  kind: 'MULTI_CHOICE',
  label: 'Control plane logs to export',
  summary: 'Which logs of the Kubernetes control plane are sent to CloudWatch.',
  category: 'logs_and_audit',
  topic: 'log_retention',
  stored_as: 'TEXT_LIST',
  default: ['api', 'audit', 'authenticator', 'controllerManager', 'scheduler'],
  choices: [
    { value: 'api', title: 'API server', explanation: 'Requests handled by the Kubernetes API server.' },
    {
      value: 'audit',
      title: 'Audit',
      explanation: 'Who did what on the cluster.',
      when_to_use: 'compliance and investigations',
    },
    { value: 'authenticator', title: 'Authentication', explanation: 'IAM identities signing in to the cluster.' },
    {
      value: 'controllerManager',
      title: 'Controller manager',
      explanation: 'The loops that keep the cluster in its desired state.',
    },
    { value: 'scheduler', title: 'Scheduler', explanation: 'Why a pod was placed on a node, or could not be.' },
  ],
})

const RETRY_CONDITIONS = [
  '5xx',
  'gateway-error',
  'reset',
  'reset-before-request',
  'connect-failure',
  'retriable-4xx',
  'refused-stream',
  'retriable-status-codes',
  'cancelled',
  'deadline-exceeded',
  'internal',
  'resource-exhausted',
  'unavailable',
]

export const RETRY_ON = choiceDefinition({
  key: 'envoy.gateway_api.retry.retry_on',
  kind: 'MULTI_CHOICE',
  label: 'Retry when',
  summary: 'The kinds of failure that trigger a retry, separated by commas.',
  category: 'traffic',
  topic: 'timeouts_and_retries',
  stored_as: 'COMMA_TEXT',
  can_be_unset: true,
  when_unset: '',
  default: 'connect-failure,reset,refused-stream',
  choices: RETRY_CONDITIONS.map((value) => ({ value, title: value })),
})

export const STATUS_CODES: ClusterAdvancedSettingDefinition = {
  key: 'envoy.gateway_api.retry.http_status_codes',
  kind: 'STATUS_CODES',
  label: 'Status codes to retry',
  summary: 'Retry when the answer has one of these codes, such as 502, 503.',
  category: 'traffic',
  topic: 'timeouts_and_retries',
  stored_as: 'COMMA_TEXT',
  boolean_texts: null,
  can_be_unset: true,
  default: null,
  cluster_kinds: [],
  secret_fields: [],
}

export const KAPSULE_ONLY_REASON = 'Only on Scaleway Kapsule clusters.'
export const NO_LIFECYCLE_POLICY_REASON =
  "Needs a registry with lifecycle policies, which this cluster's registry doesn't have."
