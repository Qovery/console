import { useQuery } from '@tanstack/react-query'
import {
  type BlueprintStackListDeployment,
  type BlueprintStackListItem,
  type Environment,
} from 'qovery-typescript-axios'
import { type ReactNode } from 'react'
import { mutations } from '@qovery/domains/services/data-access'
import { renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { queries } from '@qovery/state/util-queries'
import { StackActions, getStackDeleteWarning } from './service-list-stacks-actions'
import { groupServicesByStack } from './service-list-stacks-utils'

const mockCopyToClipboard = jest.fn()

jest.mock('@qovery/shared/util-hooks', () => ({
  ...jest.requireActual('@qovery/shared/util-hooks'),
  useCopyToClipboard: () => [undefined, mockCopyToClipboard],
}))

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  Link: ({
    children,
    to,
    params,
    ...props
  }: {
    children?: ReactNode
    to: string
    params: Record<string, string>
    [key: string]: unknown
  }) => (
    <a href={to.replace(/\$(\w+)/g, (_, name: string) => params[name])} {...props}>
      {children}
    </a>
  ),
}))

const environment = {
  id: 'env',
  organization: { id: 'org' },
  project: { id: 'project' },
  cluster_id: 'cluster',
} as Environment

const deployment = (overrides: Partial<BlueprintStackListDeployment> = {}): BlueprintStackListDeployment => ({
  id: 'stack-deployment',
  execution_id: 'env-42',
  status: 'RUNNING',
  phase: 'DEPLOYING_STAGES',
  failed_member: null,
  started_at: '2026-12-01T10:00:00Z',
  terminated_at: '2026-12-01T10:02:00Z',
  ...overrides,
})

const website = (overrides: Partial<BlueprintStackListItem> = {}): BlueprintStackListItem => ({
  id: 'website-id',
  name: 'Qovery Website',
  icon_uri: 'app://qovery-console/cloudfront',
  tag: 'AWS/static-frontend/default/1.0.0',
  members: [
    {
      stage: 'storage',
      service_type: 'TERRAFORM',
      service_id: 'bucket-id',
      blueprint_id: 'bucket-blueprint',
      tag: null,
      status: 'DEPLOYED',
    },
    {
      stage: 'cdn',
      service_type: 'TERRAFORM',
      service_id: null,
      blueprint_id: 'cdn-blueprint',
      tag: null,
      status: null,
    },
    { stage: 'site', service_type: 'PUBLISHER', service_id: null, blueprint_id: null, tag: null, status: null },
  ],
  latest_deployment: deployment(),
  site: { url: 'https://d111111abcdef8.cloudfront.net', source: null },
  ...overrides,
})

const groupOf = (stack: BlueprintStackListItem) =>
  groupServicesByStack([{ id: 'bucket-id', name: 'qovery-website-bucket' }], [stack]).stacks[0]

const renderStackActions = (stack: BlueprintStackListItem) =>
  renderWithProviders(<StackActions group={groupOf(stack)} environment={environment} />)

describe('StackActions', () => {
  beforeEach(() => {
    jest.spyOn(mutations, 'deployBlueprint').mockResolvedValue({ deployment_id: 'next', execution_id: 'request-id' })
    jest.spyOn(mutations, 'deleteBlueprint').mockResolvedValue(undefined)
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('redeploys a running stack', async () => {
    const { userEvent } = renderStackActions(website())

    await userEvent.click(screen.getByRole('button', { name: 'Manage deployment' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Redeploy' }))

    expect(mutations.deployBlueprint).toHaveBeenCalledWith({ blueprintId: 'website-id' })
  })

  it.each([
    ['failed', deployment({ status: 'FAILED', failed_member: 'cdn' })],
    ['never deployed', null],
  ])('deploys a stack that %s', async (_, latestDeployment) => {
    const { userEvent } = renderStackActions(website({ latest_deployment: latestDeployment }))

    await userEvent.click(screen.getByRole('button', { name: 'Manage deployment' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Deploy' }))

    expect(mutations.deployBlueprint).toHaveBeenCalledWith({ blueprintId: 'website-id' })
  })

  it.each([
    ['Redeploy', 'services'],
    ['Redeploy', 'stacks'],
    ['Delete', 'services'],
    ['Delete', 'stacks'],
  ])('locks both actions after %s while the %s list is still refreshing', async (action, slowList) => {
    let finishRefresh!: () => void
    const refresh = new Promise<never[]>((resolve) => {
      finishRefresh = () => resolve([])
    })
    const readServices = jest.fn(async () => (slowList === 'services' ? refresh : []))
    const readStacks = jest.fn(async () => (slowList === 'stacks' ? refresh : []))

    function StackWithLists() {
      const options = { initialData: [], staleTime: Infinity }
      useQuery({ ...options, queryKey: queries.services.list(environment.id).queryKey, queryFn: readServices })
      useQuery({ ...options, queryKey: queries.services.stacks(environment.id).queryKey, queryFn: readStacks })
      return <StackActions group={groupOf(website())} environment={environment} />
    }

    const { userEvent } = renderWithProviders(<StackWithLists />)

    await userEvent.click(
      screen.getByRole('button', { name: action === 'Delete' ? 'Other actions' : 'Manage deployment' })
    )
    await userEvent.click(screen.getByRole('menuitem', { name: action }))
    if (action === 'Delete') {
      await userEvent.type(screen.getByPlaceholderText('Type "delete" to confirm'), 'delete')
      await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))
      await userEvent.keyboard('{Escape}')
    }

    await waitFor(() => {
      expect(readServices).toHaveBeenCalled()
      expect(readStacks).toHaveBeenCalled()
    })
    expect(screen.getByRole('link', { name: 'Logs' })).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'Manage deployment' }))
    expect(screen.getByRole('menuitem', { name: 'Redeploy' })).toHaveAttribute('aria-disabled', 'true')
    await userEvent.keyboard('{Escape}')
    await userEvent.click(screen.getByRole('button', { name: 'Other actions' }))
    expect(screen.getByRole('menuitem', { name: 'Delete' })).toHaveAttribute('aria-disabled', 'true')

    finishRefresh()
    await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Delete' })).not.toHaveAttribute('aria-disabled'))
  })

  it.each(['CREATING_MEMBERS', 'DEPLOYING_STAGES', 'DELETING'] as const)(
    'keeps deploy and delete off while the stack runs %s',
    async (phase) => {
      const { userEvent } = renderStackActions(
        website({ latest_deployment: deployment({ status: 'DEPLOYING', phase }) })
      )

      await userEvent.click(screen.getByRole('button', { name: 'Manage deployment' }))
      const deploy = screen.getByRole('menuitem', { name: 'Deploy' })
      expect(deploy).toHaveAttribute('aria-disabled', 'true')
      await userEvent.hover(screen.getByText('Deploy'))
      expect(await screen.findByRole('tooltip')).toHaveTextContent('Available once the current operation ends')
      await userEvent.click(deploy)
      expect(mutations.deployBlueprint).not.toHaveBeenCalled()

      await userEvent.keyboard('{Escape}')
      await userEvent.click(screen.getByRole('button', { name: 'Other actions' }))
      expect(screen.getByRole('menuitem', { name: 'Delete' })).toHaveAttribute('aria-disabled', 'true')
    }
  )

  it('keeps delete on after a failed delete, so it can be retried', async () => {
    const { userEvent } = renderStackActions(
      website({ latest_deployment: deployment({ status: 'FAILED', phase: 'DELETING', failed_member: 'storage' }) })
    )

    await userEvent.click(screen.getByRole('button', { name: 'Other actions' }))

    expect(screen.getByRole('menuitem', { name: 'Delete' })).not.toHaveAttribute('aria-disabled')
  })

  it.each(['CREATING_MEMBERS', 'DEPLOYING_STAGES', 'DELETING'] as const)(
    'keeps Logs disabled between the action menus while %s only has a member or request ID',
    async (phase) => {
      const { userEvent } = renderStackActions(
        website({
          latest_deployment: deployment({
            status: 'DEPLOYING',
            phase,
            execution_id: '3718fa50-8eed-45bd-a95f-a5cf052959f9',
            terminated_at: null,
          }),
        })
      )

      expect(screen.queryByRole('link', { name: 'Logs' })).not.toBeInTheDocument()
      const logs = screen.getByRole('button', { name: 'Logs' })
      expect(logs).toBeDisabled()
      expect(screen.getAllByRole('button')).toEqual([
        screen.getByRole('button', { name: 'Manage deployment' }),
        logs,
        screen.getByRole('button', { name: 'Other actions' }),
      ])
      const trigger = screen.getByRole('group', { name: 'Logs' })
      await userEvent.hover(trigger)
      expect(await screen.findByRole('tooltip')).toHaveTextContent('Logs will be available when the operation starts')
      await userEvent.unhover(trigger)
      await userEvent.tab()
      await userEvent.tab()
      expect(trigger).toHaveFocus()
      expect(await screen.findByRole('tooltip')).toHaveTextContent('Logs will be available when the operation starts')
    }
  )

  it.each([
    ['deploying', deployment({ status: 'DEPLOYING', terminated_at: null })],
    ['deleting', deployment({ status: 'DEPLOYING', phase: 'DELETING', terminated_at: null })],
    ['running', deployment()],
  ] as const)('opens the environment logs when the stack is %s', (_, latestDeployment) => {
    renderStackActions(website({ latest_deployment: latestDeployment }))

    expect(screen.queryByRole('button', { name: 'Logs' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Logs' })).toHaveAttribute(
      'href',
      '/organization/org/project/project/environment/env/deployment/env-42'
    )
  })

  it.each([
    ['before the first deployment', null],
    [
      'after a failed deletion without an execution',
      deployment({ status: 'FAILED', phase: 'DELETING', execution_id: 'request-id' }),
    ],
  ] as const)('does not promise logs %s', async (_, latestDeployment) => {
    const { userEvent } = renderStackActions(website({ latest_deployment: latestDeployment }))

    expect(screen.queryByRole('link', { name: 'Logs' })).not.toBeInTheDocument()
    const logs = screen.getByRole('button', { name: 'Logs' })
    expect(logs).toBeDisabled()
    await userEvent.hover(screen.getByRole('group', { name: 'Logs' }))
    expect(await screen.findByRole('tooltip')).toHaveTextContent('No logs available')
  })

  it('copies the blueprint ID', async () => {
    const { userEvent } = renderStackActions(website())

    await userEvent.click(screen.getByRole('button', { name: 'Other actions' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Service metadata' }))
    await userEvent.keyboard('{ArrowRight}{End}')
    expect(screen.getByRole('menuitem', { name: /Blueprint ID/ })).toHaveFocus()
    await userEvent.keyboard('{Enter}')

    expect(mockCopyToClipboard).toHaveBeenCalledWith('website-id')
  })

  it('deletes a stack only once "delete" is typed', async () => {
    const { userEvent } = renderStackActions(website())

    await userEvent.click(screen.getByRole('button', { name: 'Other actions' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))

    expect(screen.getByText('Delete Qovery Website')).toBeInTheDocument()
    expect(
      screen.getByText('This will take your site offline and permanently delete its services and data.')
    ).toBeVisible()
    expect(screen.queryByText(/qovery-website-bucket/)).not.toBeInTheDocument()
    const confirm = screen.getByRole('button', { name: 'Confirm' })
    expect(confirm).toHaveClass('bg-surface-negative-solid')

    const input = screen.getByPlaceholderText('Type "delete" to confirm')
    await userEvent.type(input, 'Qovery Website')
    await userEvent.click(confirm)
    expect(await screen.findByText('Please confirm by entering "delete".')).toBeInTheDocument()
    expect(mutations.deleteBlueprint).not.toHaveBeenCalled()

    await userEvent.clear(input)
    await userEvent.type(input, 'delete')
    await userEvent.click(confirm)
    expect(mutations.deleteBlueprint).toHaveBeenCalledWith({ blueprintId: 'website-id' })
  })
})

describe('getStackDeleteWarning', () => {
  it.each([
    ['a site', website(), 'This will take your site offline and permanently delete its services and data.'],
    [
      'a site without a URL',
      website({ site: { url: null, source: null } }),
      'This will permanently delete your site, its services and their data.',
    ],
    [
      'no site',
      website({ site: null }),
      "This deletes qovery-website-bucket, cdn and their data. This can't be undone.",
    ],
    ['no part', website({ members: [], site: null }), "This can't be undone."],
  ])('describes the impact of deleting a stack with %s', (_, stack, warning) => {
    expect(getStackDeleteWarning(groupOf(stack))).toBe(warning)
  })
})
