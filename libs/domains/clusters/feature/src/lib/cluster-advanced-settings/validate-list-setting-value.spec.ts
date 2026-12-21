import { listSettingValueError, validateListSettingValue } from './validate-list-setting-value'

describe('validateListSettingValue', () => {
  it.each(['', '[]', '["a"]', '["10.0.0.0/8", "192.168.0.0/16"]', ' [ "a" ] '])('accepts %p', (value) => {
    expect(validateListSettingValue('network.isolation.allowed_cidrs', value)).toBe(true)
  })

  it.each(['10.0.0.0/8', '"10.0.0.0/8"', '["a"', '{}', '1', 'null', ' '])('refuses %p', (value) => {
    expect(validateListSettingValue('network.isolation.allowed_cidrs', value)).toBe(
      listSettingValueError('network.isolation.allowed_cidrs')
    )
  })

  it('names the example of the key it refuses', () => {
    expect(validateListSettingValue('network.isolation.allowed_namespaces', 'monitoring')).toBe(
      'Enter a JSON list, for example ["monitoring"].'
    )
  })
})

describe('listSettingValueError', () => {
  it.each([
    ['network.isolation.allowed_cidrs', '["192.0.2.0/24"]'],
    ['database.postgresql.allowed_cidrs', '["192.0.2.0/24"]'],
    ['database.mysql.allowed_cidrs', '["192.0.2.0/24"]'],
    ['database.mongodb.allowed_cidrs', '["192.0.2.0/24"]'],
    ['database.redis.allowed_cidrs', '["192.0.2.0/24"]'],
    ['k8s.api.allowed_public_access_cidrs', '["192.0.2.0/24"]'],
    ['aws.eks.alb_controller.load_balancer_source_ranges', '["192.0.2.0/24"]'],
    ['envoy.client_ip_detection.x_forwarded_for.trusted_cidrs', '["192.0.2.0/24"]'],
    ['network.isolation.allowed_namespaces', '["monitoring"]'],
    ['aws.cloudwatch.eks_logs_types', '["api", "audit"]'],
    ['aws.eks.node_iam_policy_arns', '["arn:aws:iam::123456789012:policy/example"]'],
    ['k8s.gateway.load_balancer_ip_allocation_ids', '["eipalloc-0123456789abcdef0"]'],
    ['envoy.client_validation.ca_certificates', '[{"name": "example-ca", "ca_crt": "<PEM certificate>"}]'],
    ['some.future.list_setting', '["value"]'],
  ])('gives %s the example %s', (key, example) => {
    expect(listSettingValueError(key)).toBe(`Enter a JSON list, for example ${example}.`)
  })
})
