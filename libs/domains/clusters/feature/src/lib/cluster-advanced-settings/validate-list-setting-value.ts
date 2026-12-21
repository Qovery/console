const CIDR_EXAMPLE = '["192.0.2.0/24"]'
const DEFAULT_EXAMPLE = '["value"]'

const LIST_SETTING_EXAMPLES: Record<string, string> = {
  'aws.cloudwatch.eks_logs_types': '["api", "audit"]',
  'aws.eks.node_iam_policy_arns': '["arn:aws:iam::123456789012:policy/example"]',
  'envoy.client_validation.ca_certificates': '[{"name": "example-ca", "ca_crt": "<PEM certificate>"}]',
  'k8s.gateway.load_balancer_ip_allocation_ids': '["eipalloc-0123456789abcdef0"]',
  'network.isolation.allowed_namespaces': '["monitoring"]',
}

function listSettingExample(key: string) {
  if (LIST_SETTING_EXAMPLES[key]) {
    return LIST_SETTING_EXAMPLES[key]
  }
  if (key.endsWith('_cidrs') || key.endsWith('source_ranges')) {
    return CIDR_EXAMPLE
  }
  return DEFAULT_EXAMPLE
}

export function listSettingValueError(key: string) {
  return `Enter a JSON list, for example ${listSettingExample(key)}.`
}

export function validateListSettingValue(key: string, value: string): true | string {
  if (value === '') {
    return true
  }

  try {
    return Array.isArray(JSON.parse(value)) || listSettingValueError(key)
  } catch {
    return listSettingValueError(key)
  }
}
