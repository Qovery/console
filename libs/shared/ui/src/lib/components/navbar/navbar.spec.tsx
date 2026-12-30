import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { Navbar } from './navbar'

// The global router mock draws `Link` as an anchor without `href`, which has no `link` role.
function routerLink(name: string) {
  return screen.getByText(name).closest('a')
}

describe('Navbar', () => {
  it('marks the active item as the current page for current callers', () => {
    renderWithProviders(
      <Navbar.Root activeId="deployments">
        <Navbar.Item id="projects" href="#projects">
          Projects
        </Navbar.Item>
        <Navbar.Item id="deployments" href="#deployments">
          Deployments
        </Navbar.Item>
      </Navbar.Root>
    )

    expect(screen.getByRole('link', { name: 'Deployments' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Projects' })).not.toHaveAttribute('aria-current')
  })

  it('lets a passed aria-current win on the active item, and only there', () => {
    renderWithProviders(
      <Navbar.Root activeId="security">
        <Navbar.Item id="networking" href="#networking" aria-current="location">
          Networking
        </Navbar.Item>
        <Navbar.Item id="security" href="#security" aria-current="location">
          Security
        </Navbar.Item>
      </Navbar.Root>
    )

    expect(screen.getByRole('link', { name: 'Security' })).toHaveAttribute('aria-current', 'location')
    expect(screen.getByRole('link', { name: 'Networking' })).not.toHaveAttribute('aria-current')
  })

  it('marks the active router link as the current page for current callers', () => {
    renderWithProviders(
      <Navbar.Root activeId="deployments">
        <Navbar.Item id="projects" to="/projects">
          Projects
        </Navbar.Item>
        <Navbar.Item id="deployments" to="/deployments">
          Deployments
        </Navbar.Item>
      </Navbar.Root>
    )

    expect(routerLink('Deployments')).toHaveAttribute('aria-current', 'page')
    expect(routerLink('Projects')).not.toHaveAttribute('aria-current')
  })

  it('lets a passed aria-current win on the active router link, and only there', () => {
    renderWithProviders(
      <Navbar.Root activeId="security">
        <Navbar.Item id="networking" to="/networking" aria-current="location">
          Networking
        </Navbar.Item>
        <Navbar.Item id="security" to="/security" aria-current="location">
          Security
        </Navbar.Item>
      </Navbar.Root>
    )

    expect(routerLink('Security')).toHaveAttribute('aria-current', 'location')
    expect(routerLink('Networking')).not.toHaveAttribute('aria-current')
  })
})
