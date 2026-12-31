import { NUMBER_PAIRS } from './number-rules'

describe('NUMBER_PAIRS', () => {
  it("holds exactly q-core's six cluster pairs, low side first", () => {
    expect(NUMBER_PAIRS.map(({ low, high, lowName, highName }) => [low, high, lowName, highName])).toEqual([
      ['envoy.hpa.min_number_instances', 'envoy.hpa.max_number_instances', 'minimum', 'maximum'],
      ['envoy.vcpu.request_in_milli_cpu', 'envoy.vcpu.limit_in_milli_cpu', 'request', 'limit'],
      ['envoy.memory.request_in_mib', 'envoy.memory.limit_in_mib', 'request', 'limit'],
      ['envoy.proxy.memory.request_in_mib', 'envoy.proxy.memory.limit_in_mib', 'request', 'limit'],
      [
        'aws.eks.alb_controller.vpa.vcpu.min_in_milli_cpu',
        'aws.eks.alb_controller.vpa.vcpu.max_in_milli_cpu',
        'minimum',
        'maximum',
      ],
      [
        'aws.eks.alb_controller.vpa.memory.min_in_mib',
        'aws.eks.alb_controller.vpa.memory.max_in_mib',
        'minimum',
        'maximum',
      ],
    ])
  })

  it('has no Loki or nginx pair, and no key in two pairs', () => {
    const keys = NUMBER_PAIRS.flatMap(({ low, high }) => [low, high])

    expect(keys.filter((key) => /^(loki|nginx)\./.test(key))).toEqual([])
    expect(new Set(keys).size).toBe(keys.length)
  })
})
