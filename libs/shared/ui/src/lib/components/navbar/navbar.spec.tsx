import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { Navbar } from './navbar'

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
})
