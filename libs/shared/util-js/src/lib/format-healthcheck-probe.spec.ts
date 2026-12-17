import { ProbeTypeEnum } from '@qovery/shared/enums'
import { formatHealthcheckProbe } from './format-healthcheck-probe'

describe('formatHealthcheckProbe', () => {
  it('returns undefined when no probe type is selected', () => {
    expect(formatHealthcheckProbe({}, 8080)).toBeUndefined()
  })

  it('formats an HTTP probe', () => {
    expect(
      formatHealthcheckProbe(
        {
          current_type: ProbeTypeEnum.HTTP,
          initial_delay_seconds: '30',
          period_seconds: '10',
          timeout_seconds: '5',
          success_threshold: '1',
          failure_threshold: '3',
          type: {
            http: {
              port: '8080',
              path: '/health',
            },
          },
        },
        80
      )
    ).toEqual({
      type: {
        http: {
          port: 8080,
          path: '/health',
          scheme: 'HTTP',
        },
      },
      initial_delay_seconds: 30,
      period_seconds: 10,
      timeout_seconds: 5,
      success_threshold: 1,
      failure_threshold: 3,
    })
  })

  it.each([
    { command: '["cat", "/tmp/healthy"]', expected: ['cat', '/tmp/healthy'] },
    { command: 'cat /tmp/healthy', expected: ['cat', '/tmp/healthy'] },
    { command: 'cat "/tmp/health check"', expected: ['cat', '/tmp/health check'] },
    { command: 'sh -c "test -f /tmp/healthy"', expected: ['sh', '-c', 'test -f /tmp/healthy'] },
    { command: ['cat', '/tmp/health check'], expected: ['cat', '/tmp/health check'] },
    { command: '["echo", ""]', expected: ['echo', ''] },
  ])('formats exec command $command', ({ command, expected }) => {
    const result = formatHealthcheckProbe({ current_type: ProbeTypeEnum.EXEC, type: { exec: { command } } }, 8080)

    expect(result?.type).toEqual({ exec: { command: expected } })
  })

  it.each([undefined, '', '   ', '[]', '[""]', '["  ", "arg"]', '  ["cat", "/tmp/healthy"', '["cat", 42]'])(
    'rejects invalid exec command %s',
    (command) => {
      expect(
        formatHealthcheckProbe({ current_type: ProbeTypeEnum.EXEC, type: { exec: { command } } }, 8080)
      ).toBeUndefined()
    }
  )
})
