import { useQuery } from '@tanstack/react-query'
import { getRouteApi, useParams } from '@tanstack/react-router'
import {
  type Column,
  type ColumnDef,
  type ColumnFiltersState,
  type OnChangeFn,
  type RowSelectionState,
  type SortingState,
  flexRender,
  functionalUpdate,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table'
import {
  type OrganizationCustomDomainResponse,
  type OrganizationCustomDomainSortBy,
  type SortOrder,
} from 'qovery-typescript-axios'
import { useEffect, useMemo, useState } from 'react'
import { P, match } from 'ts-pattern'
import {
  Button,
  Callout,
  Checkbox,
  EmptyState,
  Heading,
  Icon,
  LoaderSpinner,
  Pagination,
  Section,
  Skeleton,
  TableFilter,
  TableFilterSearch,
  TablePrimitives,
  Truncate,
  useModal,
} from '@qovery/shared/ui'
import { useDebounce, useDocumentTitle } from '@qovery/shared/util-hooks'
import { queries } from '@qovery/state/util-queries'
import { useOrganizationDomainDnsStatuses } from '../hooks/use-organization-domain-dns-statuses/use-organization-domain-dns-statuses'
import { getDomainSelectionKey, getDomainTargets } from '../utils/organization-domain-targets'
import { DOMAIN_DNS_STATUSES, type DomainDnsStatus } from '../utils/summarize-domain-dns-checks'
import { OrganizationDomainActionBar } from './organization-domain-action-bar'
import { OrganizationDomainCreateModal } from './organization-domain-create-modal'
import { OrganizationDomainRow } from './organization-domain-row'
import { OrganizationDomainStatusSummary } from './organization-domain-status'
import { DOMAIN_DNS_STATUS_DISPLAY } from './organization-domain-status-badge'
import { useOrganizationDomainsAccess } from './use-organization-domains-access'

const { Table } = TablePrimitives

const route = getRouteApi('/_authenticated/organization/$organizationId/domains')

// Each search runs a list request and a DNS check of the whole page.
const SEARCH_DEBOUNCE_MS = 300

// The columns the API sorts by. The status is only known per page, in the browser, so it is not sortable.
const SORT_BY_COLUMN = {
  domain: 'DOMAIN',
  projectId: 'PROJECT',
  environmentId: 'ENVIRONMENT',
} as const satisfies Record<string, OrganizationCustomDomainSortBy>
const COLUMN_BY_SORT = Object.fromEntries(Object.entries(SORT_BY_COLUMN).map(([id, sortBy]) => [sortBy, id])) as Record<
  OrganizationCustomDomainSortBy,
  keyof typeof SORT_BY_COLUMN
>
const DEFAULT_SORT_BY: OrganizationCustomDomainSortBy = 'DOMAIN'
const DEFAULT_SORT_ORDER: SortOrder = 'ASC'

function SortIcon({ column }: { column: Column<OrganizationCustomDomainResponse> }) {
  return match(column.getIsSorted())
    .with('asc', () => <Icon className="text-xs" iconName="arrow-down" />)
    .with('desc', () => <Icon className="text-xs" iconName="arrow-up" />)
    .with(false, () => (
      <Icon
        className="text-xs opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"
        iconName="arrow-down-arrow-up"
      />
    ))
    .exhaustive()
}

const SKELETON_ROWS = 10
const SKELETON_ROUTE_WIDTHS = [[120], [96, 112], [140], [104, 88, 120]]

// `status` is set when the page has domains but none with that DNS status.
function getEmptyMessage({
  status,
  filtered,
  page,
}: {
  status: DomainDnsStatus | ''
  filtered: boolean
  page: number
}) {
  return match({ status, filtered, page })
    .with(
      { status: P.union(...DOMAIN_DNS_STATUSES) },
      ({ status }) => `No ${DOMAIN_DNS_STATUS_DISPLAY[status].label.toLowerCase()} domains on this page.`
    )
    .with({ filtered: true }, () => 'No matching domains. Adjust your filters or search.')
    .with({ page: P.number.gt(1) }, () => 'No domains on this page.')
    .otherwise(() => 'No domains configured. Add a custom domain to a service.')
}

function OrganizationDomainsSkeletonRows() {
  return Array.from({ length: SKELETON_ROWS }, (_, index) => (
    <Table.Row key={index} aria-hidden="true">
      <Table.Cell className="h-12 border-r">
        <div className="flex items-center gap-3">
          <Skeleton width={14} height={14} />
          <Skeleton width={160 + ((index * 37) % 120)} height={16} />
          <Skeleton width={24} height={24} rounded />
        </div>
      </Table.Cell>
      <Table.Cell className="h-12 border-r">
        <Skeleton width={64} height={24} />
      </Table.Cell>
      <Table.Cell className="h-12 border-r">
        <Skeleton width={72 + ((index * 23) % 48)} height={16} />
      </Table.Cell>
      <Table.Cell className="h-12 border-r">
        <div className="flex items-center gap-2">
          <Skeleton width={16} height={16} />
          <Skeleton width={88 + ((index * 29) % 56)} height={16} />
        </div>
      </Table.Cell>
      <Table.Cell className="h-12 border-r">
        <div className="flex items-center gap-1.5">
          {SKELETON_ROUTE_WIDTHS[index % SKELETON_ROUTE_WIDTHS.length].map((width, routeIndex) => (
            <Skeleton key={routeIndex} width={width} height={24} />
          ))}
        </div>
      </Table.Cell>
      <Table.Cell className="h-12">
        <div className="flex justify-end gap-1.5">
          <Skeleton width={24} height={24} />
          <Skeleton width={24} height={24} />
          <Skeleton width={24} height={24} />
        </div>
      </Table.Cell>
    </Table.Row>
  ))
}

export function OrganizationDomains() {
  useDocumentTitle('Domains - Organization')
  const { organizationId = '' } = useParams({ strict: false })
  const { isAdmin, loading } = useOrganizationDomainsAccess(organizationId)

  if (loading)
    return (
      <div className="container mx-auto mt-6 flex justify-center py-12">
        <LoaderSpinner />
      </div>
    )
  if (!isAdmin)
    return (
      <div className="container mx-auto mt-6 pb-28">
        <EmptyState
          icon="lock"
          title="Administrator access required"
          description="Only organization administrators can view and manage organization domains."
        />
      </div>
    )

  return <OrganizationDomainsContent key={organizationId} />
}

export function OrganizationDomainsContent() {
  const { organizationId = '' } = useParams({ strict: false })
  const { openModal, closeModal } = useModal()
  const navigate = route.useNavigate()
  const urlSearch = route.useSearch()
  const {
    page = 1,
    pageSize = 30,
    search = '',
    projectId = '',
    sortBy = DEFAULT_SORT_BY,
    sortOrder = DEFAULT_SORT_ORDER,
  } = urlSearch
  // Statuses are only known for the domains on screen, so this filter applies to the current page.
  const status: DomainDnsStatus | '' = urlSearch.status ?? ''
  // An environment only filters within its project.
  const environmentId = projectId ? urlSearch.environmentId ?? '' : ''
  // The input shows what is typed; the URL, and so the requests, get the search once typing pauses.
  const [searchInput, setSearchInput] = useState(search)
  // A search changed elsewhere, such as through browser history, replaces what was typed.
  const [syncedSearch, setSyncedSearch] = useState(search)
  if (search !== syncedSearch) {
    setSyncedSearch(search)
    if (searchInput.trim() !== search) setSearchInput(search)
  }
  const debouncedSearch = useDebounce(searchInput, SEARCH_DEBOUNCE_MS).trim()
  const filters = { projectId, environmentId, search: searchInput, status, page, pageSize }
  // Selection belongs to the page and the filters it was made with: leaving them clears it, including through browser
  // history, so coming back does not bring back bulk-action targets.
  const selectionKey = JSON.stringify([
    page,
    pageSize,
    projectId,
    environmentId,
    searchInput.trim(),
    status,
    sortBy,
    sortOrder,
  ])
  const [selection, setSelection] = useState<{ key: string; rows: RowSelectionState }>({
    key: selectionKey,
    rows: {},
  })
  if (selection.key !== selectionKey) setSelection({ key: selectionKey, rows: {} })
  const rowSelection = selection.key === selectionKey ? selection.rows : {}
  const setRowSelection: OnChangeFn<RowSelectionState> = (updater) =>
    setSelection({ key: selectionKey, rows: functionalUpdate(updater, rowSelection) })
  // The filters and the page live in the URL, so a filtered view can be shared and is restored on reload.
  const setFilters = (next: typeof filters | ((current: typeof filters) => typeof filters)) => {
    const nextFilters = functionalUpdate(next, filters)
    // A search still being typed is committed by the debounce, with the first page; other changes keep the URL one.
    const searchChanged = nextFilters.search !== searchInput
    if (searchChanged) setSearchInput(nextFilters.search)
    const nextSearch = searchChanged ? nextFilters.search.trim() : search
    const filtersChanged =
      nextSearch !== search ||
      nextFilters.projectId !== projectId ||
      nextFilters.environmentId !== environmentId ||
      nextFilters.status !== status ||
      nextFilters.pageSize !== pageSize
    if (!filtersChanged && nextFilters.page === page) return
    // Paging adds a history entry; a filter or page size change replaces it.
    navigate({
      search: (prev) => ({
        ...prev,
        page: nextFilters.page,
        pageSize: nextFilters.pageSize === pageSize ? prev.pageSize : nextFilters.pageSize,
        search: nextSearch || undefined,
        projectId: nextFilters.projectId || undefined,
        environmentId: nextFilters.environmentId || undefined,
        status: nextFilters.status || undefined,
      }),
      replace: filtersChanged,
    })
  }
  // Typing waits for a pause before the search reaches the URL, and starts again from the first page. A debounced
  // value behind the input is not a pause: it is what the URL had before a change such as browser history.
  const typedSearch = searchInput.trim()
  useEffect(() => {
    if (debouncedSearch !== typedSearch || debouncedSearch === search) return
    navigate({ search: (prev) => ({ ...prev, page: 1, search: debouncedSearch || undefined }), replace: true })
  }, [debouncedSearch, typedSearch, search, navigate])
  const { data: projects = [] } = useQuery(queries.projects.list({ organizationId }))
  const { data: environments = [] } = useQuery({
    ...queries.environments.list({ projectId: filters.projectId }),
    enabled: Boolean(filters.projectId),
  })
  // The list and its DNS checks select the same page of domains.
  const listFilters = {
    organizationId,
    projectId: filters.projectId || undefined,
    environmentId: filters.environmentId || undefined,
    search: search || undefined,
    page: filters.page,
    pageSize: filters.pageSize,
    // Always sent: without it, the API keeps its legacy order.
    sortBy,
    sortOrder,
  }
  const { data, isLoading, isFetching, isPreviousData, isError, refetch } = useQuery({
    ...queries.customDomains.organizationList(listFilters),
    keepPreviousData: true,
  })
  const pageDomains = useMemo(() => data?.results ?? [], [data])
  // Rows of another search, page or filter are not shown as results while the new ones load, or while the search
  // waits for typing to pause. A background refresh of the same results keeps them.
  const isLoadingResults = isLoading || isPreviousData || searchInput.trim() !== search
  // Non-blocking: the checks start with the list, so rows render right away and their status cells show a loading badge
  // until the checks arrive. Once the list of these filters is known to be empty or to have failed, there is nothing to
  // check: refreshes and re-checks are skipped.
  const hasNoDomainsToCheck = (isError && !data) || (Boolean(data) && !isPreviousData && !data?.results.length)
  const {
    getStatus: getDnsStatus,
    isChecking: isCheckingDns,
    isCheckingDomain,
    refreshFailed: dnsRefreshFailed,
    recheck,
    checkDomain,
  } = useOrganizationDomainDnsStatuses(listFilters, { enabled: !hasNoDomainsToCheck })
  // Every check of the page shows its statuses loading in the cells, hides the counts until they are known, and the
  // status filter waits for them. A domain checked on its own only shows loading in its cell: the counts and the filter
  // keep its last status.
  const getStatus = (domain: OrganizationCustomDomainResponse) => getDnsStatus(domain)?.status
  // `undefined` while the checks load: domains without a status are left out of status facets and filters.
  const statusCounts = pageDomains.some((domain) => !getStatus(domain))
    ? undefined
    : pageDomains.reduce((counts, domain) => {
        const status = getStatus(domain) as DomainDnsStatus
        return counts.set(status, (counts.get(status) ?? 0) + 1)
      }, new Map<DomainDnsStatus, number>())
  const visibleDomains = filters.status
    ? pageDomains.filter((domain) => getStatus(domain) === filters.status)
    : pageDomains
  // A status filter can only tell which rows match once the checks are back, which is not an empty result.
  const isWaitingForStatusFilter = Boolean(filters.status) && pageDomains.length > 0 && !statusCounts
  const statusFacets = new Map(
    DOMAIN_DNS_STATUSES.filter((status) => statusCounts?.has(status)).map((status) => [
      status as string,
      statusCounts?.get(status) ?? 0,
    ])
  )
  // Not memoized: the status facets change with every DNS check result.
  const columns: ColumnDef<OrganizationCustomDomainResponse>[] = [
    { id: 'domain', header: 'Domain', accessorFn: (domain) => domain.domain, enableColumnFilter: false },
    {
      id: 'status',
      header: 'Status',
      accessorFn: (domain) => getStatus(domain) ?? null,
      enableSorting: false,
      meta: {
        facetedValues: statusFacets,
        customFacetEntry: ({ value }: { value: DomainDnsStatus }) => (
          <span className="min-w-0 truncate text-sm font-medium">{DOMAIN_DNS_STATUS_DISPLAY[value].label}</span>
        ),
        customFilterValue: ({ filterValue }: { filterValue: string[] }) =>
          DOMAIN_DNS_STATUS_DISPLAY[filterValue[0] as DomainDnsStatus]?.label,
      },
    },
    ...[
      { id: 'projectId', header: 'Project', options: projects },
      { id: 'environmentId', header: 'Environment', options: environments },
    ].map(({ id, header, options }) => ({
      id,
      header,
      accessorFn: (domain: OrganizationCustomDomainResponse) =>
        id === 'projectId' ? domain.project.id : domain.environment_id,
      meta: {
        // Listed by name: the facets are keyed by id.
        facetedValues: new Map(
          [...options].sort((a, b) => a.name.localeCompare(b.name)).map(({ id }) => [id, 1] as const)
        ),
        customFacetEntry: ({ value }: { value: string }) => (
          <span className="min-w-0 truncate text-sm font-medium">
            {options.find((option) => option.id === value)?.name}
          </span>
        ),
        customFilterValue: ({ filterValue }: { filterValue: string[] }) => (
          <Truncate text={options.find((option) => option.id === filterValue[0])?.name ?? ''} truncateLimit={12} />
        ),
      },
    })),
    { id: 'routes', header: 'Routes', enableColumnFilter: false, enableSorting: false },
    { id: 'actions', header: 'Actions', enableColumnFilter: false, enableSorting: false },
  ]
  const columnFilters: ColumnFiltersState = [
    ...(filters.status ? [{ id: 'status', value: [filters.status] }] : []),
    ...(filters.projectId ? [{ id: 'projectId', value: [filters.projectId] }] : []),
    ...(filters.environmentId ? [{ id: 'environmentId', value: [filters.environmentId] }] : []),
  ]
  const sorting: SortingState = [{ id: COLUMN_BY_SORT[sortBy], desc: sortOrder === 'DESC' }]
  // The sort lives in the URL, left out when it is the default. Another order starts again from the first page.
  const onSortingChange: OnChangeFn<SortingState> = (updater) => {
    const [next] = functionalUpdate(updater, sorting)
    if (!next) return
    const nextSortBy = SORT_BY_COLUMN[next.id as keyof typeof SORT_BY_COLUMN]
    const nextSortOrder: SortOrder = next.desc ? 'DESC' : 'ASC'
    if (!nextSortBy || (nextSortBy === sortBy && nextSortOrder === sortOrder)) return
    navigate({
      search: (prev) => ({
        ...prev,
        page: 1,
        sortBy: nextSortBy === DEFAULT_SORT_BY ? undefined : nextSortBy,
        sortOrder: nextSortOrder === DEFAULT_SORT_ORDER ? undefined : nextSortOrder,
      }),
      replace: true,
    })
  }
  const table = useReactTable({
    data: visibleDomains,
    columns,
    state: { columnFilters, rowSelection, sorting },
    onSortingChange,
    manualSorting: true,
    // One column at a time, ascending then descending: the list always has an order.
    enableSortingRemoval: false,
    enableMultiSort: false,
    sortDescFirst: false,
    onRowSelectionChange: setRowSelection,
    enableRowSelection: (row) => getDomainTargets(row.original).length > 0,
    onColumnFiltersChange: (updater) => {
      const nextFilters = functionalUpdate(updater, columnFilters)
      const projectId = (nextFilters.find(({ id }) => id === 'projectId')?.value as string[] | undefined)?.[0] ?? ''
      const environmentId =
        (nextFilters.find(({ id }) => id === 'environmentId')?.value as string[] | undefined)?.[0] ?? ''
      const status = ((nextFilters.find(({ id }) => id === 'status')?.value as string[] | undefined)?.[0] ?? '') as
        | DomainDnsStatus
        | ''
      setFilters((current) => {
        const nextEnvironmentId = projectId === current.projectId ? environmentId : ''
        const serverFiltersChanged = projectId !== current.projectId || nextEnvironmentId !== current.environmentId
        return {
          ...current,
          projectId,
          environmentId: nextEnvironmentId,
          status,
          page: serverFiltersChanged ? 1 : current.page,
        }
      })
    },
    getRowId: getDomainSelectionKey,
    manualFiltering: true,
    manualPagination: true,
    getCoreRowModel: getCoreRowModel(),
  })
  return (
    <div className="container mx-auto mt-6 pb-28">
      <Section className="gap-8">
        <div className="flex items-center justify-between border-b border-neutral pb-6">
          <Heading>Domains</Heading>
          <Button
            size="md"
            onClick={() =>
              openModal({ content: <OrganizationDomainCreateModal onClose={closeModal} />, options: { width: 560 } })
            }
          >
            <Icon iconName="circle-plus" iconStyle="regular" />
            New domain
          </Button>
        </div>
        <div className="space-y-4" aria-busy={isFetching}>
          {/* A failed refresh keeps the rows it had: only a page, search or filter that never loaded is lost. */}
          {isError && data ? (
            <Callout.Root color="red" className="items-center" role="alert">
              <Callout.Icon>
                <Icon iconName="circle-exclamation" />
              </Callout.Icon>
              <Callout.Text>The domains could not be refreshed and may be out of date.</Callout.Text>
              <Button
                type="button"
                size="sm"
                variant="outline"
                color="neutral"
                className="shrink-0"
                disabled={isFetching}
                loading={isFetching}
                onClick={() => refetch()}
              >
                Retry
              </Button>
            </Callout.Root>
          ) : null}
          {/* A failed re-check keeps the statuses it had, like a failed refresh of the domains. */}
          {dnsRefreshFailed && pageDomains.length ? (
            <Callout.Root color="red" className="items-center" role="alert">
              <Callout.Icon>
                <Icon iconName="circle-exclamation" />
              </Callout.Icon>
              <Callout.Text>The DNS statuses could not be refreshed and may be out of date.</Callout.Text>
              <Button
                type="button"
                size="sm"
                variant="outline"
                color="neutral"
                className="shrink-0"
                disabled={isCheckingDns}
                loading={isCheckingDns}
                onClick={() => recheck()}
              >
                Retry
              </Button>
            </Callout.Root>
          ) : null}
          <div className="flex flex-col">
            {/* Back layer: the toolbar, whose bottom edge the table's rounded top overlaps. On narrow screens the
                search wraps below the counts instead of squeezing them. */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-lg border-x border-t border-neutral bg-surface-neutral-subtle px-4 pb-5 pt-3">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <OrganizationDomainStatusSummary
                  counts={statusCounts}
                  status={filters.status}
                  onStatusChange={(status) => setFilters({ ...filters, status })}
                />
              </div>
              <TableFilterSearch
                aria-label="Search domains"
                placeholder="Search…"
                className="h-8"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
              />
            </div>
            <div className="relative -mt-2 overflow-hidden rounded-lg border border-neutral bg-surface-neutral">
              <Table.Root className="w-full min-w-[1240px] table-fixed" containerClassName="rounded-none border-0">
                <colgroup>
                  <col className="w-[30%]" />
                  <col className="w-[140px]" />
                  <col className="w-[200px]" />
                  <col className="w-[200px]" />
                  <col />
                  <col className="w-[118px]" />
                </colgroup>
                {/* The table's dividers start after the colgroup, so they would draw a line above the header, against
                    the frame's top border. */}
                <Table.Header className="!border-t-0">
                  {table.getHeaderGroups().map((headerGroup) => (
                    <Table.Row key={headerGroup.id} className="text-xs">
                      {headerGroup.headers.map((header) => (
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
                          className="group border-r font-medium text-neutral-subtle last:border-r-0"
                        >
                          {header.column.id === 'domain' ? (
                            <div className="flex items-center gap-3">
                              <Checkbox
                                aria-label="Select all domains on this page"
                                className="h-3.5 w-3.5"
                                checked={
                                  table.getIsAllPageRowsSelected()
                                    ? true
                                    : table.getIsSomePageRowsSelected()
                                      ? 'indeterminate'
                                      : false
                                }
                                disabled={isFetching || !table.getRowModel().rows.some((row) => row.getCanSelect())}
                                onCheckedChange={(checked) => table.toggleAllPageRowsSelected(checked === true)}
                              />
                              {/* Next to the checkbox, not around it: selecting all must not change the order. */}
                              <button
                                type="button"
                                className="flex cursor-pointer select-none items-center gap-1"
                                onClick={header.column.getToggleSortingHandler()}
                              >
                                Domain
                                <SortIcon column={header.column} />
                              </button>
                            </div>
                          ) : header.column.getCanFilter() ? (
                            <div className="flex items-center gap-1">
                              <TableFilter
                                column={header.column}
                                multiple={false}
                                // Nothing to choose: no project yet, or no DNS status known on this page, including
                                // while the checks run. An active filter can still be cleared.
                                disabled={
                                  (header.column.id === 'environmentId' && !filters.projectId) ||
                                  (header.column.id === 'status' && statusFacets.size === 0)
                                }
                              />
                              {/* The filter owns the header label, so sorting gets its own button beside it. */}
                              {header.column.getCanSort() ? (
                                <button
                                  type="button"
                                  aria-label={`Sort by ${header.column.columnDef.header?.toString()}`}
                                  className="flex h-7 cursor-pointer select-none items-center px-1"
                                  onClick={header.column.getToggleSortingHandler()}
                                >
                                  <SortIcon column={header.column} />
                                </button>
                              ) : null}
                            </div>
                          ) : (
                            flexRender(header.column.columnDef.header, header.getContext())
                          )}
                        </Table.ColumnHeaderCell>
                      ))}
                    </Table.Row>
                  ))}
                </Table.Header>
                <Table.Body>
                  {isError && !data ? (
                    <Table.Row>
                      <Table.Cell colSpan={6} className="py-8 text-center">
                        <p className="mb-3 text-sm text-neutral-subtle">Unable to load domains.</p>
                        <Button variant="outline" color="neutral" onClick={() => refetch()}>
                          Retry
                        </Button>
                      </Table.Cell>
                    </Table.Row>
                  ) : isLoadingResults || isWaitingForStatusFilter ? (
                    <OrganizationDomainsSkeletonRows />
                  ) : !visibleDomains.length ? (
                    <Table.Row>
                      <Table.Cell colSpan={6} className="py-8 text-center text-sm text-neutral-subtle">
                        {getEmptyMessage({
                          status: pageDomains.length ? filters.status : '',
                          filtered: Boolean(search || projectId),
                          page: filters.page,
                        })}
                      </Table.Cell>
                    </Table.Row>
                  ) : (
                    table
                      .getRowModel()
                      .rows.map((row) => (
                        <OrganizationDomainRow
                          key={row.id}
                          domain={row.original}
                          selected={row.getIsSelected()}
                          selectionDisabled={isFetching || !row.getCanSelect()}
                          dnsStatus={getDnsStatus(row.original)}
                          dnsChecking={isCheckingDomain(row.original)}
                          onCheckDns={() => checkDomain(row.original)}
                          onSelectionChange={(selected) => row.toggleSelected(selected)}
                        />
                      ))
                  )}
                </Table.Body>
              </Table.Root>
            </div>
          </div>
          <Pagination
            pageSize={String(filters.pageSize)}
            previousDisabled={filters.page === 1 || isFetching}
            nextDisabled={isFetching || !data || filters.page * filters.pageSize >= data.total_count}
            onPrevious={() => setFilters({ ...filters, page: filters.page - 1 })}
            onNext={() => setFilters({ ...filters, page: filters.page + 1 })}
            onPageSizeChange={(nextPageSize) =>
              setFilters({ ...filters, pageSize: Number(nextPageSize) as typeof pageSize, page: 1 })
            }
          />
        </div>
      </Section>
      <OrganizationDomainActionBar
        domains={table.getSelectedRowModel().rows.map(({ original }) => original)}
        disabled={isFetching}
        onUnselect={() => table.resetRowSelection()}
        onDeleted={(keys) =>
          setRowSelection((current) =>
            Object.fromEntries(Object.entries(current).filter(([key]) => !keys.includes(key)))
          )
        }
      />
    </div>
  )
}
