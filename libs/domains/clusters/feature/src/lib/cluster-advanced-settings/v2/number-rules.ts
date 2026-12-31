export interface DisplayUnit {
  unit: string
  storedPerShown: number
}

// The API stores these in a smaller unit than people think in: the field types and shows the display unit.
export const DISPLAY_UNITS: Readonly<Record<string, DisplayUnit>> = {
  'registry.image_retention_time': { unit: 'days', storedPerShown: 86400 },
}

export interface NumberPair {
  low: string
  high: string
  lowName: 'minimum' | 'request'
  highName: 'maximum' | 'limit'
}

const MIN_MAX = { lowName: 'minimum', highName: 'maximum' } as const
const REQUEST_LIMIT = { lowName: 'request', highName: 'limit' } as const

// The low side must not be above the high side. Exactly the pairs q-core refuses to save, nothing more.
export const NUMBER_PAIRS: readonly NumberPair[] = [
  // q-core EnvoyAdvancedSettingsDomain.kt
  { low: 'envoy.hpa.min_number_instances', high: 'envoy.hpa.max_number_instances', ...MIN_MAX },
  { low: 'envoy.vcpu.request_in_milli_cpu', high: 'envoy.vcpu.limit_in_milli_cpu', ...REQUEST_LIMIT },
  { low: 'envoy.memory.request_in_mib', high: 'envoy.memory.limit_in_mib', ...REQUEST_LIMIT },
  { low: 'envoy.proxy.memory.request_in_mib', high: 'envoy.proxy.memory.limit_in_mib', ...REQUEST_LIMIT },
  // q-core ClusterAdvancedSettings checks
  {
    low: 'aws.eks.alb_controller.vpa.vcpu.min_in_milli_cpu',
    high: 'aws.eks.alb_controller.vpa.vcpu.max_in_milli_cpu',
    ...MIN_MAX,
  },
  {
    low: 'aws.eks.alb_controller.vpa.memory.min_in_mib',
    high: 'aws.eks.alb_controller.vpa.memory.max_in_mib',
    ...MIN_MAX,
  },
]
