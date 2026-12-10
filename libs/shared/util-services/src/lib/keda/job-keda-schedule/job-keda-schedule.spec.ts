import { type JobKedaScheduleResponse } from 'qovery-typescript-axios'
import { type Job } from '@qovery/domains/services/data-access'
import {
  getScheduledJobCommand,
  hasValidScalers,
  isCompleteScaler,
  toJobKedaScheduleFields,
  toJobKedaScheduleRequest,
  toJobScheduleRequest,
  toScalerFormData,
  validateJobKedaHistoryLimit,
  validateJobKedaMaxReplicaCount,
  validateJobKedaMinReplicaCount,
  validateJobKedaPollingInterval,
} from './job-keda-schedule'

const kedaResponse: JobKedaScheduleResponse = {
  arguments: ['--queue', 'orders'],
  entrypoint: '/app/worker',
  polling_interval_seconds: 15,
  max_replica_count: 5,
  min_replica_count: null,
  successful_jobs_history_limit: 3,
  scaling_strategy: 'ACCURATE',
  scalers: [
    {
      id: 'scaler-1',
      created_at: '2026-12-01T00:00:00Z',
      scaler_type: 'aws-sqs-queue',
      enabled: true,
      role: 'PRIMARY',
      config_json: null,
      config_yaml: 'metadata:\n  queueLength: "5"',
      trigger_authentication: {
        id: 'auth-1',
        created_at: '2026-12-01T00:00:00Z',
        organization_id: 'org-1',
        name: 'generated-auth-name',
        config_yaml: 'podIdentity:\n  provider: aws',
      },
    },
    {
      id: 'scaler-2',
      created_at: '2026-12-01T00:00:00Z',
      scaler_type: 'prometheus',
      enabled: true,
      role: 'SAFETY',
      config_json: { query: 'sum(up)', threshold: '10' },
      config_yaml: null,
    },
  ],
}

const kedaJob = { job_type: 'KEDA', schedule: { keda: kedaResponse } } as unknown as Job

describe('toJobKedaScheduleRequest', () => {
  it('should send the API defaults for empty required fields and null for empty optional ones', () => {
    expect(
      toJobKedaScheduleRequest({
        fields: {
          max_replica_count: '',
          min_replica_count: '',
          polling_interval_seconds: '',
          successful_jobs_history_limit: null,
          failed_jobs_history_limit: undefined,
          scaling_strategy: '',
          multiple_scalers_calculation: '',
        },
        scalers: [],
      })
    ).toEqual({
      entrypoint: undefined,
      arguments: undefined,
      max_replica_count: 1,
      min_replica_count: null,
      polling_interval_seconds: 30,
      successful_jobs_history_limit: null,
      failed_jobs_history_limit: null,
      scaling_strategy: null,
      multiple_scalers_calculation: null,
      scalers: [],
    })
  })

  it('should convert edited number inputs and keep the command of the job', () => {
    const request = toJobKedaScheduleRequest({
      fields: {
        max_replica_count: '10',
        min_replica_count: '0',
        polling_interval_seconds: '60',
        successful_jobs_history_limit: '2',
        failed_jobs_history_limit: 4,
        scaling_strategy: 'EAGER',
        multiple_scalers_calculation: 'SUM',
      },
      scalers: [],
      entrypoint: '/app/worker',
      args: ['--once'],
    })

    expect(request).toMatchObject({
      entrypoint: '/app/worker',
      arguments: ['--once'],
      max_replica_count: 10,
      min_replica_count: 0,
      polling_interval_seconds: 60,
      successful_jobs_history_limit: 2,
      failed_jobs_history_limit: 4,
      scaling_strategy: 'EAGER',
      multiple_scalers_calculation: 'SUM',
    })
  })

  it('should send an inline trigger authentication without name, and make the first new scaler primary', () => {
    const { scalers } = toJobKedaScheduleRequest({
      fields: undefined,
      scalers: [
        { type: 'aws-sqs-queue', config: 'metadata: {}', triggerAuthentication: 'podIdentity: {}' },
        { type: 'prometheus', config: '{"query":"sum(up)"}', configFormat: 'json', triggerAuthentication: '  ' },
      ],
    })

    expect(scalers).toEqual([
      {
        id: undefined,
        scaler_type: 'aws-sqs-queue',
        enabled: true,
        role: 'PRIMARY',
        config_json: undefined,
        config_yaml: 'metadata: {}',
        trigger_authentication: { config_yaml: 'podIdentity: {}' },
      },
      {
        id: undefined,
        scaler_type: 'prometheus',
        enabled: true,
        role: 'SAFETY',
        config_json: { query: 'sum(up)' },
        config_yaml: undefined,
        trigger_authentication: undefined,
      },
    ])
  })

  it('should keep the enabled and role of existing scalers, whatever their position', () => {
    const { scalers } = toJobKedaScheduleRequest({
      fields: undefined,
      scalers: [
        // A disabled safety scaler, now first in the list
        { id: 'scaler-2', type: 'cron', config: 'metadata: {}', enabled: false, role: 'SAFETY' },
        { id: 'scaler-1', type: 'aws-sqs-queue', config: 'metadata: {}', enabled: true, role: 'PRIMARY' },
        // A new row: the primary scaler already exists
        { type: 'prometheus', config: 'metadata: {}' },
      ],
    })

    expect(scalers.map(({ id, enabled, role }) => ({ id, enabled, role }))).toEqual([
      { id: 'scaler-2', enabled: false, role: 'SAFETY' },
      { id: 'scaler-1', enabled: true, role: 'PRIMARY' },
      { id: undefined, enabled: true, role: 'SAFETY' },
    ])
  })
})

describe('toJobKedaScheduleFields', () => {
  it('should start a new KEDA schedule with the API defaults', () => {
    expect(toJobKedaScheduleFields(undefined)).toEqual({
      max_replica_count: 1,
      min_replica_count: null,
      polling_interval_seconds: 30,
      successful_jobs_history_limit: null,
      failed_jobs_history_limit: null,
      scaling_strategy: '',
      multiple_scalers_calculation: '',
    })
  })

  it('should load the settings of a job run by KEDA', () => {
    expect(toJobKedaScheduleFields(kedaResponse)).toEqual({
      max_replica_count: 5,
      min_replica_count: null,
      polling_interval_seconds: 15,
      successful_jobs_history_limit: 3,
      failed_jobs_history_limit: null,
      scaling_strategy: 'ACCURATE',
      multiple_scalers_calculation: '',
    })
  })
})

describe('toScalerFormData', () => {
  it('should load YAML scalers as YAML and JSON-only scalers as JSON', () => {
    expect(toScalerFormData(kedaResponse.scalers)).toEqual([
      {
        id: 'scaler-1',
        type: 'aws-sqs-queue',
        config: 'metadata:\n  queueLength: "5"',
        configFormat: 'yaml',
        triggerAuthentication: 'podIdentity:\n  provider: aws',
        enabled: true,
        role: 'PRIMARY',
      },
      {
        id: 'scaler-2',
        type: 'prometheus',
        config: JSON.stringify({ query: 'sum(up)', threshold: '10' }, null, 2),
        configFormat: 'json',
        triggerAuthentication: '',
        enabled: true,
        role: 'SAFETY',
      },
    ])
  })
})

describe('toJobScheduleRequest', () => {
  it('should send back the KEDA settings of a KEDA job, keeping scaler ids and the existing trigger authentication', () => {
    expect(toJobScheduleRequest(kedaJob)).toEqual({
      keda: {
        entrypoint: '/app/worker',
        arguments: ['--queue', 'orders'],
        polling_interval_seconds: 15,
        max_replica_count: 5,
        min_replica_count: null,
        successful_jobs_history_limit: 3,
        failed_jobs_history_limit: undefined,
        scaling_strategy: 'ACCURATE',
        multiple_scalers_calculation: undefined,
        scalers: [
          {
            id: 'scaler-1',
            scaler_type: 'aws-sqs-queue',
            enabled: true,
            role: 'PRIMARY',
            config_json: undefined,
            config_yaml: 'metadata:\n  queueLength: "5"',
            trigger_authentication: { name: 'generated-auth-name', config_yaml: 'podIdentity:\n  provider: aws' },
          },
          {
            id: 'scaler-2',
            scaler_type: 'prometheus',
            enabled: true,
            role: 'SAFETY',
            config_json: { query: 'sum(up)', threshold: '10' },
            config_yaml: undefined,
            trigger_authentication: undefined,
          },
        ],
      },
    })
  })

  it('should send back the schedule of a cron job unchanged', () => {
    const schedule = { cronjob: { scheduled_at: '0 * * * *', timezone: 'Etc/UTC' } }
    expect(toJobScheduleRequest({ job_type: 'CRON', schedule } as unknown as Job)).toBe(schedule)
  })
})

describe('getScheduledJobCommand', () => {
  it('should read the command of a KEDA job and of a cron job', () => {
    expect(getScheduledJobCommand(kedaJob)).toEqual({ entrypoint: '/app/worker', arguments: ['--queue', 'orders'] })
    expect(
      getScheduledJobCommand({
        job_type: 'CRON',
        schedule: { cronjob: { scheduled_at: '0 * * * *', timezone: 'Etc/UTC', entrypoint: '/run', arguments: ['a'] } },
      } as unknown as Job)
    ).toEqual({ entrypoint: '/run', arguments: ['a'] })
  })
})

describe('isCompleteScaler', () => {
  it('should need a type and a configuration that are not blank', () => {
    expect(isCompleteScaler({ type: 'cron', config: 'metadata: {}' })).toBe(true)
    expect(isCompleteScaler({ type: ' ', config: 'metadata: {}' })).toBe(false)
    expect(isCompleteScaler({ type: 'cron', config: '' })).toBe(false)
  })
})

describe('hasValidScalers', () => {
  it('should need at least one scaler, each with a type and a configuration', () => {
    expect(hasValidScalers(undefined)).toBe(false)
    expect(hasValidScalers([])).toBe(false)
    expect(hasValidScalers([{ type: 'cron', config: ' ' }])).toBe(false)
    expect(hasValidScalers([{ type: 'cron', config: 'metadata: {}' }])).toBe(true)
    // An incomplete row is never dropped silently: it must be filled in or removed
    expect(
      hasValidScalers([
        { type: 'cron', config: 'metadata: {}' },
        { type: 'prometheus', config: '' },
      ])
    ).toBe(false)
  })
})

describe('KEDA job form rules', () => {
  it('should bound the polling interval like the API', () => {
    expect(validateJobKedaPollingInterval('30')).toBe(true)
    expect(validateJobKedaPollingInterval('0')).toEqual(expect.any(String))
    expect(validateJobKedaPollingInterval('3601')).toEqual(expect.any(String))
    expect(validateJobKedaPollingInterval('')).toEqual(expect.any(String))
  })

  it('should need at least one parallel job', () => {
    expect(validateJobKedaMaxReplicaCount(1)).toBe(true)
    expect(validateJobKedaMaxReplicaCount('0')).toEqual(expect.any(String))
    expect(validateJobKedaMaxReplicaCount('1.5')).toEqual(expect.any(String))
  })

  it('should keep the minimum between 0 and the maximum', () => {
    expect(validateJobKedaMinReplicaCount('', 5)).toBe(true)
    expect(validateJobKedaMinReplicaCount('5', 5)).toBe(true)
    expect(validateJobKedaMinReplicaCount('6', 5)).toBe('Must not exceed the maximum number of jobs')
    expect(validateJobKedaMinReplicaCount('-1', 5)).toEqual(expect.any(String))
  })

  it('should accept an empty history limit or 0 and more', () => {
    expect(validateJobKedaHistoryLimit(null)).toBe(true)
    expect(validateJobKedaHistoryLimit('0')).toBe(true)
    expect(validateJobKedaHistoryLimit('-1')).toEqual(expect.any(String))
  })
})
