import { useState } from 'react'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { Sidebar } from './sidebar'

let mockPathname = '/general'

jest.mock('@tanstack/react-router', () => {
  const React = jest.requireActual('react')
  return {
    ...jest.requireActual('@tanstack/react-router'),
    useRouterState: () => ({
      location: {
        pathname: mockPathname,
      },
    }),
    Link: React.forwardRef(
      (
        { children, to, ...props }: { children?: React.ReactNode; to?: string; [key: string]: unknown },
        ref: React.Ref<HTMLAnchorElement>
      ) => React.createElement('a', { ref, href: to, ...props }, children)
    ),
  }
})

describe('Sidebar', () => {
  beforeEach(() => {
    mockPathname = '/general'
  })

  it('should render successfully', () => {
    const { baseElement } = renderWithProviders(
      <Sidebar.Root>
        <Sidebar.Item to="/general">General</Sidebar.Item>
      </Sidebar.Root>
    )
    expect(baseElement).toBeTruthy()
  })

  it('closes the mobile disclosure and restores focus when the route changes', async () => {
    function TestSidebar() {
      const [currentPath, setCurrentPath] = useState('/general')
      mockPathname = currentPath

      return (
        <Sidebar.Root mobileLabel="Settings sections">
          <Sidebar.Item to="/general">General</Sidebar.Item>
          <Sidebar.Item
            to="/deployment"
            onClick={(event) => {
              event.preventDefault()
              setCurrentPath('/deployment')
            }}
          >
            Deployment
          </Sidebar.Item>
        </Sidebar.Root>
      )
    }

    const { userEvent } = renderWithProviders(<TestSidebar />)
    const toggle = () => screen.getByRole('button', { name: 'Settings sections' })

    expect(toggle()).toHaveAttribute('aria-expanded', 'false')

    await userEvent.click(toggle())

    expect(toggle()).toHaveAttribute('aria-expanded', 'true')
    const deployment = screen.getByRole('link', { name: 'Deployment' })
    expect(document.getElementById(toggle().getAttribute('aria-controls') ?? '')).toContainElement(deployment)
    await userEvent.tab()
    await userEvent.tab()
    expect(deployment).toHaveFocus()

    await userEvent.keyboard('{Enter}')

    expect(toggle()).toHaveAttribute('aria-expanded', 'false')
    expect(toggle()).toHaveFocus()
    expect(deployment).toHaveAttribute('aria-current', 'page')
  })

  it('should render item with icon', () => {
    renderWithProviders(
      <Sidebar.Root>
        <Sidebar.Item to="/general" icon="gear">
          General
        </Sidebar.Item>
      </Sidebar.Root>
    )

    expect(screen.getByText('General')).toBeInTheDocument()
  })

  it('should mark active item', () => {
    renderWithProviders(
      <Sidebar.Root>
        <Sidebar.Item to="/general">General</Sidebar.Item>
        <Sidebar.Item to="/deployment">Deployment</Sidebar.Item>
      </Sidebar.Root>
    )

    const generalItem = screen.getByText('General').closest('a')
    expect(generalItem).toHaveAttribute('data-active', 'true')
    expect(generalItem).toHaveAttribute('aria-current', 'page')
  })

  it('should render group with sub items', async () => {
    const { userEvent } = renderWithProviders(
      <Sidebar.Root>
        <Sidebar.Group title="Deployment" icon="gear">
          <Sidebar.SubItem to="/deployment-general">General</Sidebar.SubItem>
          <Sidebar.SubItem to="/deployment-dependencies">Dependencies</Sidebar.SubItem>
        </Sidebar.Group>
      </Sidebar.Root>
    )

    const trigger = screen.getByTestId('sidebar-group-trigger')
    expect(trigger).toBeInTheDocument()

    await userEvent.click(trigger)

    expect(screen.getByTestId('sidebar-group-content')).toBeVisible()
    expect(screen.getByText('General')).toBeInTheDocument()
    expect(screen.getByText('Dependencies')).toBeInTheDocument()
  })

  it('should auto-open group when child is active', () => {
    mockPathname = '/deployment-general'

    renderWithProviders(
      <Sidebar.Root>
        <Sidebar.Group title="Deployment" icon="gear">
          <Sidebar.SubItem to="/deployment-general">General</Sidebar.SubItem>
          <Sidebar.SubItem to="/deployment-dependencies">Dependencies</Sidebar.SubItem>
        </Sidebar.Group>
      </Sidebar.Root>
    )

    expect(screen.getByTestId('sidebar-group-content')).toBeVisible()
  })

  it('should render item with badge', () => {
    renderWithProviders(
      <Sidebar.Root>
        <Sidebar.Item to="/restrictions" badge="beta">
          Restrictions
        </Sidebar.Item>
      </Sidebar.Root>
    )

    const badge = screen.getByTestId('sidebar-badge')
    expect(badge).toBeInTheDocument()
    expect(badge).toHaveTextContent('beta')
  })

  it('should render sub item with badge', () => {
    renderWithProviders(
      <Sidebar.Root>
        <Sidebar.Group title="Deployment" icon="gear" defaultOpen>
          <Sidebar.SubItem to="/restrictions" badge="beta">
            Restrictions
          </Sidebar.SubItem>
        </Sidebar.Group>
      </Sidebar.Root>
    )

    const badge = screen.getByTestId('sidebar-badge')
    expect(badge).toBeInTheDocument()
    expect(badge).toHaveTextContent('beta')
  })

  it('should toggle group on click', async () => {
    const { userEvent } = renderWithProviders(
      <Sidebar.Root>
        <Sidebar.Group title="Deployment" icon="gear" defaultOpen>
          <Sidebar.SubItem to="/deployment-general">General</Sidebar.SubItem>
        </Sidebar.Group>
      </Sidebar.Root>
    )

    const trigger = screen.getByTestId('sidebar-group-trigger')
    const content = screen.getByTestId('sidebar-group-content')

    expect(content).toBeVisible()
    expect(trigger).toHaveAttribute('aria-controls', content.id)

    await userEvent.click(trigger)

    expect(content).not.toBeVisible()
    expect(trigger).toHaveAttribute('aria-controls', content.id)
    expect(screen.queryByRole('link', { name: 'General' })).not.toBeInTheDocument()
  })
})
