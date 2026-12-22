import { type ClusterAdvancedSettings } from 'qovery-typescript-axios'
import { buildClusterAdvancedSettingsPayload } from './build-cluster-advanced-settings-payload'

describe('buildClusterAdvancedSettingsPayload', () => {
  it('should preserve already flattened settings', () => {
    expect(
      buildClusterAdvancedSettingsPayload({
        'cluster.setting': '1.0',
      })
    ).toEqual({
      'cluster.setting': 1,
    })
  })

  it('should normalize a trailing decimal point as a number', () => {
    expect(
      buildClusterAdvancedSettingsPayload({
        'cluster.setting': '1.',
      })
    ).toEqual({
      'cluster.setting': 1,
    })
  })

  it.each(['false', 'true', '1.0', 'null', '1e3'])(
    'should preserve the text %s typed in a nested form when the setting default is a string',
    (value) => {
      expect(
        buildClusterAdvancedSettingsPayload({ aws: { eks: { vpc_cni: { enable_policy_event_logs: value } } } }, {
          'aws.eks.vpc_cni.enable_policy_event_logs': 'false',
        } as unknown as ClusterAdvancedSettings)
      ).toEqual({ 'aws.eks.vpc_cni.enable_policy_event_logs': value })
    }
  )

  it('should keep the type of every other setting when one setting changes', () => {
    const defaults = {
      'a.text': 'false',
      'a.flag': true,
      'a.count': 30,
      'a.list': ['x'],
      'a.map': {},
      'a.codes': null,
    } as unknown as ClusterAdvancedSettings
    const saved = {
      'a.text': 'false',
      'a.flag': false,
      'a.count': 45,
      'a.list': ['x', 'y'],
      'a.map': { k: 'v' },
      'a.codes': '503',
    } as unknown as ClusterAdvancedSettings

    expect(
      buildClusterAdvancedSettingsPayload(
        {
          a: { text: 'false', flag: 'false', count: '46', list: '["x","y"]', map: '{"k":"v"}', codes: '503' },
        },
        defaults,
        saved
      )
    ).toEqual({
      'a.text': 'false',
      'a.flag': false,
      'a.count': 46,
      'a.list': ['x', 'y'],
      'a.map': { k: 'v' },
      'a.codes': '503',
    })
  })

  it.each(['1.0', 'true', 'null', '1e3'])(
    'should preserve the JSON-parseable value %s when the setting default is a string',
    (value) => {
      expect(
        buildClusterAdvancedSettingsPayload(
          {
            'load_balancer.size': value,
          },
          {
            'load_balancer.size': 'lb-s',
          }
        )
      ).toEqual({
        'load_balancer.size': value,
      })
    }
  )

  it('should fall back to the default when a string setting is empty', () => {
    expect(
      buildClusterAdvancedSettingsPayload(
        {
          'load_balancer.size': '',
        },
        {
          'load_balancer.size': 'lb-s',
        }
      )
    ).toEqual({
      'load_balancer.size': 'lb-s',
    })
  })

  it('should prefer nested form values over stale flattened values', () => {
    expect(
      buildClusterAdvancedSettingsPayload({
        'cluster.setting': '1',
        cluster: {
          setting: '2',
        },
      })
    ).toEqual({
      'cluster.setting': 2,
    })
  })
})
