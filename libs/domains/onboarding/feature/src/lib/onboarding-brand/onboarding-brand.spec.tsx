import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { OnboardingBrand } from './onboarding-brand'

describe('OnboardingBrand', () => {
  it('renders the logo without a home link on the profile step', () => {
    renderWithProviders(<OnboardingBrand linkHome={false} />)

    expect(screen.getByRole('img', { name: 'Qovery' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Qovery home' })).not.toBeInTheDocument()
  })

  it('links the logo home once an organization exists', () => {
    renderWithProviders(<OnboardingBrand linkHome />)

    expect(screen.getByLabelText('Qovery home')).toHaveAttribute('to', '/')
    expect(screen.queryByRole('img', { name: 'Qovery' })).not.toBeInTheDocument()
  })
})
