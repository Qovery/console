import { Provider as TooltipProvider } from '@radix-ui/react-tooltip'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { OrganizationOverview } from './organization-overview'

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: 'org-123' }),
}))
jest.mock('../hooks/use-organization/use-organization', () => () => ({ data: { name: 'Acme' } }))
jest.mock('./section-changelog/section-changelog', () => ({ SectionChangelog: () => null }))
jest.mock('./section-links/section-links', () => ({ SectionLinks: () => null }))
jest.mock('posthog-js', () => ({ capture: jest.fn() }))

it('keeps the same agent button available after copying and removing the checklist', async () => {
  const { userEvent, rerender } = renderWithProviders(
    <OrganizationOverview>
      <section>Getting started</section>
    </OrganizationOverview>,
    { wrapper: TooltipProvider }
  )
  expect(screen.getByText('Getting started')).toBeVisible()
  const button = screen.getByRole('button', { name: 'Onboard your agent' })
  await userEvent.click(button)
  expect(button).toBeVisible()
  expect(await navigator.clipboard.readText()).toContain('Qovery organization org-123')
  rerender(<OrganizationOverview />)
  expect(screen.queryByText('Getting started')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Onboard your agent' })).toBe(button)
  expect(button).toBeVisible()
})
