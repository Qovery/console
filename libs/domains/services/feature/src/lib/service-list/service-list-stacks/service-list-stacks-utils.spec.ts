import { type BlueprintStackListDeployment, type BlueprintStackListItem } from 'qovery-typescript-axios'
import {
  getStackMemberLabel,
  getStackMemberStatus,
  getStackStatus,
  getStackVersion,
  groupServicesByStack,
} from './service-list-stacks-utils'

const deployment = (overrides: Partial<BlueprintStackListDeployment> = {}): BlueprintStackListDeployment => ({
  id: 'deployment',
  execution_id: 'execution',
  status: 'RUNNING',
  phase: 'DEPLOYING_STAGES',
  failed_member: null,
  started_at: '2026-12-01T10:00:00Z',
  terminated_at: '2026-12-01T10:05:00Z',
  ...overrides,
})

const frontend = (id: string, bucketId: string, cdnId: string): BlueprintStackListItem => ({
  id,
  name: `site-${id}`,
  icon_uri: 'app://qovery-console/cloudfront',
  tag: 'AWS/static-frontend/default/1.0.0',
  members: [
    { stage: 'storage', service_type: 'TERRAFORM', service_id: bucketId, blueprint_id: 'b1', tag: null, status: null },
    { stage: 'cdn', service_type: 'TERRAFORM', service_id: cdnId, blueprint_id: 'b2', tag: null, status: null },
    {
      stage: 'site',
      service_type: 'PUBLISHER',
      service_id: `${id}-publisher`,
      blueprint_id: null,
      tag: null,
      status: null,
    },
  ],
  latest_deployment: deployment(),
  site: { url: 'https://d111.cloudfront.net', source: null },
})

const services = ['bucket-a', 'cdn-a', 'bucket-b', 'cdn-b', 'queue', 'api', 'standalone-terraform'].map((id) => ({
  id,
  name: `${id}-name`,
}))

describe('groupServicesByStack', () => {
  const invoices: BlueprintStackListItem = {
    id: 'invoices',
    name: 'invoices',
    icon_uri: 'app://qovery-console/layers',
    tag: 'AWS/invoices/default/1.6.0',
    members: [
      { stage: 'queue', service_type: 'HELM', service_id: 'queue', blueprint_id: 'b3', tag: null, status: null },
      { stage: 'worker', service_type: 'HELM', service_id: null, blueprint_id: 'b4', tag: null, status: null },
      { stage: 'db', service_type: 'TERRAFORM', service_id: 'gone', blueprint_id: 'b5', tag: null, status: null },
    ],
    latest_deployment: null,
    site: null,
  }

  it('shows each stack once and its member services only under it', () => {
    const result = groupServicesByStack(services, [
      frontend('a', 'bucket-a', 'cdn-a'),
      frontend('b', 'bucket-b', 'cdn-b'),
      invoices,
    ])

    expect(result.stacks.map(({ stack }) => stack.id)).toEqual(['a', 'b', 'invoices'])
    expect(result.services.map(({ id }) => id)).toEqual(['api', 'standalone-terraform'])
    expect(result.stacks[0].members.map((entry) => entry.kind === 'service' && entry.service.id)).toEqual([
      'bucket-a',
      'cdn-a',
    ])
  })

  it('leaves services no stack claims where they are', () => {
    expect(groupServicesByStack(services, []).services).toEqual(services)
  })

  it('hides nothing else for a member whose service is not created or not listed', () => {
    const result = groupServicesByStack(services, [invoices])

    expect(result.services.map(({ id }) => id)).toEqual([
      'bucket-a',
      'cdn-a',
      'bucket-b',
      'cdn-b',
      'api',
      'standalone-terraform',
    ])
    expect(result.stacks[0].members.map(({ kind }) => kind)).toEqual(['service', 'not-created', 'not-listed'])
  })

  it('gives each member a status: its own, the failure the stack names, or never deployed', () => {
    const failedCreation: BlueprintStackListItem = {
      ...invoices,
      members: [
        { stage: 'queue', service_type: 'HELM', service_id: 'queue', blueprint_id: 'b3', tag: null, status: null },
        { stage: 'worker', service_type: 'HELM', service_id: null, blueprint_id: 'b4', tag: null, status: null },
        {
          stage: 'db',
          service_type: 'TERRAFORM',
          service_id: 'gone',
          blueprint_id: 'b5',
          tag: null,
          status: 'DEPLOYED',
        },
        { stage: 'cache', service_type: 'HELM', service_id: null, blueprint_id: 'b6', tag: null, status: null },
      ],
      latest_deployment: deployment({ status: 'FAILED', phase: 'CREATING_MEMBERS', failed_member: 'worker' }),
    }

    expect(groupServicesByStack(services, [failedCreation]).stacks[0].members.map(({ status }) => status)).toEqual([
      'READY',
      'ERROR',
      'DEPLOYED',
      undefined,
    ])
  })

  it('groups by member service id only, never by name', () => {
    const lookalike = { id: 'other', name: 'site-a-cdn' }
    const result = groupServicesByStack([lookalike], [frontend('a', 'bucket-a', 'cdn-a')])

    expect(result.services).toEqual([lookalike])
  })

  it('names the failed member, a publication or a listed service', () => {
    const failedAt = (stage: string) =>
      groupServicesByStack(services, [
        {
          ...frontend('a', 'bucket-a', 'cdn-a'),
          latest_deployment: deployment({ status: 'FAILED', failed_member: stage }),
        },
      ]).stacks[0]

    expect(failedAt('site')).toMatchObject({ failedMemberLabel: 'Site publication', isPublicationFailed: true })
    expect(failedAt('cdn')).toMatchObject({ failedMemberLabel: 'cdn-a-name', isPublicationFailed: false })
  })

  it('sorts a stack by its last operation end, or its start while it runs', () => {
    const [running, deploying] = groupServicesByStack(services, [
      frontend('a', 'bucket-a', 'cdn-a'),
      {
        ...frontend('b', 'bucket-b', 'cdn-b'),
        latest_deployment: deployment({ status: 'DEPLOYING', terminated_at: null }),
      },
    ]).stacks

    expect(running.lastOperationAt).toBe('2026-12-01T10:05:00Z')
    expect(deploying.lastOperationAt).toBe('2026-12-01T10:00:00Z')
  })
})

describe('getStackStatus', () => {
  it.each([
    ['DEPLOYING', 'CREATING_MEMBERS', 'DEPLOYING', 'DEPLOYING'],
    ['DEPLOYING', 'DEPLOYING_STAGES', 'DEPLOYING', 'DEPLOYING'],
    ['DEPLOYING', 'DELETING', 'DELETING', 'DELETING'],
    ['RUNNING', 'CREATING_MEMBERS', 'RUNNING', 'DEPLOYED'],
    ['RUNNING', 'DEPLOYING_STAGES', 'RUNNING', 'DEPLOYED'],
    ['FAILED', 'CREATING_MEMBERS', 'ERROR', 'DEPLOYMENT_ERROR'],
    ['FAILED', 'DEPLOYING_STAGES', 'ERROR', 'DEPLOYMENT_ERROR'],
    ['FAILED', 'DELETING', 'ERROR', 'DELETE_ERROR'],
  ] as const)('maps %s in %s to %s, last operation %s', (status, phase, listStatus, operationStatus) => {
    expect(getStackStatus(deployment({ status, phase }))).toEqual({ status: listStatus, operationStatus })
  })

  it('is unknown with no operation yet', () => {
    expect(getStackStatus(null)).toEqual({ status: 'UNKNOWN' })
  })
})

describe('members', () => {
  const member = { stage: 'cdn', service_type: 'TERRAFORM', service_id: 'cdn', blueprint_id: 'b', tag: null } as const

  it('keeps the status q-core gives, and none when it gives none', () => {
    expect(getStackMemberStatus({ ...member, status: 'DEPLOYMENT_ERROR' })).toBe('DEPLOYMENT_ERROR')
    expect(getStackMemberStatus({ ...member, status: null })).toBeUndefined()
  })

  it('marks the member the stack names as failed, whatever its own status', () => {
    const failedAtCdn = deployment({ status: 'FAILED', failed_member: 'cdn' })

    expect(getStackMemberStatus({ ...member, service_id: null, status: null }, failedAtCdn)).toBe('ERROR')
    expect(getStackMemberStatus({ ...member, status: 'DEPLOYED' }, failedAtCdn)).toBe('ERROR')
    expect(getStackMemberStatus({ ...member, stage: 'storage', status: 'DEPLOYED' }, failedAtCdn)).toBe('DEPLOYED')
    expect(getStackMemberStatus({ ...member, status: 'DEPLOYED' }, deployment({ failed_member: 'cdn' }))).toBe(
      'DEPLOYED'
    )
  })

  it('labels a member by its service, else by its stage', () => {
    expect(getStackMemberLabel({ ...member, status: null }, { name: 'my-cdn' })).toBe('my-cdn')
    expect(getStackMemberLabel({ ...member, status: null })).toBe('cdn')
    expect(getStackMemberLabel({ ...member, stage: 'site', service_type: 'PUBLISHER', status: null })).toBe(
      'Site publication'
    )
  })

  it('reads the version from a catalog tag only', () => {
    expect(getStackVersion('AWS/s3/default/1.5.0')).toBe('1.5.0')
    expect(getStackVersion('not-a-tag')).toBeUndefined()
    expect(getStackVersion(null)).toBeUndefined()
  })
})
