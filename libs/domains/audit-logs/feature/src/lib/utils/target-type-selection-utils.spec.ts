import { OrganizationEventApi, OrganizationEventTargetType } from 'qovery-typescript-axios'
import { type AuditLogsScope } from '@qovery/domains/audit-logs/data-access'
import { type AuditLogsParams } from '@qovery/shared/router'
import { type SelectedItem } from '@qovery/shared/ui'
import {
  type InitializationData,
  computeMenusToDisplay,
  getScopeTargetTypes,
  getTargetTypeLabel,
  initializeSelectedItemsFromQueryParams,
} from './target-type-selection-utils'

const mockGetOrganizationEventTargets = jest.spyOn(OrganizationEventApi.prototype, 'getOrganizationEventTargets')

const targetTypeItem: SelectedItem = {
  filterKey: 'target_type',
  item: {
    value: OrganizationEventTargetType.AGENTIC_WORKFLOW,
    name: 'Agent task',
  },
}

describe('computeMenusToDisplay', () => {
  beforeEach(() => {
    mockGetOrganizationEventTargets.mockResolvedValue({
      data: { targets: [{ id: 'target-1', name: 'Target 1' }] },
    } as never)
  })

  it('loads the project, environment, and workflow levels for agentic workflows', async () => {
    const projects = await computeMenusToDisplay('organization-1', [targetTypeItem], {})

    expect(projects).toEqual({
      items: [{ value: 'target-1', name: 'Target 1' }],
      shouldDrillDown: false,
      filterKey: 'project_id',
    })
    expect(mockGetOrganizationEventTargets).toHaveBeenLastCalledWith(
      'organization-1',
      undefined,
      undefined,
      undefined,
      OrganizationEventTargetType.AGENTIC_WORKFLOW,
      undefined,
      undefined,
      undefined,
      undefined,
      OrganizationEventTargetType.PROJECT
    )

    const projectItem: SelectedItem = {
      filterKey: 'project_id',
      item: { value: 'project-1', name: 'Project 1' },
    }
    const environments = await computeMenusToDisplay('organization-1', [targetTypeItem, projectItem], {})

    expect(environments?.filterKey).toBe('environment_id')
    expect(mockGetOrganizationEventTargets).toHaveBeenLastCalledWith(
      'organization-1',
      undefined,
      undefined,
      undefined,
      OrganizationEventTargetType.AGENTIC_WORKFLOW,
      undefined,
      undefined,
      'project-1',
      undefined,
      OrganizationEventTargetType.ENVIRONMENT
    )

    const environmentItem: SelectedItem = {
      filterKey: 'environment_id',
      item: { value: 'environment-1', name: 'Environment 1' },
    }
    const workflows = await computeMenusToDisplay('organization-1', [targetTypeItem, projectItem, environmentItem], {})

    expect(workflows).toEqual({
      items: [{ value: 'target-1', name: 'Target 1', isLeaf: true }],
      shouldDrillDown: false,
      filterKey: 'target_id',
    })
    expect(mockGetOrganizationEventTargets).toHaveBeenLastCalledWith(
      'organization-1',
      undefined,
      undefined,
      undefined,
      OrganizationEventTargetType.AGENTIC_WORKFLOW,
      undefined,
      undefined,
      'project-1',
      'environment-1',
      undefined
    )
  })
})

describe('getTargetTypeLabel', () => {
  it('uses the Agent task product name for the agentic workflow API type', () => {
    expect(getTargetTypeLabel(OrganizationEventTargetType.AGENTIC_WORKFLOW)).toBe('Agent task')
  })

  it('formats other API target types', () => {
    expect(getTargetTypeLabel(OrganizationEventTargetType.CONTAINER_REGISTRY)).toBe('Container registry')
  })
})

const PROJECT_ID = '3f8c5e2a-1b4d-4c6e-9a7f-0d2e4b6c8a1f'
const ENVIRONMENT_ID = '7a1d9c3e-5f2b-4e8a-b6c4-2e9f1a3d5b7c'
const SERVICE_ID = 'c4e6a8b0-2d4f-4a6c-8e0b-4f6a8c0e2b4d'

const projectScope: AuditLogsScope = { type: 'project', projectId: PROJECT_ID }
const environmentScope: AuditLogsScope = {
  type: 'environment',
  projectId: PROJECT_ID,
  environmentId: ENVIRONMENT_ID,
}

const typeItem = (value: string): SelectedItem => ({ filterKey: 'target_type', item: { value, name: value } })

function targetsCall(
  targetType: string,
  projectId: string | undefined,
  environmentId: string | undefined,
  level: string | undefined
) {
  return [
    'organization-1',
    undefined,
    undefined,
    undefined,
    targetType,
    undefined,
    undefined,
    projectId,
    environmentId,
    level,
  ]
}

describe('getScopeTargetTypes', () => {
  const values = (scope: AuditLogsScope) => getScopeTargetTypes(scope).map(({ value }) => value)

  it('lists every target type on the organization', () => {
    expect(values({ type: 'organization' })).toEqual(Object.values(OrganizationEventTargetType))
  })

  it('lists the project, its builds, environments and services on a project', () => {
    expect(values(projectScope).sort()).toEqual(
      [
        'AGENTIC_WORKFLOW',
        'APPLICATION',
        'BUILD',
        'CONTAINER',
        'DATABASE',
        'ENVIRONMENT',
        'HELM',
        'JOB',
        'PROJECT',
        'TERRAFORM',
      ].sort()
    )
  })

  it('lists the environment and its services on an environment', () => {
    expect(values(environmentScope).sort()).toEqual(
      ['AGENTIC_WORKFLOW', 'APPLICATION', 'CONTAINER', 'DATABASE', 'ENVIRONMENT', 'HELM', 'JOB', 'TERRAFORM'].sort()
    )
  })

  it('lists nothing on a service', () => {
    expect(
      values({ type: 'service', projectId: PROJECT_ID, environmentId: ENVIRONMENT_ID, serviceId: SERVICE_ID })
    ).toEqual([])
  })
})

describe('computeMenusToDisplay in a scope', () => {
  beforeEach(() => {
    mockGetOrganizationEventTargets.mockReset()
    mockGetOrganizationEventTargets.mockResolvedValue({
      data: { targets: [{ id: 'target-1', name: 'Target 1' }] },
    } as never)
  })

  it('goes from a service type straight to the services of an environment', async () => {
    const menu = await computeMenusToDisplay('organization-1', [typeItem('APPLICATION')], {}, environmentScope)

    expect(menu).toEqual({
      items: [{ value: 'target-1', name: 'Target 1', isLeaf: true }],
      shouldDrillDown: false,
      filterKey: 'target_id',
    })
    expect(mockGetOrganizationEventTargets).toHaveBeenCalledTimes(1)
    expect(mockGetOrganizationEventTargets).toHaveBeenLastCalledWith(
      ...targetsCall('APPLICATION', PROJECT_ID, ENVIRONMENT_ID, undefined)
    )
  })

  it('offers no level under the environment type of an environment', async () => {
    await expect(
      computeMenusToDisplay('organization-1', [typeItem('ENVIRONMENT')], {}, environmentScope)
    ).resolves.toBeNull()
    expect(mockGetOrganizationEventTargets).not.toHaveBeenCalled()
  })

  it('goes from a service type to the environments, then the services of a project', async () => {
    const environments = await computeMenusToDisplay('organization-1', [typeItem('APPLICATION')], {}, projectScope)

    expect(environments?.filterKey).toBe('environment_id')
    expect(mockGetOrganizationEventTargets).toHaveBeenLastCalledWith(
      ...targetsCall('APPLICATION', PROJECT_ID, undefined, OrganizationEventTargetType.ENVIRONMENT)
    )

    const environmentItem: SelectedItem = {
      filterKey: 'environment_id',
      item: { value: ENVIRONMENT_ID, name: 'Environment 1' },
    }
    const services = await computeMenusToDisplay(
      'organization-1',
      [typeItem('APPLICATION'), environmentItem],
      {},
      projectScope
    )

    expect(services?.filterKey).toBe('target_id')
    expect(mockGetOrganizationEventTargets).toHaveBeenLastCalledWith(
      ...targetsCall('APPLICATION', PROJECT_ID, ENVIRONMENT_ID, undefined)
    )
    expect(mockGetOrganizationEventTargets).not.toHaveBeenCalledWith(
      ...targetsCall('APPLICATION', undefined, undefined, OrganizationEventTargetType.PROJECT)
    )
  })

  it('lists the environments of a project as the last level of the environment type', async () => {
    const menu = await computeMenusToDisplay('organization-1', [typeItem('ENVIRONMENT')], {}, projectScope)

    expect(menu).toEqual({
      items: [{ value: 'target-1', name: 'Target 1', isLeaf: true }],
      shouldDrillDown: false,
      filterKey: 'environment_id',
    })
    expect(mockGetOrganizationEventTargets).toHaveBeenLastCalledWith(
      ...targetsCall('ENVIRONMENT', PROJECT_ID, undefined, OrganizationEventTargetType.ENVIRONMENT)
    )
  })

  it('offers no level under the project type of a project', async () => {
    await expect(computeMenusToDisplay('organization-1', [typeItem('PROJECT')], {}, projectScope)).resolves.toBeNull()
    expect(mockGetOrganizationEventTargets).not.toHaveBeenCalled()
  })

  it('lists the builds of a project only', async () => {
    const menu = await computeMenusToDisplay('organization-1', [typeItem('BUILD')], {}, projectScope)

    expect(menu?.filterKey).toBe('target_id')
    expect(mockGetOrganizationEventTargets).toHaveBeenLastCalledWith(
      ...targetsCall('BUILD', PROJECT_ID, undefined, undefined)
    )
  })
})

describe('initializeSelectedItemsFromQueryParams', () => {
  const root = (scope: AuditLogsScope) => ({
    items: [{ value: 'ALL', name: 'All' }, ...getScopeTargetTypes(scope)],
    filterKey: 'target_type',
  })

  beforeEach(() => {
    mockGetOrganizationEventTargets.mockReset()
  })

  it('restores the project, environment and service of a service filter on the organization', async () => {
    mockGetOrganizationEventTargets
      .mockResolvedValueOnce({ data: { targets: [{ id: PROJECT_ID, name: 'Project 1' }] } } as never)
      .mockResolvedValueOnce({ data: { targets: [{ id: ENVIRONMENT_ID, name: 'Environment 1' }] } } as never)
      .mockResolvedValueOnce({ data: { targets: [{ id: SERVICE_ID, name: 'Service 1' }] } } as never)
    const scope: AuditLogsScope = { type: 'organization' }

    const result = await initializeSelectedItemsFromQueryParams(
      'organization-1',
      getScopeTargetTypes(scope),
      'target_type',
      { targetType: 'APPLICATION', projectId: PROJECT_ID, environmentId: ENVIRONMENT_ID, targetId: SERVICE_ID },
      scope
    )

    expect(result.selectedItems.map(({ filterKey, item }) => [filterKey, item.value])).toEqual([
      ['target_type', 'APPLICATION'],
      ['project_id', PROJECT_ID],
      ['environment_id', ENVIRONMENT_ID],
      ['target_id', SERVICE_ID],
    ])
    expect(result.navigationStack.map(({ filterKey }) => filterKey)).toEqual([
      'target_type',
      'project_id',
      'environment_id',
      'target_id',
    ])
    expect(result.level).toBe(3)
  })

  it('restores a service filter of an environment without its project and environment levels', async () => {
    mockGetOrganizationEventTargets.mockResolvedValue({
      data: { targets: [{ id: SERVICE_ID, name: 'Service 1' }] },
    } as never)

    const result = await initializeSelectedItemsFromQueryParams(
      'organization-1',
      getScopeTargetTypes(environmentScope),
      'target_type',
      { targetType: 'APPLICATION', targetId: SERVICE_ID },
      environmentScope
    )

    expect(result.selectedItems).toEqual([
      { filterKey: 'target_type', item: { value: 'APPLICATION', name: 'Application' } },
      { filterKey: 'target_id', item: { value: SERVICE_ID, name: 'Service 1', isLeaf: true } },
    ])
    expect(result.navigationStack).toEqual([
      root(environmentScope),
      { items: [{ value: SERVICE_ID, name: 'Service 1', isLeaf: true }], filterKey: 'target_id' },
    ])
    expect(result.level).toBe(1)
  })

  it('restores the environment and service of a service filter on a project', async () => {
    mockGetOrganizationEventTargets
      .mockResolvedValueOnce({ data: { targets: [{ id: ENVIRONMENT_ID, name: 'Environment 1' }] } } as never)
      .mockResolvedValueOnce({ data: { targets: [{ id: SERVICE_ID, name: 'Service 1' }] } } as never)

    const result = await initializeSelectedItemsFromQueryParams(
      'organization-1',
      getScopeTargetTypes(projectScope),
      'target_type',
      { targetType: 'APPLICATION', environmentId: ENVIRONMENT_ID, targetId: SERVICE_ID },
      projectScope
    )

    expect(result.selectedItems.map(({ filterKey }) => filterKey)).toEqual([
      'target_type',
      'environment_id',
      'target_id',
    ])
    expect(result.navigationStack.map(({ filterKey }) => filterKey)).toEqual([
      'target_type',
      'environment_id',
      'target_id',
    ])
    expect(result.level).toBe(2)
  })

  it('stops at the level whose value is not listed', async () => {
    mockGetOrganizationEventTargets.mockResolvedValue({
      data: { targets: [{ id: ENVIRONMENT_ID, name: 'Environment 1' }] },
    } as never)

    const result = await initializeSelectedItemsFromQueryParams(
      'organization-1',
      getScopeTargetTypes(projectScope),
      'target_type',
      { targetType: 'APPLICATION', environmentId: 'b2d4f6a8-0c2e-4b6d-8f0a-2c4e6a8b0d2f' },
      projectScope
    )

    expect(result.selectedItems.map(({ filterKey }) => filterKey)).toEqual(['target_type'])
    expect(result.level).toBe(1)
    expect(mockGetOrganizationEventTargets).toHaveBeenCalledTimes(1)
  })

  it('keeps the root level when the target type is not one of the scope', async () => {
    const result = await initializeSelectedItemsFromQueryParams(
      'organization-1',
      getScopeTargetTypes(environmentScope),
      'target_type',
      { targetType: 'CLUSTER' },
      environmentScope
    )

    expect(result).toEqual({ selectedItems: [], navigationStack: [root(environmentScope)], level: 0 })
    expect(mockGetOrganizationEventTargets).not.toHaveBeenCalled()
  })
})

describe('initializeSelectedItemsFromQueryParams on each target type path', () => {
  const organizationScope: AuditLogsScope = { type: 'organization' }
  const CLUSTER_ID = 'e8a6c4b2-0f8d-4e6c-a4b2-0e8c6a4f2d0b'
  const restore = (queryParams: AuditLogsParams, scope: AuditLogsScope) =>
    initializeSelectedItemsFromQueryParams(
      'organization-1',
      getScopeTargetTypes(scope),
      'target_type',
      queryParams,
      scope
    )
  const selectedValues = (result: InitializationData) =>
    result.selectedItems.map(({ filterKey, item }) => [filterKey, item.value])

  beforeEach(() => {
    mockGetOrganizationEventTargets.mockReset()
  })

  it('restores the project and environment of an environment filter on the organization', async () => {
    mockGetOrganizationEventTargets
      .mockResolvedValueOnce({ data: { targets: [{ id: PROJECT_ID, name: 'Project 1' }] } } as never)
      .mockResolvedValueOnce({ data: { targets: [{ id: ENVIRONMENT_ID, name: 'Environment 1' }] } } as never)

    const result = await restore(
      { targetType: 'ENVIRONMENT', projectId: PROJECT_ID, environmentId: ENVIRONMENT_ID },
      organizationScope
    )

    expect(selectedValues(result)).toEqual([
      ['target_type', 'ENVIRONMENT'],
      ['project_id', PROJECT_ID],
      ['environment_id', ENVIRONMENT_ID],
    ])
    expect(result.navigationStack.slice(1)).toEqual([
      { items: [{ value: PROJECT_ID, name: 'Project 1' }], filterKey: 'project_id' },
      { items: [{ value: ENVIRONMENT_ID, name: 'Environment 1', isLeaf: true }], filterKey: 'environment_id' },
    ])
    expect(result.level).toBe(2)
    expect(mockGetOrganizationEventTargets).toHaveBeenCalledTimes(2)
    expect(mockGetOrganizationEventTargets).toHaveBeenNthCalledWith(
      1,
      ...targetsCall('ENVIRONMENT', undefined, undefined, OrganizationEventTargetType.PROJECT)
    )
    expect(mockGetOrganizationEventTargets).toHaveBeenNthCalledWith(
      2,
      ...targetsCall('ENVIRONMENT', PROJECT_ID, undefined, OrganizationEventTargetType.ENVIRONMENT)
    )
  })

  it('restores the target of another target type on the organization', async () => {
    mockGetOrganizationEventTargets.mockResolvedValue({
      data: { targets: [{ id: CLUSTER_ID, name: 'Cluster 1' }] },
    } as never)

    const result = await restore({ targetType: 'CLUSTER', targetId: CLUSTER_ID }, organizationScope)

    expect(selectedValues(result)).toEqual([
      ['target_type', 'CLUSTER'],
      ['target_id', CLUSTER_ID],
    ])
    expect(result.navigationStack.map(({ filterKey }) => filterKey)).toEqual(['target_type', 'target_id'])
    expect(result.level).toBe(1)
    expect(mockGetOrganizationEventTargets).toHaveBeenCalledTimes(1)
    expect(mockGetOrganizationEventTargets).toHaveBeenCalledWith(
      ...targetsCall('CLUSTER', undefined, undefined, undefined)
    )
  })

  it('restores the environment of an environment filter on a project', async () => {
    mockGetOrganizationEventTargets.mockResolvedValue({
      data: { targets: [{ id: ENVIRONMENT_ID, name: 'Environment 1' }] },
    } as never)

    const result = await restore({ targetType: 'ENVIRONMENT', environmentId: ENVIRONMENT_ID }, projectScope)

    expect(selectedValues(result)).toEqual([
      ['target_type', 'ENVIRONMENT'],
      ['environment_id', ENVIRONMENT_ID],
    ])
    expect(result.navigationStack.map(({ filterKey }) => filterKey)).toEqual(['target_type', 'environment_id'])
    expect(result.level).toBe(1)
    expect(mockGetOrganizationEventTargets).toHaveBeenCalledTimes(1)
    expect(mockGetOrganizationEventTargets).toHaveBeenCalledWith(
      ...targetsCall('ENVIRONMENT', PROJECT_ID, undefined, OrganizationEventTargetType.ENVIRONMENT)
    )
  })

  it('restores the project type of a project with no level below it', async () => {
    const result = await restore({ targetType: 'PROJECT' }, projectScope)

    expect(selectedValues(result)).toEqual([['target_type', 'PROJECT']])
    expect(result.navigationStack.map(({ filterKey }) => filterKey)).toEqual(['target_type'])
    expect(result.level).toBe(0)
    expect(mockGetOrganizationEventTargets).not.toHaveBeenCalled()
  })

  it('stops at an empty search value, even when a target has no id', async () => {
    mockGetOrganizationEventTargets.mockResolvedValue({ data: { targets: [{ name: 'No id' }] } } as never)

    const result = await restore({ targetType: 'CLUSTER', targetId: '' }, organizationScope)

    expect(selectedValues(result)).toEqual([['target_type', 'CLUSTER']])
    expect(result.level).toBe(1)
    expect(mockGetOrganizationEventTargets).toHaveBeenCalledTimes(1)
  })
})
