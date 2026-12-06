import { useNavigate } from '@tanstack/react-router'
import posthog from 'posthog-js'
import { PlanEnum } from 'qovery-typescript-axios'
import { createContext, useContext, useState } from 'react'
import {
  useCreateOrganization,
  useEditOrganization,
  useOrganization,
  useOrganizations,
} from '@qovery/domains/organizations/feature'
import { useCreateProject } from '@qovery/domains/projects/feature'
import { useCreateUserSignUp, useUserSignUp } from '@qovery/domains/users-sign-up/feature'
import { useAuth } from '@qovery/shared/auth'
import { toast, toastError } from '@qovery/shared/ui'
import { renderWithProviders, screen, waitFor, within } from '@qovery/shared/util-tests'
import { OnboardingCard } from '../onboarding-card/onboarding-card'
import { readPendingOnboarding, savePendingOnboarding } from '../utils/pending-onboarding'
import { OnboardingProfile } from './onboarding-profile'

jest.mock('@qovery/shared/ui', () => ({
  ...jest.requireActual('@qovery/shared/ui'),
  toast: jest.fn(),
  toastError: jest.fn(),
}))
jest.mock('@qovery/domains/projects/feature', () => ({ useCreateProject: jest.fn() }))

jest.mock('@qovery/domains/organizations/feature', () => ({
  DEFAULT_PLAN: jest.requireActual('@qovery/domains/organizations/feature').DEFAULT_PLAN,
  useCreateOrganization: jest.fn(),
  useEditOrganization: jest.fn(),
  useOrganization: jest.fn(),
  useOrganizations: jest.fn(),
}))

jest.mock('@qovery/shared/auth', () => ({
  ...jest.requireActual('@qovery/shared/auth'),
  useAuth: jest.fn(),
}))
jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useNavigate: jest.fn(),
}))
jest.mock('posthog-js', () => ({ capture: jest.fn() }))
jest.mock('@qovery/domains/users-sign-up/feature', () => ({
  useUserSignUp: jest.fn(),
  useCreateUserSignUp: jest.fn(),
}))

const COMPLETION_EVENTS = [
  'onboarding-tailor-experience-completed',
  'onboarding-organization-created',
  'user-signed-up',
]

function completionEventNames() {
  return jest
    .mocked(posthog.capture)
    .mock.calls.map(([event]) => event)
    .filter((event) => COMPLETION_EVENTS.includes(String(event)))
}

const createProject = jest.fn()
const createOrganization = jest.fn()
const editOrganization = jest.fn()
const refetchOrganization = jest.fn()
const refetchOrganizations = jest.fn()
const organizationDetails = {
  name: 'Acme workspace',
  description: 'Keep description',
  logo_url: 'https://example.com/logo.png',
  admin_emails: ['admin@acme.com'],
}
const refreshToken = jest.fn()
const authLogout = jest.fn()
const createUserSignUp = jest.fn()
const navigate = jest.fn()
const refetchUserSignUp = jest.fn()
const SignupFixtureContext = createContext<ReturnType<typeof useUserSignUp>['data']>(undefined)

function renderProfile() {
  return renderWithProviders(
    <OnboardingCard step={1}>
      <OnboardingProfile />
    </OnboardingCard>
  )
}

function expectErrorUnderField(label: string, message: string) {
  const input = screen.getByLabelText(label)
  const wrapper = input.closest('[data-testid="input-text-wrapper"]')
  expect(wrapper).not.toBeNull()
  expect(within(wrapper as HTMLElement).getByText(message)).toBeInTheDocument()
}

async function renderFilledProfile(values: Record<string, string> = {}) {
  const result = renderProfile()
  const fields = {
    'Full name': values.full_name ?? 'John Doe',
    'Work email': values.user_email ?? 'john@acme.com',
    'Company name (optional)': values.company_name ?? 'Acme Corp',
    'Organization name': values.organization_name ?? 'Acme workspace',
  }
  for (const [label, value] of Object.entries(fields)) {
    await result.userEvent.clear(screen.getByLabelText(label))
    await result.userEvent.type(screen.getByLabelText(label), value)
  }
  return result
}

async function fillProfile() {
  const result = renderProfile()
  await result.userEvent.type(screen.getByLabelText('Company name (optional)'), ' Acme Corp ')
  await result.userEvent.clear(screen.getByLabelText('Organization name'))
  await result.userEvent.type(screen.getByLabelText('Organization name'), ' Acme Workspace ')
  await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled())
  return result
}

describe('OnboardingProfile', () => {
  it('shows the five profile fields and the first onboarding step', async () => {
    await renderFilledProfile()

    expect(screen.getByRole('heading', { name: 'Create your organization' })).toBeInTheDocument()
    expect(screen.getAllByRole('textbox')).toHaveLength(5)
    expect(screen.queryByLabelText('Professional email address')).not.toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Onboarding progress' })).toHaveValue(1)
    expect(screen.getAllByRole('textbox').map((input) => input.getAttribute('name'))).toEqual([
      'full_name',
      'user_email',
      'company_name',
      'phone',
      'organization_name',
    ])
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled())
  })

  it.each([
    ['Full name', 'full_name', 'John Doe', 'Please enter your first and last name.'],
    ['Work email', 'user_email', 'john@acme.com', 'Please enter your work email.'],
  ])('requires a non-blank %s and shows the error under that field', async (label, field, validValue, message) => {
    const { userEvent } = await renderFilledProfile({ [field]: '   ' })
    const continueButton = screen.getByRole('button', { name: 'Continue' })
    expect(continueButton).toBeEnabled()

    await userEvent.click(continueButton)
    await waitFor(() => expectErrorUnderField(label, message))
    expect(createOrganization).not.toHaveBeenCalled()

    await userEvent.clear(screen.getByLabelText(label))
    await userEvent.type(screen.getByLabelText(label), validValue)

    await waitFor(() => expect(screen.queryByText(message)).not.toBeInTheDocument())
  })

  it('rejects an invalid work email', async () => {
    const { userEvent } = await renderFilledProfile()
    await userEvent.clear(screen.getByLabelText('Work email'))
    await userEvent.type(screen.getByLabelText('Work email'), 'invalid')
    const continueButton = screen.getByRole('button', { name: 'Continue' })
    expect(continueButton).toBeEnabled()
    await userEvent.click(continueButton)
    expect(await screen.findByText('Please enter a valid email address.')).toBeInTheDocument()
    expect(createOrganization).not.toHaveBeenCalled()
    await userEvent.clear(screen.getByLabelText('Work email'))
    await userEvent.type(screen.getByLabelText('Work email'), 'john@acme.com')
    await waitFor(() => expect(screen.queryByText('Please enter a valid email address.')).not.toBeInTheDocument())
  })

  it('requires both parts of the name for the signup API', async () => {
    const { userEvent } = await renderFilledProfile({ full_name: 'John' })
    const continueButton = screen.getByRole('button', { name: 'Continue' })
    expect(continueButton).toBeEnabled()
    await userEvent.click(continueButton)
    await waitFor(() => expectErrorUnderField('Full name', 'Please enter your first and last name.'))
    expect(createOrganization).not.toHaveBeenCalled()

    await userEvent.type(screen.getByLabelText('Full name'), ' van Doe')

    await waitFor(() => expect(screen.queryByText('Please enter your first and last name.')).not.toBeInTheDocument())
  })

  it.each(['       ', '+++++++', '()-- ++', '+33 12 34'])('rejects phone %j without seven digits', async (phone) => {
    const { userEvent } = await renderFilledProfile()
    await userEvent.type(screen.getByLabelText('Phone number (optional)'), phone)
    const continueButton = screen.getByRole('button', { name: 'Continue' })
    expect(continueButton).toBeEnabled()
    await userEvent.click(continueButton)
    expect(await screen.findByText('Please enter a valid phone number.')).toBeInTheDocument()
    expect(createOrganization).not.toHaveBeenCalled()
    await userEvent.clear(screen.getByLabelText('Phone number (optional)'))
    await userEvent.type(screen.getByLabelText('Phone number (optional)'), '+1 (234) 567')
    await waitFor(() => expect(screen.queryByText('Please enter a valid phone number.')).not.toBeInTheDocument())
  })

  it('keeps phone optional but validates a supplied number', async () => {
    const { userEvent } = await renderFilledProfile()
    const continueButton = screen.getByRole('button', { name: 'Continue' })
    expect(continueButton).toBeEnabled()

    await userEvent.type(screen.getByLabelText('Phone number (optional)'), 'invalid')
    await userEvent.click(continueButton)
    expect(await screen.findByText('Please enter a valid phone number.')).toBeInTheDocument()
    expect(createOrganization).not.toHaveBeenCalled()

    await userEvent.clear(screen.getByLabelText('Phone number (optional)'))
    await waitFor(() => expect(screen.queryByText('Please enter a valid phone number.')).not.toBeInTheDocument())
    expect(continueButton).toBeEnabled()
  })

  afterEach(() => {
    jest.useRealTimers()
    jest.restoreAllMocks()
  })
  beforeEach(() => {
    jest.useFakeTimers()
    delete window.dataLayer
    sessionStorage.clear()
    refetchOrganizations.mockResolvedValue({ data: [{ id: 'existing-org' }, { id: 'created-org' }] })
    jest
      .mocked(useOrganizations)
      .mockReturnValue({ refetch: refetchOrganizations } as unknown as ReturnType<typeof useOrganizations>)
    refetchOrganization.mockResolvedValue({ data: organizationDetails })
    jest
      .mocked(useOrganization)
      .mockReturnValue({ refetch: refetchOrganization } as unknown as ReturnType<typeof useOrganization>)
    editOrganization.mockResolvedValue({})
    jest
      .mocked(useEditOrganization)
      .mockReturnValue({ mutateAsync: editOrganization } as unknown as ReturnType<typeof useEditOrganization>)
    refreshToken.mockResolvedValue('refreshed-token')
    createOrganization.mockResolvedValue({ id: 'created-org' })
    createProject.mockResolvedValue({ id: 'created-project' })
    jest
      .mocked(useCreateProject)
      .mockReturnValue({ mutateAsync: createProject } as unknown as ReturnType<typeof useCreateProject>)
    jest
      .mocked(useCreateOrganization)
      .mockReturnValue({ mutateAsync: createOrganization } as unknown as ReturnType<typeof useCreateOrganization>)
    jest.mocked(useAuth).mockReturnValue({
      getAccessTokenSilently: refreshToken,
      authLogout,
      user: { sub: 'user-1', name: 'John van Doe', email: 'john@acme.com' },
    } as ReturnType<typeof useAuth>)
    jest.mocked(useNavigate).mockReturnValue(navigate)
    jest
      .mocked(useUserSignUp)
      .mockReturnValue({ data: undefined, refetch: refetchUserSignUp } as unknown as ReturnType<typeof useUserSignUp>)
    refetchUserSignUp.mockResolvedValue({})
    jest
      .mocked(useCreateUserSignUp)
      .mockReturnValue({ mutateAsync: createUserSignUp } as unknown as ReturnType<typeof useCreateUserSignUp>)
    createUserSignUp.mockResolvedValue({})
  })

  it.each(['', '   '])('falls back to the saved name when the token name is %j', (name) => {
    jest.mocked(useAuth).mockReturnValue({
      getAccessTokenSilently: refreshToken,
      user: { sub: 'user-1', name, email: 'john@acme.com' },
    } as ReturnType<typeof useAuth>)
    jest.mocked(useUserSignUp).mockReturnValue({
      data: { first_name: 'Saved', last_name: 'Name' },
      refetch: refetchUserSignUp,
    } as unknown as ReturnType<typeof useUserSignUp>)
    renderProfile()
    expect(screen.getByLabelText('Full name')).toHaveValue('Saved Name')
  })

  it('stops copying the company name once the organization name is edited', async () => {
    const { userEvent } = renderProfile()
    const company = screen.getByLabelText('Company name (optional)')
    const organization = screen.getByLabelText('Organization name')

    await userEvent.type(company, 'Acme')
    await userEvent.type(organization, 'X{Backspace}')
    expect(organization).toHaveValue('Acme')

    await userEvent.type(company, ' Corp')
    expect(organization).toHaveValue('Acme')

    await userEvent.clear(organization)
    await userEvent.type(company, ' Inc')
    expect(organization).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled()
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(await screen.findByText('Please enter your organization name.')).toBeInTheDocument()
    expect(createOrganization).not.toHaveBeenCalled()
  })

  it('restores the email suggestion when the company is cleared before the organization name is edited', async () => {
    const { userEvent } = renderProfile()
    const company = screen.getByLabelText('Company name (optional)')
    const organization = screen.getByLabelText('Organization name')
    expect(organization).toHaveValue('Acme')

    await userEvent.type(company, 'Qovery')
    expect(organization).toHaveValue('Qovery')
    await userEvent.clear(company)
    expect(organization).toHaveValue('Acme')
  })

  it('prefills the organization name from the company and preserves a custom name', async () => {
    const { userEvent } = renderProfile()
    const company = screen.getByLabelText('Company name (optional)')
    const organization = screen.getByLabelText('Organization name')
    await userEvent.type(company, 'Acme')
    expect(organization).toHaveValue('Acme')
    await userEvent.type(company, ' Corp')
    expect(organization).toHaveValue('Acme Corp')
    await userEvent.clear(organization)
    await userEvent.type(organization, 'My workspace')
    await userEvent.type(company, ' Inc')
    expect(organization).toHaveValue('My workspace')
  })

  it.each(['', '   ', 'test', ' TEST '])('rejects organization name %j', async (name) => {
    const { userEvent } = await fillProfile()
    const organization = screen.getByLabelText('Organization name')
    await userEvent.clear(organization)
    if (name) await userEvent.type(organization, name)
    const message = name.trim()
      ? 'Please choose an organization name other than "test".'
      : 'Please enter your organization name.'
    expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled()
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(createOrganization).not.toHaveBeenCalled()
    await userEvent.type(organization, ' workspace')
    await waitFor(() => expect(screen.queryByText(message)).not.toBeInTheDocument())
  })

  it('uses the entered work email and organization name independently of the company name', async () => {
    jest.mocked(useAuth).mockReturnValue({
      getAccessTokenSilently: refreshToken,
      user: { sub: 'user-1', name: 'John Doe' },
    } as ReturnType<typeof useAuth>)
    const { userEvent } = renderProfile()
    expect(screen.getByLabelText('Work email')).toHaveValue('')
    await userEvent.type(screen.getByLabelText('Company name (optional)'), 'Acme Corp')
    await userEvent.clear(screen.getByLabelText('Organization name'))
    await userEvent.type(screen.getByLabelText('Organization name'), 'My workspace')
    expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled()
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(await screen.findByText('Please enter your work email.')).toBeInTheDocument()
    expect(createOrganization).not.toHaveBeenCalled()
    await userEvent.type(screen.getByLabelText('Work email'), 'edited@acme.com')
    await waitFor(() => expect(screen.queryByText('Please enter your work email.')).not.toBeInTheDocument())
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(navigate).toHaveBeenCalled())
    expect(createUserSignUp).toHaveBeenCalledWith(
      expect.objectContaining({ user_email: 'edited@acme.com', company_name: 'Acme Corp' })
    )
    expect(createOrganization).toHaveBeenCalledWith({
      organizationRequest: { name: 'My workspace', plan: PlanEnum.SCALE_2026, admin_emails: ['edited@acme.com'] },
    })
  })

  it('resumes after a reload without creating another organization or losing edited profile values', async () => {
    refreshToken.mockRejectedValueOnce(new Error('Token refresh failed'))
    const first = await fillProfile()
    await first.userEvent.clear(screen.getByLabelText('Full name'))
    await first.userEvent.type(screen.getByLabelText('Full name'), 'Edited Name')
    await first.userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled())
    expect(createOrganization).toHaveBeenCalledTimes(1)
    first.unmount()

    const second = renderProfile()
    expect(screen.getByLabelText('Full name')).toHaveValue('Edited Name')
    expect(screen.getByLabelText('Company name (optional)')).toHaveValue(' Acme Corp ')
    expect(screen.getByLabelText('Company name (optional)')).not.toHaveAttribute('readonly')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled())
    await second.userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(navigate).toHaveBeenCalled())
    expect(createOrganization).toHaveBeenCalledTimes(1)
    expect(createUserSignUp).toHaveBeenCalledTimes(1)
    expect(refetchOrganizations).not.toHaveBeenCalled()
    expect(createProject).toHaveBeenCalledTimes(1)
    expect(readPendingOnboarding('user-1')).toEqual(
      expect.objectContaining({ organizationId: 'created-org', projectId: 'created-project', completionTracked: true })
    )
  })

  it('reuses the completed organization and project after going back to the profile', async () => {
    const first = await fillProfile()
    await first.userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(navigate).toHaveBeenCalledTimes(1))
    first.unmount()

    const second = renderProfile()
    expect(screen.getByLabelText('Organization name')).toHaveValue(' Acme Workspace ')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled())
    await second.userEvent.click(screen.getByRole('button', { name: 'Continue' }))

    await waitFor(() => expect(navigate).toHaveBeenCalledTimes(2))
    expect(navigate).toHaveBeenLastCalledWith({
      to: '/onboarding/organization/$organizationId/cluster',
      params: { organizationId: 'created-org' },
    })
    expect(createOrganization).toHaveBeenCalledTimes(1)
    expect(createProject).toHaveBeenCalledTimes(1)
    expect(createUserSignUp).toHaveBeenCalledTimes(1)
    expect(refreshToken).toHaveBeenCalledTimes(1)
    expect(completionEventNames()).toEqual([
      'onboarding-tailor-experience-completed',
      'onboarding-organization-created',
      'user-signed-up',
    ])
    expect(toast).toHaveBeenCalledTimes(1)
  })

  const savedProfile = {
    full_name: 'Saved Name',
    user_email: 'saved@acme.com',
    company_name: 'Acme',
    organization_name: 'Acme workspace',
    phone: '',
  }
  function renderSavedProfile() {
    savePendingOnboarding('user-1', {
      organizationId: 'existing-org',
      projectId: 'existing-project',
      completionTracked: true,
      profile: savedProfile,
    })
    return renderProfile()
  }

  it.each([false, true])('recreates a deleted organization with the current profile (renamed: %s)', async (renamed) => {
    refetchOrganizations.mockResolvedValueOnce({ data: [] })
    const { userEvent } = renderSavedProfile()
    if (renamed) {
      await userEvent.clear(screen.getByLabelText('Organization name'))
      await userEvent.type(screen.getByLabelText('Organization name'), 'Replacement workspace')
    }
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled())
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))

    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({
        to: '/onboarding/organization/$organizationId/cluster',
        params: { organizationId: 'created-org' },
      })
    )
    expect(createOrganization).toHaveBeenCalledTimes(1)
    expect(createOrganization).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationRequest: expect.objectContaining({
          name: renamed ? 'Replacement workspace' : savedProfile.organization_name,
        }),
      })
    )
    expect(createProject).toHaveBeenCalledWith({ organizationId: 'created-org', projectRequest: { name: 'main' } })
    expect(editOrganization).not.toHaveBeenCalled()
    expect(posthog.capture).toHaveBeenCalledWith(
      'user-signed-up',
      expect.objectContaining({ organization_id: 'created-org', signup_source: 'Console' })
    )
    expect(readPendingOnboarding('user-1')).toEqual(
      expect.objectContaining({
        organizationId: 'created-org',
        projectId: 'created-project',
        completionTracked: true,
      })
    )
  })

  it.each([403, 500])('does not recreate saved resources when validation returns %s', async (status) => {
    refetchOrganizations.mockResolvedValueOnce({
      data: [{ id: 'existing-org' }],
      isError: true,
      error: { response: { status } },
    })
    const { userEvent } = renderSavedProfile()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled())
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(new Error('Unable to load your organizations. Please try again.'))
    )
    expect(navigate).not.toHaveBeenCalled()
    expect(createOrganization).not.toHaveBeenCalled()
    expect(createProject).not.toHaveBeenCalled()
    expect(createUserSignUp).not.toHaveBeenCalled()
    expect(readPendingOnboarding('user-1')?.organizationId).toBe('existing-org')
  })

  it('updates only the existing organization when its name changes', async () => {
    const { userEvent } = renderSavedProfile()
    await userEvent.clear(screen.getByLabelText('Organization name'))
    await userEvent.type(screen.getByLabelText('Organization name'), 'Renamed workspace')
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(navigate).toHaveBeenCalled())
    expect(editOrganization).toHaveBeenCalledWith({
      organizationId: 'existing-org',
      organizationRequest: { ...organizationDetails, name: 'Renamed workspace' },
    })
    expect(createOrganization).not.toHaveBeenCalled()
    expect(createProject).not.toHaveBeenCalled()
    expect(createUserSignUp).not.toHaveBeenCalled()
    expect(readPendingOnboarding('user-1')?.profile.organization_name).toBe('Renamed workspace')
  })

  it.each([undefined, organizationDetails])(
    'reports a failed organization fetch without renaming with cached data %j',
    async (data) => {
      refetchOrganization.mockResolvedValueOnce({ data, isError: true })
      const { userEvent } = renderSavedProfile()
      await userEvent.clear(screen.getByLabelText('Organization name'))
      await userEvent.type(screen.getByLabelText('Organization name'), 'Renamed workspace')
      await userEvent.click(screen.getByRole('button', { name: 'Continue' }))

      await waitFor(() =>
        expect(toastError).toHaveBeenCalledWith(new Error('Unable to load your organization. Please try again.'))
      )
      expect(refetchOrganization).toHaveBeenCalledWith({ cancelRefetch: false })
      expect(editOrganization).not.toHaveBeenCalled()
      expect(navigate).not.toHaveBeenCalled()
      expect(readPendingOnboarding('user-1')?.profile).toEqual(savedProfile)
      expect(screen.getByLabelText('Organization name')).toHaveValue('Renamed workspace')
      await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled())

      await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
      await waitFor(() => expect(navigate).toHaveBeenCalled())
      expect(editOrganization).toHaveBeenCalledTimes(1)
      expect(readPendingOnboarding('user-1')?.profile.organization_name).toBe('Renamed workspace')
    }
  )

  it.each([
    ['Full name', 'Updated Name', { first_name: 'Updated', last_name: 'Name' }],
    ['Work email', 'updated@acme.com', { user_email: 'updated@acme.com' }],
    ['Company name (optional)', 'New company', { company_name: 'New company' }],
    ['Phone number (optional)', '+33123456789', { phone: '+33123456789' }],
  ])('updates the profile when %s changes', async (label, value, payload) => {
    const { userEvent } = renderSavedProfile()
    await userEvent.clear(screen.getByLabelText(label))
    await userEvent.type(screen.getByLabelText(label), value)
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(navigate).toHaveBeenCalled())
    expect(createUserSignUp).toHaveBeenCalledTimes(1)
    expect(createUserSignUp).toHaveBeenCalledWith(expect.objectContaining(payload))
    expect(posthog.capture).not.toHaveBeenCalledWith('user-signed-up', expect.anything())
    expect(editOrganization).not.toHaveBeenCalled()
    expect(createOrganization).not.toHaveBeenCalled()
    expect(createProject).not.toHaveBeenCalled()
  })

  it('preserves the saved onboarding step when editing a completed profile', async () => {
    jest.mocked(useUserSignUp).mockReturnValue({
      data: { current_step: 'completed' },
      refetch: refetchUserSignUp,
    } as unknown as ReturnType<typeof useUserSignUp>)
    const { userEvent } = renderSavedProfile()
    await userEvent.clear(screen.getByLabelText('Full name'))
    await userEvent.type(screen.getByLabelText('Full name'), 'Updated Name')
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))

    await waitFor(() => expect(navigate).toHaveBeenCalled())
    expect(createUserSignUp).toHaveBeenCalledWith(expect.objectContaining({ current_step: 'completed' }))
  })

  it('keeps successful profile changes when renaming fails, then retries only the rename', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    editOrganization.mockRejectedValueOnce(new Error('Rename failed')).mockResolvedValue({})
    const { userEvent } = renderSavedProfile()
    await userEvent.clear(screen.getByLabelText('Full name'))
    await userEvent.type(screen.getByLabelText('Full name'), 'Updated Name')
    await userEvent.clear(screen.getByLabelText('Organization name'))
    await userEvent.type(screen.getByLabelText('Organization name'), 'Renamed workspace')
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(editOrganization).toHaveBeenCalledTimes(1))
    expect(navigate).not.toHaveBeenCalled()
    expect(readPendingOnboarding('user-1')?.profile).toEqual({ ...savedProfile, full_name: 'Updated Name' })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled())
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(navigate).toHaveBeenCalled())
    expect(editOrganization).toHaveBeenCalledTimes(2)
    expect(createUserSignUp).toHaveBeenCalledTimes(1)
    expect(createOrganization).not.toHaveBeenCalled()
  })

  it('keeps edits available when saving the profile fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    createUserSignUp.mockRejectedValueOnce(new Error('Profile save failed'))
    const { userEvent } = renderSavedProfile()
    await userEvent.clear(screen.getByLabelText('Full name'))
    await userEvent.type(screen.getByLabelText('Full name'), 'Updated Name')
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(createUserSignUp).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled())
    expect(navigate).not.toHaveBeenCalled()
    expect(readPendingOnboarding('user-1')?.profile).toEqual(savedProfile)
    expect(screen.getByLabelText('Full name')).toHaveValue('Updated Name')
    expect(screen.getByLabelText('Full name')).not.toHaveAttribute('readonly')
    expect(editOrganization).not.toHaveBeenCalled()
    expect(createOrganization).not.toHaveBeenCalled()
  })

  it('does not send any update when a saved profile is unchanged', async () => {
    const { userEvent } = renderSavedProfile()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled())
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(navigate).toHaveBeenCalled())
    expect(editOrganization).not.toHaveBeenCalled()
    expect(createUserSignUp).not.toHaveBeenCalled()
    expect(createOrganization).not.toHaveBeenCalled()
    expect(createProject).not.toHaveBeenCalled()
  })

  it('reports completion once across navigation retries and a reload', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    navigate
      .mockRejectedValueOnce(new Error('Navigation failed'))
      .mockRejectedValueOnce(new Error('Navigation failed again'))
      .mockResolvedValue(undefined)
    const first = await fillProfile()
    await first.userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(consoleError).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled())
    await first.userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(consoleError).toHaveBeenCalledTimes(2))
    first.unmount()
    const second = renderProfile()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled())
    await second.userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(navigate).toHaveBeenCalledTimes(3))
    expect(completionEventNames()).toEqual([
      'onboarding-tailor-experience-completed',
      'onboarding-organization-created',
      'user-signed-up',
    ])
    expect(window.dataLayer).toEqual([{ event: 'onboarding-organization-created', plan: PlanEnum.SCALE_2026 }])
    expect(createProject).toHaveBeenCalledTimes(1)
    expect(createOrganization).toHaveBeenCalledTimes(1)
    await waitFor(() =>
      expect(readPendingOnboarding('user-1')).toEqual(
        expect.objectContaining({
          organizationId: 'created-org',
          projectId: 'created-project',
          completionTracked: true,
        })
      )
    )
  })

  it('restores a saved profile without creating another organization', async () => {
    sessionStorage.setItem(
      'onboarding-pending:user-1',
      JSON.stringify({
        organizationId: 'existing-org',
        projectId: 'existing-project',
        completionTracked: true,
        profile: {
          full_name: 'Saved Name',
          user_email: 'john@acme.com',
          organization_name: 'Saved company',
          company_name: 'Saved company',
          phone: '',
        },
      })
    )
    const { userEvent } = renderProfile()
    expect(screen.getByLabelText('Work email')).toHaveValue('john@acme.com')
    expect(screen.getByLabelText('Organization name')).toHaveValue('Saved company')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled())
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({
        to: '/onboarding/organization/$organizationId/cluster',
        params: { organizationId: 'existing-org' },
      })
    )
    expect(createOrganization).not.toHaveBeenCalled()
    expect(createProject).not.toHaveBeenCalled()
  })

  it('does not restore another account’s pending organization', async () => {
    sessionStorage.setItem(
      'onboarding-pending:other-user',
      JSON.stringify({
        organizationId: 'other-org',
        profile: { full_name: 'Other User', company_name: 'Other company', phone: '' },
      })
    )
    const { userEvent } = await fillProfile()
    expect(screen.getByLabelText('Company name (optional)')).not.toHaveAttribute('readonly')
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(createOrganization).toHaveBeenCalledTimes(1))
    expect(createProject).toHaveBeenCalledWith({ organizationId: 'created-org', projectRequest: { name: 'main' } })
  })

  it('creates the organization and its main project before showing a success toast', async () => {
    const { userEvent } = await fillProfile()
    expect(screen.getByLabelText('Full name')).toHaveValue('John van Doe')

    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))

    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({
        to: '/onboarding/organization/$organizationId/cluster',
        params: { organizationId: 'created-org' },
      })
    )
    expect(createUserSignUp).toHaveBeenCalledWith(
      expect.objectContaining({
        first_name: 'John',
        last_name: 'van Doe',
        user_email: 'john@acme.com',
        company_name: 'Acme Corp',
        phone: '',
      })
    )
    expect(posthog.capture).toHaveBeenCalledWith(
      'onboarding-tailor-experience-completed',
      expect.objectContaining({ first_name: 'John', last_name: 'van Doe', company_name: 'Acme Corp' })
    )
    expect(createOrganization).toHaveBeenCalledWith({
      organizationRequest: { name: 'Acme Workspace', plan: PlanEnum.SCALE_2026, admin_emails: ['john@acme.com'] },
    })
    expect(refreshToken).toHaveBeenCalledWith({ cacheMode: 'off' })
    expect(useCreateProject).toHaveBeenCalledWith({ silently: true })
    expect(createProject).toHaveBeenCalledWith({ organizationId: 'created-org', projectRequest: { name: 'main' } })
    expect(toast).toHaveBeenCalledWith('success', 'Your organization has been created')
    expect(createUserSignUp).toHaveBeenCalledWith(expect.objectContaining({ current_step: 'project' }))
    expect(posthog.capture).toHaveBeenCalledWith(
      'onboarding-organization-created',
      expect.objectContaining({ company_name: 'Acme Corp', plan: PlanEnum.SCALE_2026 })
    )
    expect(posthog.capture).toHaveBeenCalledWith('user-signed-up', {
      email: 'john@acme.com',
      first_name: 'John',
      last_name: 'van Doe',
      company: 'Acme Corp',
      job_title: '',
      phone: '',
      organization_id: 'created-org',
      signup_source: 'Console',
      utm_source: null,
      utm_medium: null,
      utm_campaign: null,
      utm_term: null,
      utm_content: null,
      utm_landing_page: null,
      gclid: null,
    })
    expect(window.dataLayer).toContainEqual({ event: 'onboarding-organization-created', plan: PlanEnum.SCALE_2026 })
  })

  it('explains why a personal email from the token is rejected when Continue is clicked', async () => {
    jest.mocked(useAuth).mockReturnValue({
      getAccessTokenSilently: refreshToken,
      user: { sub: 'user-1', name: 'John Doe', email: 'john@gmail.com' },
    } as ReturnType<typeof useAuth>)
    const { userEvent } = renderProfile()
    expect(screen.getByLabelText('Work email')).toHaveValue('john@gmail.com')
    expect(screen.getByLabelText('Organization name')).toHaveValue('John Doe')
    expect(screen.queryByText('Please enter your professional email address.')).not.toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Company name (optional)'), 'Acme')
    expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled()
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(await screen.findByText('Please enter your professional email address.')).toBeInTheDocument()
    expect(createOrganization).not.toHaveBeenCalled()
    await userEvent.clear(screen.getByLabelText('Work email'))
    await userEvent.type(screen.getByLabelText('Work email'), 'john@acme.com')
    await waitFor(() =>
      expect(screen.queryByText('Please enter your professional email address.')).not.toBeInTheDocument()
    )
  })

  it.each(['gmail.com', 'gmail.co', 'proton.me', 'HOTMAIL.COM', '10minutemail.co.za'])(
    'rejects excluded work email domains (%s) until a professional email is entered',
    async (domain) => {
      const { userEvent } = await fillProfile()
      const input = screen.getByLabelText('Work email')
      await userEvent.clear(input)
      await userEvent.type(input, `john@${domain}`)
      expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled()
      await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
      expect(await screen.findByText('Please enter your professional email address.')).toBeInTheDocument()
      expect(createOrganization).not.toHaveBeenCalled()
      await userEvent.clear(input)
      await userEvent.type(input, 'john@acme.com')
      await waitFor(() =>
        expect(screen.queryByText('Please enter your professional email address.')).not.toBeInTheDocument()
      )
    }
  )

  it.each(['saved@gmail.com', 'saved@old-company.com'])(
    'prioritizes the token identity over saved signup details (%s)',
    async (savedEmail) => {
      jest.mocked(useUserSignUp).mockReturnValue({
        data: { first_name: 'Saved', last_name: 'Name', user_email: savedEmail },
        refetch: refetchUserSignUp,
      } as unknown as ReturnType<typeof useUserSignUp>)
      const { userEvent } = await fillProfile()
      expect(screen.getByLabelText('Full name')).toHaveValue('John van Doe')

      await userEvent.click(screen.getByRole('button', { name: 'Continue' }))

      await waitFor(() =>
        expect(createUserSignUp).toHaveBeenCalledWith(
          expect.objectContaining({ first_name: 'John', last_name: 'van Doe', user_email: 'john@acme.com' })
        )
      )
    }
  )

  it('uses the saved email only when the token does not provide one', async () => {
    jest
      .mocked(useAuth)
      .mockReturnValue({ getAccessTokenSilently: refreshToken, user: { name: 'John Doe' } } as ReturnType<
        typeof useAuth
      >)
    jest
      .mocked(useUserSignUp)
      .mockReturnValue({ data: { user_email: 'john@acme.com' }, refetch: refetchUserSignUp } as unknown as ReturnType<
        typeof useUserSignUp
      >)
    const { userEvent } = await fillProfile()

    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))

    await waitFor(() =>
      expect(createUserSignUp).toHaveBeenCalledWith(expect.objectContaining({ user_email: 'john@acme.com' }))
    )
  })

  it('retains edits when signup details arrive without subscribing to dirtyFields', async () => {
    jest.mocked(useUserSignUp).mockImplementation(function useSignupFixture() {
      return { data: useContext(SignupFixtureContext), refetch: refetchUserSignUp } as unknown as ReturnType<
        typeof useUserSignUp
      >
    })
    function DelayedSignup() {
      const [signup, setSignup] = useState<ReturnType<typeof useUserSignUp>['data']>()
      return (
        <SignupFixtureContext.Provider value={signup}>
          <OnboardingProfile />

          <button
            onClick={() =>
              setSignup({
                first_name: 'Saved',
                last_name: 'Name',
                user_email: 'saved@acme.com',
                company_name: 'Saved company',
              } as ReturnType<typeof useUserSignUp>['data'])
            }
          >
            Load signup
          </button>
        </SignupFixtureContext.Provider>
      )
    }
    const { userEvent } = renderWithProviders(<DelayedSignup />)
    await userEvent.clear(screen.getByLabelText('Full name'))
    await userEvent.type(screen.getByLabelText('Full name'), 'Edited Name')
    await userEvent.type(screen.getByLabelText('Company name (optional)'), 'Edited company')
    await userEvent.clear(screen.getByLabelText('Work email'))
    await userEvent.type(screen.getByLabelText('Work email'), 'edited@acme.com')
    await userEvent.clear(screen.getByLabelText('Organization name'))
    await userEvent.type(screen.getByLabelText('Organization name'), 'Edited workspace')
    await userEvent.type(screen.getByLabelText('Phone number (optional)'), '+33123456789')

    await userEvent.click(screen.getByRole('button', { name: 'Load signup' }))

    await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled())
    expect(screen.getByLabelText('Full name')).toHaveValue('Edited Name')
    expect(screen.getByLabelText('Company name (optional)')).toHaveValue('Edited company')
    expect(screen.getByLabelText('Work email')).toHaveValue('edited@acme.com')
    expect(screen.getByLabelText('Organization name')).toHaveValue('Edited workspace')
    expect(screen.getByLabelText('Phone number (optional)')).toHaveValue('+33123456789')
  })

  it('keeps Continue loading through signup updates, resource creation and navigation', async () => {
    let finishOrganization: (value: unknown) => void = () => undefined
    let finishAccess: (value: unknown) => void = () => undefined
    let finishProject: (value: unknown) => void = () => undefined
    let finishNavigation: (value: unknown) => void = () => undefined
    createOrganization.mockReturnValue(
      new Promise((resolve) => {
        finishOrganization = resolve
      })
    )
    refreshToken.mockReturnValue(
      new Promise((resolve) => {
        finishAccess = resolve
      })
    )
    createProject.mockReturnValue(
      new Promise((resolve) => {
        finishProject = resolve
      })
    )
    navigate.mockReturnValue(
      new Promise((resolve) => {
        finishNavigation = resolve
      })
    )
    jest.mocked(useUserSignUp).mockImplementation(function useSignupFixture() {
      return { data: useContext(SignupFixtureContext), refetch: refetchUserSignUp } as unknown as ReturnType<
        typeof useUserSignUp
      >
    })
    function ProfileWithSignupRefresh() {
      const [signup, setSignup] = useState<ReturnType<typeof useUserSignUp>['data']>()
      return (
        <SignupFixtureContext.Provider value={signup}>
          <OnboardingProfile />

          <button
            onClick={() =>
              setSignup({
                first_name: 'John',
                last_name: 'van Doe',
                company_name: 'Acme Corp',
                user_email: 'john@acme.com',
              } as ReturnType<typeof useUserSignUp>['data'])
            }
          >
            Refresh signup
          </button>
        </SignupFixtureContext.Provider>
      )
    }
    const { userEvent } = renderWithProviders(<ProfileWithSignupRefresh />)
    await userEvent.type(screen.getByLabelText('Company name (optional)'), 'Acme Corp')
    await userEvent.clear(screen.getByLabelText('Organization name'))
    await userEvent.type(screen.getByLabelText('Organization name'), 'Acme Workspace')
    const continueButton = screen.getByRole('button', { name: 'Continue' })
    await waitFor(() => expect(continueButton).toBeEnabled())
    await userEvent.click(continueButton)
    await waitFor(() => expect(createOrganization).toHaveBeenCalledTimes(1))
    await userEvent.click(screen.getByRole('button', { name: 'Refresh signup' }))
    expect(continueButton).toBeDisabled()
    expect(within(continueButton).getByTestId('spinner')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Company name (optional)'), '{Enter}')
    expect(createUserSignUp).toHaveBeenCalledTimes(1)
    expect(createOrganization).toHaveBeenCalledTimes(1)

    finishOrganization({ id: 'created-org' })
    await waitFor(() => expect(refreshToken).toHaveBeenCalledTimes(1))
    expect(within(continueButton).getByTestId('spinner')).toBeInTheDocument()
    expect(continueButton).toBeDisabled()
    finishAccess('token')
    await waitFor(() => expect(createProject).toHaveBeenCalledTimes(1))
    expect(within(continueButton).getByTestId('spinner')).toBeInTheDocument()
    expect(continueButton).toBeDisabled()
    finishProject({ id: 'created-project' })
    await waitFor(() => expect(navigate).toHaveBeenCalledTimes(1))
    expect(within(continueButton).getByTestId('spinner')).toBeInTheDocument()
    expect(continueButton).toBeDisabled()
    finishNavigation(undefined)
    await waitFor(() => expect(within(continueButton).queryByTestId('spinner')).not.toBeInTheDocument())
  })

  it('prevents duplicate submissions while saving', async () => {
    let finishSaving: (value: unknown) => void = () => undefined
    createUserSignUp.mockReturnValue(
      new Promise((resolve) => {
        finishSaving = resolve
      })
    )
    const { userEvent } = await fillProfile()
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(createUserSignUp).toHaveBeenCalledTimes(1)
    finishSaving({})
    await waitFor(() => expect(navigate).toHaveBeenCalled())
  })

  it('waits for refreshed signup details before creating the organization', async () => {
    let finishRefetch: (value: unknown) => void = () => undefined
    refetchUserSignUp.mockReturnValue(
      new Promise((resolve) => {
        finishRefetch = resolve
      })
    )
    const { userEvent } = await fillProfile()

    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))

    await waitFor(() => expect(refetchUserSignUp).toHaveBeenCalledWith({ throwOnError: true, cancelRefetch: false }))
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled()
    expect(navigate).not.toHaveBeenCalled()
    expect(createOrganization).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(createUserSignUp).toHaveBeenCalledTimes(1)

    finishRefetch({})
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({
        to: '/onboarding/organization/$organizationId/cluster',
        params: { organizationId: 'created-org' },
      })
    )
  })

  it('does not advance or report completion when the signup refresh fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    refetchUserSignUp.mockRejectedValue(new Error('Refresh failed'))
    const { userEvent } = await fillProfile()

    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))

    await waitFor(() => expect(refetchUserSignUp).toHaveBeenCalled())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled())
    expect(navigate).not.toHaveBeenCalled()
    expect(toast).not.toHaveBeenCalled()
    expect(completionEventNames()).toEqual([])
    expect(posthog.capture).toHaveBeenCalledWith('onboarding_profile_submit_attempted', {
      valid: true,
      error_fields: [],
    })
    expect(screen.getByLabelText('Company name (optional)')).toHaveValue(' Acme Corp ')
  })

  it('waits for organization creation before refreshing access and navigating', async () => {
    let finishCreation: (value: unknown) => void = () => undefined
    createOrganization.mockReturnValue(
      new Promise((resolve) => {
        finishCreation = resolve
      })
    )
    const { userEvent } = await fillProfile()
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))

    await waitFor(() => expect(createOrganization).toHaveBeenCalledTimes(1))
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled()
    expect(refreshToken).not.toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()

    finishCreation({ id: 'created-org' })
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({
        to: '/onboarding/organization/$organizationId/cluster',
        params: { organizationId: 'created-org' },
      })
    )
  })

  it('keeps the profile editable when organization creation fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    createOrganization.mockRejectedValue(new Error('Creation failed'))
    const { userEvent } = await fillProfile()
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))

    await waitFor(() => expect(createOrganization).toHaveBeenCalled())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled())
    expect(screen.getByLabelText('Company name (optional)')).not.toHaveAttribute('readonly')
    expect(navigate).not.toHaveBeenCalled()
    expect(refreshToken).not.toHaveBeenCalled()
    expect(completionEventNames()).toEqual([])
    expect(posthog.capture).toHaveBeenCalledWith('onboarding_profile_submit_attempted', {
      valid: true,
      error_fields: [],
    })
  })

  it('retries access refresh without creating a second organization', async () => {
    refreshToken.mockRejectedValueOnce(new Error('Token refresh failed')).mockResolvedValue('refreshed-token')
    const { userEvent } = await fillProfile()
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))

    await waitFor(() => expect(refreshToken).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled())
    expect(screen.getByLabelText('Company name (optional)')).not.toHaveAttribute('readonly')
    expect(navigate).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))

    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({
        to: '/onboarding/organization/$organizationId/cluster',
        params: { organizationId: 'created-org' },
      })
    )
    expect(createOrganization).toHaveBeenCalledTimes(1)
    expect(createUserSignUp).toHaveBeenCalledTimes(1)
    expect(refreshToken).toHaveBeenCalledTimes(2)
  })

  it('waits for the main project before opening the platform', async () => {
    let finishProject: (value: unknown) => void = () => undefined
    createProject.mockReturnValue(
      new Promise((resolve) => {
        finishProject = resolve
      })
    )
    const { userEvent } = await fillProfile()
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))

    await waitFor(() => expect(createProject).toHaveBeenCalledTimes(1))
    expect(navigate).not.toHaveBeenCalled()
    expect(toast).not.toHaveBeenCalled()
    expect(completionEventNames()).toEqual([])
    expect(posthog.capture).toHaveBeenCalledWith('onboarding_profile_submit_attempted', {
      valid: true,
      error_fields: [],
    })
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled()

    finishProject({ id: 'created-project' })
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({
        to: '/onboarding/organization/$organizationId/cluster',
        params: { organizationId: 'created-org' },
      })
    )
    expect(toast).toHaveBeenCalledWith('success', 'Your organization has been created')
  })

  it('retries project creation in the same organization after a failure', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    createProject
      .mockRejectedValueOnce(new Error('Project creation failed'))
      .mockResolvedValue({ id: 'created-project' })
    const { userEvent } = await fillProfile()
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(createProject).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled())
    expect(navigate).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(navigate).toHaveBeenCalled())
    expect(createOrganization).toHaveBeenCalledTimes(1)
    expect(createUserSignUp).toHaveBeenCalledTimes(1)
    expect(createProject).toHaveBeenCalledTimes(2)
    expect(createProject).toHaveBeenLastCalledWith({ organizationId: 'created-org', projectRequest: { name: 'main' } })
    expect(toast).toHaveBeenCalledWith('success', 'Your organization has been created')
  })

  it('keeps the form editable and does not advance when saving fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    createUserSignUp.mockRejectedValue(new Error('Saving failed'))
    const { userEvent } = await fillProfile()
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled())
    expect(navigate).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Company name (optional)')).toHaveValue(' Acme Corp ')
    expect(createOrganization).not.toHaveBeenCalled()
  })

  it('records a profile view without creating an organization', () => {
    renderProfile()
    expect(posthog.capture).toHaveBeenCalledWith('onboarding_profile_viewed', {
      auth_provider: 'unknown',
      email_class: 'company',
      entry_referrer_domain: null,
    })
    expect(createOrganization).not.toHaveBeenCalled()
  })

  it('creates an organization from the work email when the company name is left empty', async () => {
    const { userEvent } = renderProfile()
    expect(screen.getByLabelText('Company name (optional)')).toHaveValue('')
    expect(screen.getByLabelText('Organization name')).toHaveValue('Acme')
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() =>
      expect(createOrganization).toHaveBeenCalledWith({
        organizationRequest: { name: 'Acme', plan: PlanEnum.SCALE_2026, admin_emails: ['john@acme.com'] },
      })
    )
    expect(createUserSignUp).toHaveBeenCalledWith(expect.objectContaining({ company_name: '' }))
  })

  it('shows every invalid field under its own input when Continue is clicked', async () => {
    jest.mocked(useAuth).mockReturnValue({
      getAccessTokenSilently: refreshToken,
      authLogout,
      user: { sub: 'google-oauth2|user-1', name: 'Ada', email: 'ada@gmail.com' },
    } as ReturnType<typeof useAuth>)
    const { userEvent } = renderProfile()
    await userEvent.clear(screen.getByLabelText('Organization name'))
    await userEvent.type(screen.getByLabelText('Organization name'), 'test')
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))

    await waitFor(() => {
      expectErrorUnderField('Full name', 'Please enter your first and last name.')
      expectErrorUnderField('Work email', 'Please enter your professional email address.')
      expectErrorUnderField('Organization name', 'Please choose an organization name other than "test".')
    })
    expect(createOrganization).not.toHaveBeenCalled()
    expect(posthog.capture).toHaveBeenCalledWith('onboarding_profile_viewed', {
      auth_provider: 'google',
      email_class: 'personal',
      entry_referrer_domain: null,
    })
    expect(posthog.capture).toHaveBeenCalledWith('onboarding_profile_submit_attempted', {
      valid: false,
      error_fields: ['full_name', 'user_email', 'organization_name'],
    })
    expect(posthog.capture).toHaveBeenCalledWith('onboarding_profile_field_error', {
      field: 'full_name',
      code: 'missing_last_name',
    })
    expect(posthog.capture).toHaveBeenCalledWith('onboarding_profile_field_error', {
      field: 'user_email',
      code: 'personal_domain',
    })
    expect(posthog.capture).toHaveBeenCalledWith('onboarding_profile_field_error', {
      field: 'organization_name',
      code: 'reserved_name',
    })
  })

  it('explains how to join an existing team without creating an organization', async () => {
    const { userEvent } = renderProfile()
    await userEvent.click(screen.getByRole('button', { name: 'Joining an existing team?' }))
    expect(posthog.capture).toHaveBeenCalledWith('onboarding_profile_join_team_clicked')
    expect(screen.getByRole('heading', { name: 'Joining an existing team?' })).toBeInTheDocument()
    expect(screen.getByText(/Check your inbox for the invite email/)).toBeInTheDocument()
    expect(screen.getByText(/does not create an organization/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Continue' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Create an organization instead' }))
    expect(screen.getByRole('heading', { name: 'Create your organization' })).toBeInTheDocument()
    expect(createOrganization).not.toHaveBeenCalled()
  })

  it('signs out from the profile step without creating an organization', async () => {
    const { userEvent } = renderProfile()
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(authLogout).toHaveBeenCalledTimes(1)
    expect(createOrganization).not.toHaveBeenCalled()
  })

  it('logs a failed sign out and stays on the profile step', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    authLogout.mockRejectedValueOnce(new Error('Sign out failed'))
    const { userEvent } = renderProfile()
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    await waitFor(() =>
      expect(consoleError).toHaveBeenCalledWith(expect.objectContaining({ message: 'Sign out failed' }))
    )
    expect(screen.getByRole('heading', { name: 'Create your organization' })).toBeInTheDocument()
    expect(createOrganization).not.toHaveBeenCalled()
  })

  it('waits for a saved email before classifying the profile view', async () => {
    jest.mocked(useAuth).mockReturnValue({
      getAccessTokenSilently: refreshToken,
      authLogout,
      user: { sub: 'user-1', name: 'Jane Doe' },
    } as ReturnType<typeof useAuth>)
    jest.mocked(useUserSignUp).mockReturnValue({
      data: undefined,
      isFetched: false,
      refetch: refetchUserSignUp,
    } as unknown as ReturnType<typeof useUserSignUp>)
    const view = renderProfile()
    expect(posthog.capture).not.toHaveBeenCalledWith('onboarding_profile_viewed', expect.anything())

    jest.mocked(useUserSignUp).mockReturnValue({
      data: { user_email: 'jane@gmail.com' },
      isFetched: true,
      refetch: refetchUserSignUp,
    } as unknown as ReturnType<typeof useUserSignUp>)
    view.rerender(
      <OnboardingCard step={1}>
        <OnboardingProfile />
      </OnboardingCard>
    )

    await waitFor(() =>
      expect(posthog.capture).toHaveBeenCalledWith('onboarding_profile_viewed', {
        auth_provider: 'unknown',
        email_class: 'personal',
        entry_referrer_domain: null,
      })
    )
  })
})
