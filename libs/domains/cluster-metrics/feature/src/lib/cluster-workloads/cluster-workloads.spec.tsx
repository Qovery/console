import { useCallback, useState } from 'react'
import { useCluster, useClusterMetrics, useServicesCluster } from '@qovery/domains/clusters/feature'
import { Section } from '@qovery/shared/ui'
import { act, renderWithRouter, screen, within } from '@qovery/shared/util-tests'
import { ClusterWorkloads } from './cluster-workloads'

jest.unmock('@tanstack/react-router')

jest.mock('@tanstack/react-query', () => ({
  ...jest.requireActual('@tanstack/react-query'),
  useQueries: () => [],
}))

jest.mock('@qovery/domains/clusters/feature', () => ({
  ...jest.requireActual('@qovery/domains/clusters/feature'),
  useCluster: jest.fn(),
  useClusterMetrics: jest.fn(),
  useServicesCluster: jest.fn(),
}))

const karpenterCluster = {
  features: [{ id: 'KARPENTER', value_object: { type: 'KARPENTER', value: { qovery_node_pools: {} } } }],
}
const clusterWithoutKarpenter = { features: [] }

const servicePod = (environment: string, service: string, cpu: number, memory: number) => ({
  ...systemPod(`z-${environment}`, cpu, memory),
  qovery_service_info: {
    service_id: `${service}-id`,
    service_name: service,
    environment_id: `${environment}-id`,
    environment_name: environment,
    project_id: 'project-1',
    project_name: 'Project 1',
  },
})

const systemPod = (namespace: string, cpu: number, memory: number) => ({
  name: `${namespace}-pod`,
  namespace,
  status_phase: 'RUNNING',
  cpu_milli_request: cpu,
  memory_mib_request: memory,
  qovery_service_info: null,
})

const createNode = (nodepool: string | undefined, pods: unknown[]) => ({
  name: `node-${nodepool}`,
  labels: nodepool ? { 'karpenter.sh/nodepool': nodepool } : {},
  resources_capacity: { cpu_milli: 4000, memory_mib: 8192 },
  pods,
})

const nodes = [
  createNode('default', [servicePod('prod', 'api', 100, 200), systemPod('qovery', 30, 40)]),
  createNode('stable', [
    servicePod('prod', 'api', 100, 200),
    servicePod('prod', 'api', 100, 200),
    systemPod('kube-system', 50, 60),
    systemPod('kube-system', 50, 60),
  ]),
  createNode('gpu', [systemPod('kube-system', 10, 20)]),
  createNode('cronjob', [systemPod('kube-system', 10, 20)]),
  createNode(undefined, [servicePod('legacy', 'worker', 70, 80), systemPod('bootstrap', 20, 10)]),
]
const unlabelledNodes = nodes.map((node) => ({ ...node, labels: {} }))

// Every row type once all rows are expanded: environments, their services, the system row and its namespaces
const expandedRows = [
  { row: 'prod', pods: '3', cpu: /^300 mCPU/, memory: /^600 MiB/, nodepool: 'stable+1' },
  { row: 'api', pods: '3', cpu: /^300 mCPU/, memory: /^600 MiB/, nodepool: 'stable+1' },
  { row: 'legacy', pods: '1', cpu: /^70 mCPU/, memory: /^80 MiB/, nodepool: '' },
  { row: 'worker', pods: '1', cpu: /^70 mCPU/, memory: /^80 MiB/, nodepool: '' },
  { row: 'Cluster system', pods: '6', cpu: /^170 mCPU/, memory: /^210 MiB/, nodepool: 'stable+3' },
  { row: 'kube-system', pods: '4', cpu: /^120 mCPU/, memory: /^160 MiB/, nodepool: 'stable+2' },
  { row: 'qovery', pods: '1', cpu: /^30 mCPU/, memory: /^40 MiB/, nodepool: 'default' },
  { row: 'bootstrap', pods: '1', cpu: /^20 mCPU/, memory: /^10 MiB/, nodepool: '' },
]

const stableRows = [
  { row: 'prod', pods: '2', cpu: /^200 mCPU 5%/, memory: /^400 MiB 5%/, nodepool: 'stable' },
  { row: 'api', pods: '2', cpu: /^200 mCPU 5%/, memory: /^400 MiB 5%/, nodepool: 'stable' },
  { row: 'Cluster system', pods: '2', cpu: /^100 mCPU 3%/, memory: /^120 MiB 1%/, nodepool: 'stable' },
  { row: 'kube-system', pods: '2', cpu: /^100 mCPU 3%/, memory: /^120 MiB 1%/, nodepool: 'stable' },
]

const headersWithNodepool = ['Environment', 'Namespace', 'Nodepool', 'Pods', 'CPU allocated', 'Memory allocated']

const gridTemplate = (row: HTMLElement) => row.className.match(/grid-cols-\[(\S+)\]/)?.[1]

const mockPage = (cluster: unknown, clusterNodes: unknown[], nodePools: string[] = []) => {
  ;(useCluster as jest.Mock).mockReturnValue({ data: cluster })
  ;(useClusterMetrics as jest.Mock).mockReturnValue({
    data: { node_pools: nodePools.map((name) => ({ name })), nodes: clusterNodes },
  })
  ;(useServicesCluster as jest.Mock).mockReturnValue({ data: [] })
}

const onNodepoolChange = jest.fn()

// Holds the nodepool like the URL does in the app
function Page({ initialNodepool }: { initialNodepool?: string }) {
  const [nodepool, setNodepool] = useState(initialNodepool)
  const changeNodepool = useCallback((nextNodepool?: string) => {
    onNodepoolChange(nextNodepool)
    setNodepool(nextNodepool)
  }, [])

  return (
    <Section>
      <ClusterWorkloads
        organizationId="org-1"
        clusterId="cluster-1"
        nodepool={nodepool}
        onNodepoolChange={changeNodepool}
      />
    </Section>
  )
}

const renderPage = async (nodepool?: string) => {
  const page = await renderWithRouter(<Page initialNodepool={nodepool} />)
  const settle = () =>
    act(async () => {
      await page.router.latestLoadPromise
    })
  return { ...page, settle }
}

const renderExpandedPage = async (nodepool?: string) => {
  const page = await renderPage(nodepool)
  for (const button of screen.getAllByRole('button', { name: /^Expand / })) {
    await page.userEvent.click(button)
  }
  const [header, ...rows] = screen.getAllByRole('row')
  return { ...page, header, rows }
}

const expectRowsAlignedWithHeader = (
  header: HTMLElement,
  rows: HTMLElement[],
  expectedHeaders: string[],
  expectedRows = expandedRows
) => {
  const headers = within(header).getAllByRole('columnheader')
  expect(headers.map(({ textContent }) => textContent)).toEqual(expectedHeaders)
  expect(gridTemplate(header)?.split('_')).toHaveLength(expectedHeaders.length)
  expect(rows).toHaveLength(expectedRows.length)

  rows.forEach((row, index) => {
    const expected = expectedRows[index]
    const cells = within(row).getAllByRole('cell')
    const cellUnder = (name: string) => cells[expectedHeaders.indexOf(name)]

    expect(row).toHaveTextContent(expected.row)
    expect(cells).toHaveLength(expectedHeaders.length)
    expect(gridTemplate(row)).toBe(gridTemplate(header))
    expect(cellUnder('Pods')).toHaveTextContent(new RegExp(`^${expected.pods}$`))
    expect(cellUnder('CPU allocated')).toHaveTextContent(expected.cpu)
    expect(cellUnder('Memory allocated')).toHaveTextContent(expected.memory)
  })
}

describe('ClusterWorkloads', () => {
  beforeEach(() => mockPage(karpenterCluster, nodes))

  it('shows the nodepools of every row type between Namespace and Pods', async () => {
    const { header, rows } = await renderExpandedPage()

    expectRowsAlignedWithHeader(header, rows, headersWithNodepool)
    expect(rows.map((row) => within(row).getAllByRole('cell')[2].textContent)).toEqual(
      expandedRows.map(({ nodepool }) => nodepool)
    )
  })

  it.each([
    { reason: 'without Karpenter', cluster: clusterWithoutKarpenter, clusterNodes: nodes },
    { reason: 'when no node belongs to a nodepool', cluster: karpenterCluster, clusterNodes: unlabelledNodes },
    { reason: 'until the cluster is loaded', cluster: undefined, clusterNodes: nodes },
  ])('keeps the five columns $reason', async ({ cluster, clusterNodes }) => {
    mockPage(cluster, clusterNodes)
    const { header, rows } = await renderExpandedPage()

    expectRowsAlignedWithHeader(header, rows, ['Environment', 'Namespace', 'Pods', 'CPU allocated', 'Memory allocated'])
    expect(gridTemplate(header)).toBe('minmax(260px,1.6fr)_minmax(180px,1fr)_72px_minmax(200px,1fr)_minmax(200px,1fr)')
    expect(screen.queryByRole('link', { name: 'stable' })).not.toBeInTheDocument()
  })

  it('opens the main nodepool of an environment without expanding its row', async () => {
    const { userEvent, router, settle } = await renderPage()
    const row = screen.getByRole('row', { name: /prod/ })

    await userEvent.click(within(row).getByRole('link', { name: 'stable' }))
    await settle()

    expect(router.state.location.pathname).toBe('/organization/org-1/cluster/cluster-1/overview')
    expect(router.state.location.search).toEqual({ nodepool: 'stable' })
    expect(screen.getByRole('button', { name: 'Expand prod' })).toHaveAttribute('aria-expanded', 'false')
  })

  it('lists the other nodepools of the system row', async () => {
    const { userEvent } = await renderPage()

    await userEvent.click(screen.getByRole('button', { name: 'Show 3 more nodepools' }))

    const popover = await screen.findByRole('dialog', { name: 'Also running on:' })
    expect(
      within(popover)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'))
    ).toEqual(
      ['default', 'gpu', 'cronjob'].map((name) => `/organization/org-1/cluster/cluster-1/overview?nodepool=${name}`)
    )
    expect(popover).toHaveFocus()
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('shows the pod count of each other nodepool', async () => {
    mockPage(karpenterCluster, [
      createNode('stable', [
        systemPod('kube-system', 10, 20),
        systemPod('kube-system', 10, 20),
        systemPod('kube-system', 10, 20),
      ]),
      createNode('default', [systemPod('kube-system', 10, 20), systemPod('kube-system', 10, 20)]),
      createNode('gpu', [systemPod('kube-system', 10, 20)]),
    ])
    const { userEvent } = await renderPage()

    await userEvent.click(screen.getByRole('button', { name: 'Show 2 more nodepools' }))

    const items = within(await screen.findByRole('dialog')).getAllByRole('listitem')
    expect(items.map(({ textContent }) => textContent)).toEqual(['default2 pods', 'gpu1 pod'])
    expect(within(items[0]).getByText('2 pods')).toHaveClass('text-neutral-subtle')
  })

  it('opens the other nodepools without expanding the environment row', async () => {
    const { userEvent } = await renderPage()
    const row = screen.getByRole('row', { name: /prod/ })
    const expandButton = screen.getByRole('button', { name: 'Expand prod' })

    await userEvent.click(within(row).getByRole('button', { name: 'Show 1 more nodepool' }))
    expect(expandButton).toHaveAttribute('aria-expanded', 'false')

    await userEvent.click(await screen.findByText('Also running on:'))
    expect(expandButton).toHaveAttribute('aria-expanded', 'false')
  })

  it('opens the other nodepools of a service without opening the service, by mouse or by keyboard', async () => {
    const { userEvent, router, settle } = await renderPage()
    await userEvent.click(screen.getByRole('button', { name: 'Expand prod' }))
    const trigger = within(screen.getByRole('row', { name: /api/ })).getByRole('button', {
      name: 'Show 1 more nodepool',
    })

    await userEvent.click(trigger)
    await userEvent.click(await screen.findByText('Also running on:'))
    await userEvent.keyboard('{Escape}')
    act(() => trigger.focus())
    await userEvent.keyboard('{Enter}')
    await settle()
    expect(router.state.location.pathname).toBe('/')

    const popover = await screen.findByRole('dialog')
    act(() => within(popover).getByRole('link', { name: 'default' }).focus())
    await userEvent.keyboard('{Enter}')
    await settle()
    expect(router.state.location.pathname).toBe('/organization/org-1/cluster/cluster-1/overview')
    expect(router.state.location.search).toEqual({ nodepool: 'default' })
  })

  it('truncates a 63-character nodepool name and keeps "+n" visible', async () => {
    const longName = 'a'.repeat(63)
    mockPage(karpenterCluster, [
      createNode(longName, [systemPod('kube-system', 10, 20), systemPod('kube-system', 10, 20)]),
      createNode('stable', [systemPod('kube-system', 10, 20)]),
    ])
    await renderPage()

    const link = screen.getByRole('link', { name: longName })
    expect(link).toHaveClass('truncate', 'min-w-0')
    expect(link.closest('td')).toHaveClass('min-w-0')
    expect(screen.getByRole('button', { name: 'Show 1 more nodepool' })).toHaveClass(
      'shrink-0',
      'h-5',
      'text-sm',
      'font-normal'
    )
  })

  describe('nodepool filter', () => {
    const nodepoolSelect = () => screen.getByRole('combobox', { name: 'Nodepool' })
    const nodepoolUsageLine =
      'CPU and memory: pod requests on this nodepool, against the capacity of its current nodes.'

    it('lists the nodepools of the cluster, the ones without nodes included', async () => {
      mockPage(karpenterCluster, nodes, ['team-a', 'qovery-default-public', 'stable'])
      await renderPage()

      expect(nodepoolSelect()).toHaveDisplayValue('All nodepools')
      expect(
        within(nodepoolSelect())
          .getAllByRole('option')
          .map(({ textContent }) => textContent)
      ).toEqual(['All nodepools', 'default', 'stable', 'gpu', 'cronjob', 'qovery-default-public', 'team-a'])
    })

    it('computes the bars on the selected nodepool, and on the cluster again with "All nodepools"', async () => {
      const { userEvent } = await renderPage()
      expect(screen.getByRole('group', { name: 'CPU: 540 mCPU allocated out of 20 vCPU' })).toBeInTheDocument()
      expect(screen.getByRole('group', { name: 'Memory: 890 MiB allocated out of 40 GiB' })).toBeInTheDocument()
      expect(screen.getByRole('img', { name: 'Cluster system: 210 MiB, 0.5% of cluster' })).toBeInTheDocument()
      expect(screen.queryByText(nodepoolUsageLine)).not.toBeInTheDocument()

      await userEvent.selectOptions(nodepoolSelect(), 'stable')

      expect(onNodepoolChange).toHaveBeenLastCalledWith('stable')
      expect(screen.getByRole('group', { name: 'CPU: 300 mCPU allocated out of 4 vCPU' })).toBeInTheDocument()
      expect(screen.getByRole('group', { name: 'Memory: 520 MiB allocated out of 8 GiB' })).toBeInTheDocument()
      expect(screen.getByRole('img', { name: 'Cluster system: 100 mCPU, 2.5% of nodepool' })).toBeInTheDocument()
      expect(screen.queryByRole('row', { name: /legacy/ })).not.toBeInTheDocument()
      expect(screen.getByText(nodepoolUsageLine)).toBeInTheDocument()

      await userEvent.selectOptions(nodepoolSelect(), 'All nodepools')

      expect(onNodepoolChange).toHaveBeenLastCalledWith(undefined)
      expect(screen.getByRole('group', { name: 'CPU: 540 mCPU allocated out of 20 vCPU' })).toBeInTheDocument()
      expect(screen.queryByText(nodepoolUsageLine)).not.toBeInTheDocument()
      expect(screen.getByRole('row', { name: /legacy/ })).toBeInTheDocument()
    })

    it('keeps the column and the grid, every row showing the selected nodepool alone', async () => {
      const { header, rows } = await renderExpandedPage('stable')

      expect(nodepoolSelect()).toHaveDisplayValue('stable')
      expectRowsAlignedWithHeader(header, rows, headersWithNodepool, stableRows)
      expect(gridTemplate(header)).toBe(
        'minmax(260px,1.6fr)_minmax(180px,1fr)_minmax(180px,1fr)_72px_minmax(200px,1fr)_minmax(200px,1fr)'
      )
      expect(rows.map((row) => within(row).getAllByRole('cell')[2].textContent)).toEqual(
        stableRows.map(({ nodepool }) => nodepool)
      )
    })

    it('does not dim the bars for a highlighted environment the filter hides', async () => {
      Element.prototype.scrollIntoView = jest.fn()
      const { userEvent } = await renderPage()
      await userEvent.click(screen.getByRole('button', { name: /^prod: 300 mCPU/ }))
      await userEvent.unhover(screen.getByRole('button', { name: /^prod: 300 mCPU/ }))
      expect(screen.getByRole('img', { name: /^Cluster system: 170 mCPU/ })).toHaveClass('opacity-30')

      await userEvent.selectOptions(nodepoolSelect(), 'gpu')

      expect(screen.getByRole('img', { name: /^Cluster system: 10 mCPU/ })).not.toHaveClass('opacity-30')
    })

    it('says that a nodepool scaled to zero has no nodes', async () => {
      mockPage(karpenterCluster, nodes, ['team-a'])
      const { container } = await renderPage('team-a')

      expect(nodepoolSelect()).toHaveDisplayValue('team-a')
      expect(screen.getByText('No nodes are running in this nodepool')).toBeInTheDocument()
      expect(screen.queryByText('No workloads on this nodepool')).not.toBeInTheDocument()
      expect(screen.queryByRole('group')).not.toBeInTheDocument()
      expect(screen.queryByRole('table')).not.toBeInTheDocument()
      expect(container).not.toHaveTextContent(/NaN|\b0 \w+ \/ 0/)
    })

    it('shows an empty state for a nodepool whose nodes run no workloads', async () => {
      mockPage(karpenterCluster, [...nodes, createNode('team-a', [])])
      const { container } = await renderPage('team-a')

      expect(screen.getByText('No workloads on this nodepool')).toBeInTheDocument()
      expect(screen.getByRole('group', { name: 'CPU: 0 mCPU allocated out of 4 vCPU' })).toBeInTheDocument()
      expect(screen.queryByRole('table')).not.toBeInTheDocument()
      expect(container).not.toHaveTextContent('NaN')
    })

    it('goes back to all nodepools when the requested one does not exist', async () => {
      await renderPage('unknown')

      expect(onNodepoolChange).toHaveBeenCalledTimes(1)
      expect(onNodepoolChange).toHaveBeenCalledWith(undefined)
      expect(nodepoolSelect()).toHaveDisplayValue('All nodepools')
      expect(screen.getByRole('group', { name: 'CPU: 540 mCPU allocated out of 20 vCPU' })).toBeInTheDocument()
    })

    it.each([
      { reason: 'without Karpenter', cluster: clusterWithoutKarpenter, clusterNodes: nodes },
      { reason: 'when no node belongs to a nodepool', cluster: karpenterCluster, clusterNodes: unlabelledNodes },
    ])('ignores the requested nodepool $reason', async ({ cluster, clusterNodes }) => {
      mockPage(cluster, clusterNodes, ['stable'])
      await renderPage('stable')

      expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
      expect(onNodepoolChange).not.toHaveBeenCalled()
      expect(screen.getByRole('group', { name: 'CPU: 540 mCPU allocated out of 20 vCPU' })).toBeInTheDocument()
      expect(screen.queryByText(nodepoolUsageLine)).not.toBeInTheDocument()
    })

    it.each([
      { state: 'loading', metrics: undefined },
      { state: 'unavailable', metrics: 'NotFound' },
    ])('keeps the requested nodepool and shows no select while the metrics are $state', async ({ metrics }) => {
      ;(useClusterMetrics as jest.Mock).mockReturnValue({ data: metrics })
      await renderPage('stable')

      expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
      expect(onNodepoolChange).not.toHaveBeenCalled()
    })
  })
})
