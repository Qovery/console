import { OrganizationEventApi, OrganizationEventTargetType } from 'qovery-typescript-axios'
import { match } from 'ts-pattern'
import { type AuditLogsScope, getAuditLogsScopeQueryParams } from '@qovery/domains/audit-logs/data-access'
import { AUDIT_LOG_BUILD_TARGET_TYPE, AUDIT_LOG_TARGET_TYPES, type AuditLogsParams } from '@qovery/shared/router'
import {
  type HierarchicalFilterResult,
  type HierarchicalMenuItem,
  type NavigationLevel,
  type SelectedItem,
} from '@qovery/shared/ui'
import { upperCaseFirstLetter } from '@qovery/shared/util-js'

export const SERVICE_TARGET_TYPES: ReadonlySet<OrganizationEventTargetType> = new Set([
  OrganizationEventTargetType.AGENTIC_WORKFLOW,
  OrganizationEventTargetType.APPLICATION,
  OrganizationEventTargetType.DATABASE,
  OrganizationEventTargetType.CONTAINER,
  OrganizationEventTargetType.HELM,
  OrganizationEventTargetType.JOB,
  OrganizationEventTargetType.TERRAFORM,
])

const ORGANIZATION_SCOPE: AuditLogsScope = { type: 'organization' }

const ENVIRONMENT_SCOPE_TARGET_TYPES: ReadonlySet<OrganizationEventTargetType> = new Set([
  OrganizationEventTargetType.ENVIRONMENT,
  ...SERVICE_TARGET_TYPES,
])

const PROJECT_SCOPE_TARGET_TYPES: ReadonlySet<OrganizationEventTargetType> = new Set([
  OrganizationEventTargetType.PROJECT,
  AUDIT_LOG_BUILD_TARGET_TYPE,
  ...ENVIRONMENT_SCOPE_TARGET_TYPES,
])

export function getTargetTypeLabel(targetType: string) {
  return targetType === OrganizationEventTargetType.AGENTIC_WORKFLOW
    ? 'Agent task'
    : upperCaseFirstLetter(targetType).replace(/_/g, ' ')
}

/**
 * The root items of the target type filter: the types a scope's rows can have. The service scope has no
 * target type filter.
 */
export function getScopeTargetTypes(scope: AuditLogsScope): HierarchicalMenuItem[] {
  const targetTypes = match(scope)
    .with({ type: 'organization' }, () => Object.values(OrganizationEventTargetType))
    .with({ type: 'project' }, () => AUDIT_LOG_TARGET_TYPES.filter((type) => PROJECT_SCOPE_TARGET_TYPES.has(type)))
    .with({ type: 'environment' }, () =>
      AUDIT_LOG_TARGET_TYPES.filter((type) => ENVIRONMENT_SCOPE_TARGET_TYPES.has(type))
    )
    .with({ type: 'service' }, () => [])
    .exhaustive()

  return targetTypes.map((type) => ({ value: type, name: getTargetTypeLabel(type) }))
}

function getTargetTypeSelected(selectedItems: SelectedItem[]): OrganizationEventTargetType | undefined {
  const selectedTargetType = selectedItems.find((selectedItem) => {
    return selectedItem.filterKey === 'target_type'
  })?.item?.value
  // 'ALL' is considered as no target type filter
  if (selectedTargetType === 'ALL') {
    return undefined
  }
  return selectedTargetType as OrganizationEventTargetType
}

function getProjectIdSelected(selectedItems: SelectedItem[]): string | undefined {
  return selectedItems.find((selectedItem) => {
    return selectedItem.filterKey === 'project_id'
  })?.item?.value
}

function getEnvironmentIdSelected(selectedItems: SelectedItem[]): string | undefined {
  return selectedItems.find((selectedItem) => {
    return selectedItem.filterKey === 'environment_id'
  })?.item?.value
}

function getTargetIdSelected(selectedItems: SelectedItem[]): string | undefined {
  return selectedItems.find((selectedItem) => selectedItem.filterKey === 'target_id')?.item?.value
}

async function fetchTargetProjects(
  organizationId: string,
  targetTypeToSearch: OrganizationEventTargetType,
  queryParams: AuditLogsParams
): Promise<HierarchicalMenuItem[]> {
  return fetchTargetsAsync(organizationId, targetTypeToSearch, queryParams, 'projectId')
}

async function fetchTargetEnvironments(
  organizationId: string,
  projectId: string,
  targetTypeToSearch: OrganizationEventTargetType,
  queryParams: AuditLogsParams
): Promise<HierarchicalMenuItem[]> {
  return fetchTargetsAsync(organizationId, targetTypeToSearch, queryParams, 'environmentId', projectId)
}

async function fetchTargetsAsync(
  organizationId: string,
  targetTypeToSearch: OrganizationEventTargetType,
  queryParams: AuditLogsParams,
  optionIdKey: string,
  projectId?: string,
  environmentId?: string
): Promise<HierarchicalMenuItem[]> {
  const eventApi = new OrganizationEventApi()
  queryParams.eventType ??= undefined
  queryParams.origin ??= undefined
  queryParams.triggeredBy ??= undefined
  queryParams.fromTimestamp ??= undefined
  queryParams.toTimestamp ??= undefined
  const { eventType, origin, triggeredBy, toTimestamp, fromTimestamp } = queryParams

  // For project and environments, we need to add the targetFetchLevel
  let targetFetchLevel: OrganizationEventTargetType | undefined = undefined
  if (optionIdKey === 'projectId') {
    targetFetchLevel = OrganizationEventTargetType.PROJECT
  } else if (optionIdKey === 'environmentId') {
    targetFetchLevel = OrganizationEventTargetType.ENVIRONMENT
  }

  const response = await eventApi.getOrganizationEventTargets(
    organizationId,
    fromTimestamp,
    toTimestamp,
    eventType,
    targetTypeToSearch,
    triggeredBy,
    origin,
    projectId,
    environmentId,
    targetFetchLevel
  )

  const targets = response.data.targets

  // If for any reason, targets is null then return with empty array
  if (!targets) {
    return []
  }

  // Return the targets
  return targets.map((target) => {
    return {
      value: target.id ?? '',
      name: target.name ?? '',
    }
  })
}

/**
 * The next level of the target type filter. The scope's levels count as selected: they are never offered.
 */
export async function computeMenusToDisplay(
  organizationId: string,
  selectedItems: SelectedItem[],
  queryParams?: AuditLogsParams,
  scope: AuditLogsScope = ORGANIZATION_SCOPE
): Promise<HierarchicalFilterResult | null> {
  // Early return if queryParams not set
  if (queryParams === undefined) {
    return null
  }

  const targetTypeSelected = getTargetTypeSelected(selectedItems)
  if (!targetTypeSelected) {
    return null
  }

  const scopeQueryParams = getAuditLogsScopeQueryParams(scope)
  const isServiceTypeSelected = SERVICE_TARGET_TYPES.has(targetTypeSelected)
  const projectIdSelected = scopeQueryParams.projectId ?? getProjectIdSelected(selectedItems)
  const environmentIdSelected = scopeQueryParams.environmentId ?? getEnvironmentIdSelected(selectedItems)
  const targetIdSelected = getTargetIdSelected(selectedItems)

  if (isServiceTypeSelected) {
    // Fetch projects if no project selected
    if (!projectIdSelected) {
      const targetTypeToSearch = targetTypeSelected
      const projects = await fetchTargetProjects(organizationId, targetTypeToSearch, queryParams)
      return {
        items: projects.map((p) => {
          return {
            value: p.value,
            name: p.name,
          }
        }),
        shouldDrillDown: false,
        filterKey: 'project_id',
      }
    }
    // Fetch environments if no environment selected
    if (!environmentIdSelected) {
      const targetTypeToSearch = targetTypeSelected
      const environments = await fetchTargetEnvironments(
        organizationId,
        projectIdSelected,
        targetTypeToSearch,
        queryParams
      )
      return {
        items: environments.map((p) => {
          return {
            value: p.value,
            name: p.name,
          }
        }),
        shouldDrillDown: false,
        filterKey: 'environment_id',
      }
    }

    if (!targetIdSelected) {
      const targetTypeToSearch = targetTypeSelected
      const targets = await fetchTargetsAsync(
        organizationId,
        targetTypeToSearch,
        queryParams,
        '',
        projectIdSelected,
        environmentIdSelected
      )
      return {
        items: targets.map((p) => {
          return {
            value: p.value,
            name: p.name,
            isLeaf: true,
          }
        }),
        shouldDrillDown: false,
        filterKey: 'target_id',
      }
    }

    // All service hierarchical menu items have been selected
    return null
  }

  const isEnvironmentSelected = targetTypeSelected === 'ENVIRONMENT'
  if (isEnvironmentSelected) {
    const targetTypeToSearch = targetTypeSelected
    if (!projectIdSelected) {
      const projects = await fetchTargetProjects(organizationId, targetTypeToSearch, queryParams)
      return {
        items: projects.map((p) => {
          return {
            value: p.value,
            name: p.name,
          }
        }),
        shouldDrillDown: false,
        filterKey: 'project_id',
      }
    }
    if (!environmentIdSelected) {
      const environments = await fetchTargetEnvironments(
        organizationId,
        projectIdSelected,
        targetTypeToSearch,
        queryParams
      )
      return {
        items: environments.map((p) => {
          return {
            value: p.value,
            name: p.name,
            isLeaf: true,
          }
        }),
        shouldDrillDown: false,
        filterKey: 'environment_id',
      }
    }
    return null
  }

  if (targetTypeSelected === OrganizationEventTargetType.PROJECT && projectIdSelected) {
    return null
  }

  // Global case (selected target type + target id)
  if (targetTypeSelected && !targetIdSelected) {
    const targetTypeToSearch = targetTypeSelected
    const targets = await fetchTargetsAsync(
      organizationId,
      targetTypeToSearch,
      queryParams,
      '',
      scopeQueryParams.projectId ?? undefined,
      scopeQueryParams.environmentId ?? undefined
    )
    return {
      items: targets.map((p) => {
        return {
          value: p.value,
          name: p.name,
          isLeaf: true,
        }
      }),
      shouldDrillDown: false,
      filterKey: 'target_id',
    }
  }

  return null
}

export interface InitializationData {
  selectedItems: SelectedItem[]
  navigationStack: NavigationLevel[]
  level: number
}

// The deepest path: target type, then project, environment and service.
const MAX_LEVELS_BELOW_ROOT = 3

const SEARCH_KEY_BY_FILTER_KEY: Record<string, keyof AuditLogsParams> = {
  project_id: 'projectId',
  environment_id: 'environmentId',
  target_id: 'targetId',
}

/**
 * Rebuilds the target type filter's selection and menus from the search params, level by level, with the same
 * menus as a click would load.
 */
export async function initializeSelectedItemsFromQueryParams(
  organizationId: string,
  initialData: HierarchicalMenuItem[],
  rootFilterKey: string,
  queryParams: AuditLogsParams,
  scope: AuditLogsScope = ORGANIZATION_SCOPE
): Promise<InitializationData> {
  const selectedItems: SelectedItem[] = []
  const navigationStack: NavigationLevel[] = [
    { items: [{ value: 'ALL', name: 'All' }, ...initialData], filterKey: rootFilterKey },
  ]

  const targetTypeItem = initialData.find((item) => item.value === queryParams.targetType)
  if (!targetTypeItem) {
    return { selectedItems, navigationStack, level: 0 }
  }
  selectedItems.push({ filterKey: rootFilterKey, item: targetTypeItem })

  while (navigationStack.length <= MAX_LEVELS_BELOW_ROOT) {
    const menu = await computeMenusToDisplay(organizationId, selectedItems, queryParams, scope)
    if (!menu) {
      break
    }
    navigationStack.push({ items: menu.items, filterKey: menu.filterKey })

    const searchKey = SEARCH_KEY_BY_FILTER_KEY[menu.filterKey]
    const searchValue = searchKey ? queryParams[searchKey] : undefined
    const selectedItem = searchValue ? menu.items.find((item) => item.value === searchValue) : undefined
    if (!selectedItem) {
      break
    }
    selectedItems.push({ filterKey: menu.filterKey, item: selectedItem })
  }

  return { selectedItems, navigationStack, level: navigationStack.length - 1 }
}

export function computeSelectedItemsFromFilter(
  filter: { key?: string; value?: string }[],
  currentSelectedItems: SelectedItem[]
): SelectedItem[] {
  // Extract hierarchical filter values
  const targetTypeFilter = filter.find((f) => f.key === 'target_type')
  const projectIdFilter = filter.find((f) => f.key === 'project_id')
  const environmentIdFilter = filter.find((f) => f.key === 'environment_id')
  const targetIdFilter = filter.find((f) => f.key === 'target_id')

  // Build new selected items based on what's still in the filter
  const newSelectedItems: SelectedItem[] = []

  for (const selected of currentSelectedItems) {
    let filterValue: string | undefined

    switch (selected.filterKey) {
      case 'target_type':
        filterValue = targetTypeFilter?.value
        break
      case 'project_id':
        filterValue = projectIdFilter?.value
        break
      case 'environment_id':
        filterValue = environmentIdFilter?.value
        break
      case 'target_id':
        filterValue = targetIdFilter?.value
        break
    }

    if (filterValue && filterValue !== 'ALL') {
      newSelectedItems.push(selected)
    } else {
      // Stop at first removed filter (hierarchical)
      break
    }
  }

  return newSelectedItems
}

export function computeDisplayByLabel(filterKey: string, selectedItem?: SelectedItem): string {
  switch (filterKey) {
    case 'target_type':
      return 'Target type'
    case 'project_id':
      return 'Project'
    case 'environment_id':
      return 'Environment'
    case 'target_id': {
      if (selectedItem) {
        return selectedItem.item.name
      }
    }
  }
  // Should never happen
  return 'Unknown'
}
