import { useNavigate } from '@tanstack/react-router'
import {
  type Row,
  type RowSelectionState,
  type SortingState,
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getFacetedRowModel,
  getFacetedUniqueValues,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table'
import clsx from 'clsx'
import { useFeatureFlagEnabled } from 'posthog-js/react'
import { type Environment } from 'qovery-typescript-axios'
import { type ComponentProps, Fragment, useCallback, useMemo, useState } from 'react'
import { match } from 'ts-pattern'
import { type AnyService, isEditableService } from '@qovery/domains/services/data-access'
import {
  Badge,
  Button,
  Callout,
  Checkbox,
  EmptyState,
  Icon,
  Link,
  Section,
  Skeleton,
  StatusChip,
  TableFilter,
  TablePrimitives,
  Tooltip,
} from '@qovery/shared/ui'
import { pluralize, twMerge } from '@qovery/shared/util-js'
import { useListDeploymentStages } from '../hooks/use-list-deployment-stages/use-list-deployment-stages'
import { getServiceListStatus } from '../hooks/use-service-deployment-and-running-statuses/service-status-utils'
import { useServices } from '../hooks/use-services/use-services'
import { mayBeInUnreadStack, useStacks } from '../hooks/use-stacks/use-stacks'
import { ServiceActions } from '../service-actions/service-actions'
import { StackPartActions } from '../service-actions/stack-part-actions'
import { ServiceListActionBar } from './service-list-action-bar'
import { ServiceLastDeploymentCell, ServiceNameCell, ServiceVersionCell } from './service-list-cells'
import { StackActions } from './service-list-stacks/service-list-stacks-actions'
import {
  StackLastOperationCell,
  StackNameCell,
  StackVersionCell,
} from './service-list-stacks/service-list-stacks-cells'
import { StackMemberRows, StackSitePanel, getStackExpandedRowIds } from './service-list-stacks/service-list-stacks-rows'
import { type StackGroup, groupServicesByStack } from './service-list-stacks/service-list-stacks-utils'

const { Table } = TablePrimitives

export interface ServiceListProps extends ComponentProps<typeof Table.Root> {
  environment: Environment
}

export const tableGridLayoutClassName =
  'grid w-full grid-cols-[44px_minmax(250px,1.5fr)_48px_minmax(250px,1fr)_minmax(320px,1.24fr)_130px]'

const serviceRowClassName = clsx(
  tableGridLayoutClassName,
  'outline-none focus-visible:isolate focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-text',
  'h-[60px] cursor-pointer hover:bg-surface-neutral-subtle'
)

export const ServiceListSkeleton = () => {
  return (
    <div>
      <div className="flex gap-2 px-3.5 py-2">
        <Skeleton height={24} width={80} />
        <Skeleton height={24} width={90} />
      </div>
      <hr className="w-full border-neutral" />
      <div className="flex flex-col gap-8">
        <Section className="flex flex-col gap-3.5">
          <Table.Root className="w-full max-md:min-w-[1080px]" containerClassName="rounded-lg border-none">
            <Table.Header>
              <Table.Row className={tableGridLayoutClassName}>
                {[...Array(6)].map((_, index) => (
                  <Table.ColumnHeaderCell key={index} className="flex items-center">
                    {index === 0 ? (
                      <div className="flex items-center justify-between">
                        <Skeleton height={16} width={16} />
                      </div>
                    ) : index === 2 ? null : (
                      <Skeleton height={14} width={120} />
                    )}
                  </Table.ColumnHeaderCell>
                ))}
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {[...Array(3)].map((_, index) => (
                <Table.Row key={index} className={tableGridLayoutClassName}>
                  {[...Array(6)].map((_, index) => (
                    <Table.Cell key={index} className="flex h-14 items-center">
                      {index === 0 ? (
                        <div className="flex items-center justify-between">
                          <Skeleton height={16} width={16} />
                        </div>
                      ) : index === 2 ? (
                        <Skeleton height={16} width={16} rounded />
                      ) : (
                        <Skeleton height={24} width={120} />
                      )}
                    </Table.Cell>
                  ))}
                </Table.Row>
              ))}
            </Table.Body>
          </Table.Root>
        </Section>
      </div>
    </div>
  )
}

export function ServiceList({ className, containerClassName, environment, ...props }: ServiceListProps) {
  const environmentId = environment.id || ''
  const organizationId = environment.organization.id || ''
  const projectId = environment.project.id || ''

  const isStackListEnabled = Boolean(useFeatureFlagEnabled('static-frontend'))
  const { data: services } = useServices({ environmentId, suspense: true })
  const { data: stacks, isError: isStackListFailed } = useStacks({
    environmentId,
    enabled: isStackListEnabled,
    suspense: true,
  })
  const { data: deploymentStages } = useListDeploymentStages({ environmentId, suspense: true })

  const [sorting, setSorting] = useState<SortingState>([])
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({})
  const navigate = useNavigate()

  // Build map of service_id -> is_skipped for quick lookup
  const skippedServicesMap = useMemo(() => {
    const map = new Map<string, boolean>()
    deploymentStages?.forEach((stage) => {
      stage.services?.forEach((service) => {
        if (service.service_id && service.is_skipped) {
          map.set(service.service_id, true)
        }
      })
    })
    return map
  }, [deploymentStages])

  const serviceList = useMemo(() => services.filter(isEditableService), [services])
  const grouped = useMemo(() => groupServicesByStack(serviceList, stacks), [serviceList, stacks])

  const actualServices = useMemo(() => {
    const serviceRows = grouped.services.map((service) => {
      const isSkipped = skippedServicesMap.get(service.id) || false

      return {
        ...service,
        kind: 'service' as const,
        isSkipped,
        // Shown alone, a stack's part would offer its own deploy and delete
        mayBeStackPart: mayBeInUnreadStack(service, isStackListFailed),
        status: getServiceListStatus(service),
      }
    })
    const stackRows = grouped.stacks.map((group) => ({
      kind: 'stack' as const,
      id: group.stack.id,
      name: group.stack.name,
      status: group.status,
      group,
    }))

    if (stackRows.length === 0) return serviceRows
    // Services come sorted by name: stacks take their place among them
    return [...serviceRows, ...stackRows].sort((a, b) => a.name.localeCompare(b.name))
  }, [grouped, isStackListFailed, skippedServicesMap])

  const sortedServices = useMemo(() => {
    return [...actualServices].sort((a, b) => {
      const aIsSkipped = skippedServicesMap.get(a.id) || false
      const bIsSkipped = skippedServicesMap.get(b.id) || false

      if (aIsSkipped !== bIsSkipped) {
        return aIsSkipped ? 1 : -1
      }

      return 0
    })
  }, [actualServices, skippedServicesMap])

  const columns = useMemo(() => {
    const columnHelper = createColumnHelper<(typeof actualServices)[number]>()
    return [
      columnHelper.display({
        id: 'select',
        enableColumnFilter: false,
        enableSorting: false,
        header: ({ table }) => {
          const selectable = table.getFilteredRowModel().rows.filter((row) => row.getCanSelect())
          const selected = selectable.filter((row) => row.getIsSelected()).length
          const stackCount = selectable.filter((row) => row.original.kind === 'stack').length
          const selectAllLabel = match({ stacks: stackCount, services: selectable.length - stackCount })
            .with({ stacks: 0 }, () => 'Select all services')
            .with({ services: 0 }, () => 'Select all stacks')
            .otherwise(() => 'Select all services and stacks')

          return (
            <div className="relative h-full w-full">
              <label
                className="absolute inset-0 flex items-center pl-4"
                onClick={(e) => {
                  e.stopPropagation()
                }}
              >
                <Checkbox
                  aria-label={selectAllLabel}
                  disabled={selectable.length === 0}
                  checked={selected === 0 ? false : selected === selectable.length ? true : 'indeterminate'}
                  onClick={(e) => e.stopPropagation()}
                  onCheckedChange={(checked) => {
                    if (checked === 'indeterminate') {
                      return
                    }
                    table.toggleAllRowsSelected(checked)
                  }}
                />
              </label>
            </div>
          )
        },
        cell: ({ row }) => {
          const isDisabled = !row.getCanSelect()
          const checkbox = (
            <div className="h-4">
              <Checkbox
                aria-label={`Select ${row.original.name}`}
                checked={!isDisabled && row.getIsSelected()}
                disabled={isDisabled}
                onClick={(e) => e.stopPropagation()}
                onCheckedChange={(checked) => {
                  if (checked === 'indeterminate') {
                    return
                  }
                  row.toggleSelected(checked)
                }}
              />
            </div>
          )

          return isDisabled ? (
            <Tooltip
              content={
                row.original.kind === 'service' && row.original.isSkipped
                  ? 'This service is skipped and cannot be selected for bulk deployment'
                  : 'Reload the page to select this service'
              }
            >
              <span className="absolute inset-0 flex items-center pl-4" onClick={(e) => e.stopPropagation()}>
                {checkbox}
              </span>
            </Tooltip>
          ) : (
            <label
              className="absolute inset-0 flex items-center pl-4"
              onClick={(e) => {
                e.stopPropagation()
              }}
            >
              {checkbox}
            </label>
          )
        },
      }),
      columnHelper.accessor((row) => row.name, {
        id: 'name',
        header: 'Service',
        enableColumnFilter: false,
        enableSorting: true,
        size: 57,
        cell: (info) => {
          const row = info.row.original
          return row.kind === 'stack' ? (
            <StackNameCell
              group={row.group}
              isExpanded={info.row.getIsExpanded()}
              controls={getStackExpandedRowIds(row.group).join(' ')}
              onToggle={info.row.getToggleExpandedHandler()}
            />
          ) : (
            <ServiceNameCell service={row} environment={environment} />
          )
        },
      }),
      columnHelper.accessor((row) => row.status, {
        id: 'status',
        header: () => null,
        enableColumnFilter: false,
        enableSorting: false,
        cell: (info) => {
          const row = info.row.original
          return row.kind === 'stack' ? (
            <StatusChip
              presentation="deployment"
              status={row.status}
              appendTooltipMessage={row.group.failedMemberLabel ? `${row.group.failedMemberLabel} failed` : undefined}
            />
          ) : (
            <StatusChip presentation="deployment" status={row.status} />
          )
        },
      }),
      columnHelper.accessor(
        (row) => {
          const lastDeploymentDate =
            row.kind === 'stack'
              ? row.group.lastOperationAt
              : row.isSkipped
                ? undefined
                : row.deploymentStatus?.last_deployment_date
          return lastDeploymentDate ? new Date(lastDeploymentDate).getTime() : 0
        },
        {
          id: 'last_deployment',
          header: 'Last operation',
          enableColumnFilter: false,
          enableSorting: true,
          sortingFn: 'basic',
          sortDescFirst: false,
          cell: (info) => {
            const row = info.row.original
            return row.kind === 'stack' ? (
              <StackLastOperationCell group={row.group} />
            ) : (
              <ServiceLastDeploymentCell service={row} environment={environment} isSkipped={row.isSkipped} />
            )
          },
        }
      ),
      columnHelper.display({
        id: 'version',
        header: 'Target version',
        enableColumnFilter: false,
        enableSorting: false,
        cell: (info) => {
          const row = info.row.original
          return row.kind === 'stack' ? <StackVersionCell group={row.group} /> : <ServiceVersionCell service={row} />
        },
      }),
      columnHelper.display({
        id: 'actions',
        header: 'Actions',
        enableColumnFilter: false,
        enableSorting: false,
        cell: (info) => {
          const row = info.row.original
          return (
            <div className="flex h-full items-center" onClick={(e) => e.stopPropagation()}>
              {row.kind === 'stack' ? (
                <StackActions group={row.group} environment={environment} />
              ) : row.mayBeStackPart ? (
                <StackPartActions serviceId={row.id} environment={environment} />
              ) : (
                <ServiceActions serviceId={row.id} environment={environment} />
              )}
            </div>
          )
        },
      }),
    ]
  }, [environment])

  const table = useReactTable({
    data: sortedServices,
    columns,
    state: {
      sorting,
      rowSelection,
    },
    getRowId: (row) => row.id,
    getRowCanExpand: (row) => row.original.kind === 'stack',
    manualExpanding: true,
    enableRowSelection: (row) => {
      return row.original.kind === 'stack' || (!row.original.isSkipped && !row.original.mayBeStackPart)
    },
    onSortingChange: setSorting,
    onRowSelectionChange: setRowSelection,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getFacetedRowModel: getFacetedRowModel(),
    getFacetedUniqueValues: getFacetedUniqueValues(),
    // https://github.com/TanStack/table/discussions/3192#discussioncomment-6458134
    defaultColumn: {
      minSize: 0,
      size: Number.MAX_SAFE_INTEGER,
      maxSize: Number.MAX_SAFE_INTEGER,
    },
  })

  const selectedRows = table.getSelectedRowModel().rows.filter((row) => row.getCanSelect())
  const selectedServices = selectedRows.flatMap(({ original }) => (original.kind === 'service' ? [original] : []))
  const selectedStacks = selectedRows.flatMap(({ original }) =>
    original.kind === 'stack' ? [original.group.stack] : []
  )

  const statusFacetedUniqueValues = Array.from(table.getColumn('status')?.getFacetedUniqueValues().entries() ?? [])

  const ServicesBadges = useCallback(() => {
    const getLabel = (value: string, count: number) => {
      const statusLabel = value.toLowerCase().split('_').join(' ')
      const isErrorStatus = value === 'ERROR' || value.endsWith('_ERROR')

      return match(value)
        .with('WARNING', () => `${count} ${pluralize(count, 'warning')}`)
        .when(
          () => isErrorStatus,
          () => `${count} in error`
        )
        .otherwise(() => `${count} ${statusLabel}`)
    }

    return statusFacetedUniqueValues.some(([value]) => value === undefined) ? (
      <Skeleton height={24} width={70} />
    ) : (
      statusFacetedUniqueValues.map(([value, count]: [string, number]) => (
        <Badge
          key={value}
          variant="surface"
          radius="full"
          color={match(value)
            .with('RUNNING', () => 'green' as const)
            .with('WARNING', () => 'yellow' as const)
            .with('ERROR', () => 'red' as const)
            .otherwise(() => 'neutral' as const)}
          className="text-ssm font-medium"
        >
          {getLabel(value, count)}
        </Badge>
      ))
    )
  }, [statusFacetedUniqueValues])

  if (serviceList.length === 0 && stacks.length === 0) {
    return (
      <EmptyState
        title="No service found"
        description="You can create a service from the button on the top"
        className="border-none bg-surface-neutral"
        icon="wave-pulse"
      >
        <Link
          as="button"
          size="md"
          color="neutral"
          to="/organization/$organizationId/project/$projectId/environment/$environmentId/service/new"
          params={{ organizationId, projectId, environmentId }}
        >
          <Icon iconName="circle-plus" iconStyle="regular" />
          New service
        </Link>
      </EmptyState>
    )
  }

  const handleNavigateToService = (serviceId: string) => {
    navigate({
      to: '/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/overview',
      params: { organizationId, projectId, environmentId, serviceId },
    })
  }

  const renderCells = (row: Row<(typeof actualServices)[number]>) =>
    row.getVisibleCells().map((cell, i) => (
      <Table.Cell
        key={cell.id}
        className={clsx('relative flex h-full items-center border-r border-neutral last:border-r-0', {
          'border-none p-0': i === 1 || i === 0,
        })}
      >
        {flexRender(cell.column.columnDef.cell, cell.getContext())}
      </Table.Cell>
    ))

  const renderStackRows = (row: Row<(typeof actualServices)[number]>, group: StackGroup<AnyService>) => {
    const isExpanded = row.getIsExpanded()
    return (
      <Fragment key={row.id}>
        <Table.Row
          className={serviceRowClassName}
          tabIndex={0}
          onClick={row.getToggleExpandedHandler()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && e.target === e.currentTarget) row.toggleExpanded()
          }}
        >
          {renderCells(row)}
        </Table.Row>
        {isExpanded &&
          (group.stack.site ? (
            <StackSitePanel group={group} environment={environment} rowClassName={tableGridLayoutClassName} />
          ) : (
            <StackMemberRows group={group} environment={environment} rowClassName={tableGridLayoutClassName} />
          ))}
      </Fragment>
    )
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5 bg-surface-neutral px-4 py-3">
        <ServicesBadges />
        {grouped.stacks.length > 0 && selectedRows.length > 0 && (
          <div className="ml-auto flex items-center gap-3 text-ssm">
            <span className="text-neutral-subtle" role="status">
              {selectedRows.length} selected
            </span>
            <Button type="button" size="xs" color="brand" variant="plain" onClick={() => table.resetRowSelection()}>
              Deselect
            </Button>
          </div>
        )}
      </div>
      {isStackListFailed && (
        <div className="bg-surface-neutral px-4 pb-3">
          <Callout.Root color="yellow">
            <Callout.Icon>
              <Icon iconName="triangle-exclamation" iconStyle="regular" />
            </Callout.Icon>
            <Callout.Text>
              Deploy and delete are off for some services: part of this list couldn't load. Reload the page to try
              again.
            </Callout.Text>
          </Callout.Root>
        </div>
      )}
      <div className="flex grow flex-col justify-between">
        <Table.Root
          className={twMerge(
            'w-full min-w-[1080px] overflow-x-scroll overflow-y-scroll rounded-lg text-xs xl:overflow-auto',
            className
          )}
          containerClassName={twMerge('rounded-none border-none', containerClassName)}
          {...props}
        >
          <Table.Header className="border-t border-neutral">
            {table.getHeaderGroups().map((headerGroup) => (
              <Table.Row key={headerGroup.id} className={`h-9 w-full ${tableGridLayoutClassName}`}>
                {headerGroup.headers.map((header, i) => (
                  <Table.ColumnHeaderCell
                    key={header.id}
                    aria-sort={
                      header.column.getCanSort()
                        ? match(header.column.getIsSorted())
                            .with('asc', () => 'ascending' as const)
                            .with('desc', () => 'descending' as const)
                            .with(false, () => 'none' as const)
                            .exhaustive()
                        : undefined
                    }
                    className={twMerge(
                      'relative flex h-full items-center border-r border-neutral text-neutral-subtle last:border-r-0',
                      i === 1 || i === 0 ? 'border-none p-0' : ''
                    )}
                  >
                    {header.column.getCanFilter() ? (
                      <TableFilter column={header.column} />
                    ) : header.column.getCanSort() ? (
                      <button
                        type="button"
                        className={twMerge(
                          'flex items-center gap-1 truncate',
                          header.column.getCanSort() ? 'cursor-pointer select-none' : ''
                        )}
                        onClick={header.column.getToggleSortingHandler()}
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {match(header.column.getIsSorted())
                          .with('asc', () => <Icon className="text-ssm" iconName="arrow-down" />)
                          .with('desc', () => <Icon className="text-ssm" iconName="arrow-up" />)
                          .with(false, () => null)
                          .exhaustive()}
                      </button>
                    ) : (
                      flexRender(header.column.columnDef.header, header.getContext())
                    )}
                  </Table.ColumnHeaderCell>
                ))}
              </Table.Row>
            ))}
          </Table.Header>
          <Table.Body>
            {table.getRowModel().rows.map((row) =>
              row.original.kind === 'stack' ? (
                renderStackRows(row, row.original.group)
              ) : (
                <Fragment key={row.id}>
                  <Table.Row
                    className={serviceRowClassName}
                    tabIndex={0}
                    onClick={() => handleNavigateToService(row.original.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && e.target === e.currentTarget) handleNavigateToService(row.original.id)
                    }}
                  >
                    {renderCells(row)}
                  </Table.Row>
                </Fragment>
              )
            )}
          </Table.Body>
        </Table.Root>
        <ServiceListActionBar
          environment={environment}
          selectedRows={selectedServices}
          selectedStacks={selectedStacks}
          onStackQueued={(id) =>
            setRowSelection((current) => {
              const next = { ...current }
              delete next[id]
              return next
            })
          }
          resetRowSelection={() => table.resetRowSelection()}
        />
      </div>
    </div>
  )
}

export default ServiceList
