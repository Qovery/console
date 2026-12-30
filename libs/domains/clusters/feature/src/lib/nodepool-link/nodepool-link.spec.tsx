import { act, renderWithRouter, screen } from '@qovery/shared/util-tests'
import { NodepoolLink } from './nodepool-link'

jest.unmock('@tanstack/react-router')

describe('NodepoolLink', () => {
  const longName = 'a'.repeat(63)

  it('links to the nodepool on the cluster overview', async () => {
    const { userEvent, router } = await renderWithRouter(
      <NodepoolLink organizationId="org-1" clusterId="cluster-1" nodepool="stable" />
    )

    const link = screen.getByRole('link', { name: 'stable' })
    expect(link).toHaveAttribute('href', '/organization/org-1/cluster/cluster-1/overview?nodepool=stable')

    await userEvent.click(link)
    await act(async () => {
      await router.latestLoadPromise
    })

    expect(router.state.location.pathname).toBe('/organization/org-1/cluster/cluster-1/overview')
    expect(router.state.location.search).toEqual({ nodepool: 'stable' })
  })

  it('truncates a long name and shows it in full in the tooltip', async () => {
    const { userEvent } = await renderWithRouter(
      <NodepoolLink organizationId="org-1" clusterId="cluster-1" nodepool={longName} />
    )

    const link = screen.getByRole('link', { name: longName })
    expect(link).toHaveClass('truncate', 'font-normal')

    await userEvent.hover(link)

    expect(await screen.findByRole('tooltip')).toHaveTextContent(longName)
  })

  it('takes the size of the table it sits in', async () => {
    await renderWithRouter(<NodepoolLink organizationId="org-1" clusterId="cluster-1" nodepool="stable" size="xs" />)

    expect(screen.getByRole('link', { name: 'stable' })).toHaveClass('text-xs')
  })

  it('does not trigger the row it sits in, by mouse or by keyboard', async () => {
    const onClick = jest.fn()
    const onKeyDown = jest.fn()
    const { userEvent } = await renderWithRouter(
      <div role="button" tabIndex={0} onClick={onClick} onKeyDown={onKeyDown}>
        <NodepoolLink organizationId="org-1" clusterId="cluster-1" nodepool="stable" />
      </div>
    )

    const link = screen.getByRole('link', { name: 'stable' })
    await userEvent.click(link)
    act(() => link.focus())
    await userEvent.keyboard('{Enter}')

    expect(onClick).not.toHaveBeenCalled()
    expect(onKeyDown).not.toHaveBeenCalled()
  })
})
