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
import { captureAuthEntryReferrer, useAuth } from '@qovery/shared/auth'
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
const createUserSignUp = jest.fn()
const navigate = jest.fn()
const refetchUserSignUp = jest.fn()
const SignupFixtureContext = createContext<ReturnType<typeof useUserSignUp>['data']>(undefined)
const authLogout = jest.fn()

// Profile funnel events (onboarding_*) are covered separately from the completion events.
const completionEvents = () =>
  jest
    .mocked(posthog.capture)
    .mock.calls.map(([event]) => event)
    .filter((event) => !event.startsWith('onboarding_'))

async function submitAndExpectError(userEvent: ReturnType<typeof renderProfile>['userEvent'], message: string) {
  const continueButton = screen.getByRole('button', { name: 'Continue' })
  expect(continueButton).toBeEnabled()
  await userEvent.click(continueButton)
  expect(await screen.findByText(message)).toBeInTheDocument()
  await waitFor(() => expect(continueButton).toBeEnabled())
  expect(createUserSignUp).not.toHaveBeenCalled()
  expect(createOrganization).not.toHaveBeenCalled()
}

function renderProfile() {
  return renderWithProviders(
    <OnboardingCard step={1}>
      <OnboardingProfile />
    </OnboardingCard>
  )
}

async function renderFilledProfile(values: Record<string, string> = {}) {
  const result = renderProfile()
  const fields = {
    'Full name': values.full_name ?? 'John Doe',
    Email: values.user_email ?? 'john@acme.com',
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
      'organization_name',
      'phone',
    ])
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled())
  })

  it.each([
    ['Full name', 'full_name', 'John Doe', 'Please enter your first and last name.'],
    ['Email', 'user_email', 'john@acme.com', 'Please enter your email.'],
  ])('requires a non-blank %s', async (label, field, validValue, message) => {
    const { userEvent } = await renderFilledProfile({ [field]: '   ' })
    await submitAndExpectError(userEvent, message)
    expect(screen.getByLabelText(label)).toHaveFocus()

    await userEvent.clear(screen.getByLabelText(label))
    await userEvent.type(screen.getByLabelText(label), validValue)
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))

    await waitFor(() => expect(createOrganization).toHaveBeenCalledTimes(1))
  })

  it.each(['invalid', 'sam@acme..com', 'sam@-acme.com'])('rejects an invalid email %j', async (email) => {
    const { userEvent } = await renderFilledProfile()
    await userEvent.clear(screen.getByLabelText('Email'))
    await userEvent.type(screen.getByLabelText('Email'), email)
    await submitAndExpectError(userEvent, 'Please enter a valid email address.')
    await userEvent.clear(screen.getByLabelText('Email'))
    await userEvent.type(screen.getByLabelText('Email'), 'john@acme.com')
    await waitFor(() => expect(screen.queryByText('Please enter a valid email address.')).not.toBeInTheDocument())
  })

  it('requires both parts of the name for the signup API', async () => {
    const { userEvent } = await renderFilledProfile({ full_name: 'John' })
    await submitAndExpectError(userEvent, 'Please enter your first and last name.')

    await userEvent.type(screen.getByLabelText('Full name'), ' van Doe')

    await waitFor(() => expect(screen.queryByText('Please enter your first and last name.')).not.toBeInTheDocument())
  })

  it.each(['       ', '+++++++', '()-- ++', '+33 12 34'])('rejects phone %j without seven digits', async (phone) => {
    const { userEvent } = await renderFilledProfile()
    await userEvent.type(screen.getByLabelText('Phone number (optional)'), phone)
    await submitAndExpectError(userEvent, 'Please enter a valid phone number.')
    await userEvent.clear(screen.getByLabelText('Phone number (optional)'))
    await userEvent.type(screen.getByLabelText('Phone number (optional)'), '+1 (234) 567')
    await waitFor(() => expect(screen.queryByText('Please enter a valid phone number.')).not.toBeInTheDocument())
  })

  it('keeps phone optional but validates a supplied number', async () => {
    const { userEvent } = await renderFilledProfile()
    expect(screen.getByLabelText('Phone number (optional)')).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText('Phone number (optional)'), 'invalid')
    await submitAndExpectError(userEvent, 'Please enter a valid phone number.')
    expect(screen.getByLabelText('Phone number (optional)')).toHaveFocus()

    await userEvent.clear(screen.getByLabelText('Phone number (optional)'))
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(createOrganization).toHaveBeenCalledTimes(1))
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
    } as unknown as ReturnType<typeof useAuth>)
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

  it('clears the organization name error when a company edit fills it again', async () => {
    const { userEvent } = await fillProfile()
    await userEvent.clear(screen.getByLabelText('Organization name'))
    expect(await screen.findByText('Please enter your organization name.')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Company name (optional)'), ' Inc')
    expect(screen.getByLabelText('Organization name')).toHaveValue('Acme Corp  Inc')
    await waitFor(() => expect(screen.queryByText('Please enter your organization name.')).not.toBeInTheDocument())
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
    await submitAndExpectError(
      userEvent,
      name.trim() ? 'Please choose an organization name other than "test".' : 'Please enter your organization name.'
    )
    expect(organization).toHaveFocus()
    await userEvent.type(organization, ' workspace')
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(createOrganization).toHaveBeenCalledTimes(1))
  })

  it('uses the entered email and organization name independently of the company name', async () => {
    jest.mocked(useAuth).mockReturnValue({
      getAccessTokenSilently: refreshToken,
      user: { sub: 'user-1', name: 'John Doe' },
    } as ReturnType<typeof useAuth>)
    const { userEvent } = renderProfile()
    expect(screen.getByLabelText('Email')).toHaveValue('')
    await userEvent.type(screen.getByLabelText('Company name (optional)'), 'Acme Corp')
    await userEvent.clear(screen.getByLabelText('Organization name'))
    await userEvent.type(screen.getByLabelText('Organization name'), 'My workspace')
    await submitAndExpectError(userEvent, 'Please enter your email.')
    expect(screen.getByLabelText('Email')).toHaveFocus()
    await userEvent.type(screen.getByLabelText('Email'), 'edited@acme.com')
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
    expect(completionEvents()).toHaveLength(3)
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
    ['Email', 'updated@acme.com', { user_email: 'updated@acme.com' }],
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
    expect(completionEvents()).toEqual([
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
    expect(screen.getByLabelText('Email')).toHaveValue('john@acme.com')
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

  it.each(['gmail.com', 'gmail.co', 'proton.me', 'HOTMAIL.COM', '10minutemail.co.za'])(
    'accepts a personal email domain (%s) without deriving the organization name from it',
    async (domain) => {
      jest.mocked(useAuth).mockReturnValue({
        getAccessTokenSilently: refreshToken,
        user: { sub: 'user-1', name: 'John Doe', email: `john@${domain}` },
      } as ReturnType<typeof useAuth>)
      const { userEvent } = renderProfile()
      expect(screen.getByLabelText('Email')).toHaveValue(`john@${domain}`)
      expect(screen.getByLabelText('Organization name')).toHaveValue('')
      expect(screen.queryByText('Please enter your professional email address.')).not.toBeInTheDocument()
      await userEvent.type(screen.getByLabelText('Company name (optional)'), 'Acme')
      await userEvent.click(screen.getByRole('button', { name: 'Continue' }))

      await waitFor(() => expect(navigate).toHaveBeenCalled())
      expect(createUserSignUp).toHaveBeenCalledWith(expect.objectContaining({ user_email: `john@${domain}` }))
      expect(createOrganization).toHaveBeenCalledWith({
        organizationRequest: { name: 'Acme', plan: PlanEnum.SCALE_2026, admin_emails: [`john@${domain}`] },
      })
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
    await userEvent.clear(screen.getByLabelText('Email'))
    await userEvent.type(screen.getByLabelText('Email'), 'edited@acme.com')
    await userEvent.clear(screen.getByLabelText('Organization name'))
    await userEvent.type(screen.getByLabelText('Organization name'), 'Edited workspace')
    await userEvent.type(screen.getByLabelText('Phone number (optional)'), '+33123456789')

    await userEvent.click(screen.getByRole('button', { name: 'Load signup' }))

    await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled())
    expect(screen.getByLabelText('Full name')).toHaveValue('Edited Name')
    expect(screen.getByLabelText('Company name (optional)')).toHaveValue('Edited company')
    expect(screen.getByLabelText('Email')).toHaveValue('edited@acme.com')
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
    expect(completionEvents()).toEqual([])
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
    expect(completionEvents()).toEqual([])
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
    expect(completionEvents()).toEqual([])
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
  describe('fewer blockers', () => {
    function mockToken(user: Record<string, string>) {
      jest.mocked(useAuth).mockReturnValue({
        getAccessTokenSilently: refreshToken,
        authLogout,
        user: { sub: 'user-1', ...user },
      } as unknown as ReturnType<typeof useAuth>)
    }

    it('keeps Continue enabled, shows every error inline and focuses the first invalid field', async () => {
      mockToken({})
      const { userEvent } = renderProfile()
      const continueButton = screen.getByRole('button', { name: 'Continue' })
      expect(continueButton).toBeEnabled()

      await userEvent.click(continueButton)

      expect(await screen.findByText('Please enter your first and last name.')).toBeInTheDocument()
      expect(screen.getByText('Please enter your email.')).toBeInTheDocument()
      expect(screen.getByText('Please enter your organization name.')).toBeInTheDocument()
      expect(screen.queryByText('Please enter your company name.')).not.toBeInTheDocument()
      const fullName = screen.getByLabelText('Full name')
      expect(fullName).toHaveFocus()
      expect(fullName).toBeInvalid()
      expect(fullName).toHaveAccessibleDescription('Please enter your first and last name.')
      expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('Please enter your email.')
      expect(screen.getByLabelText('Organization name')).toHaveAccessibleDescription(
        'Please enter your organization name.'
      )
      await waitFor(() => expect(continueButton).toBeEnabled())
      expect(createOrganization).not.toHaveBeenCalled()
      expect(posthog.capture).toHaveBeenCalledWith('onboarding_profile_submit_attempted', {
        valid: false,
        error_fields: ['full_name', 'user_email', 'organization_name'],
      })
      expect(posthog.capture).toHaveBeenCalledWith('onboarding_profile_field_error', {
        field: 'full_name',
        code: 'required',
      })
      expect(posthog.capture).toHaveBeenCalledWith('onboarding_profile_field_error', {
        field: 'user_email',
        code: 'required',
      })
      expect(posthog.capture).toHaveBeenCalledWith('onboarding_profile_field_error', {
        field: 'organization_name',
        code: 'required',
      })
    })

    it('reports field error codes for invalid emails and single names', async () => {
      mockToken({ name: 'John', email: 'john@acme' })
      const { userEvent } = renderProfile()
      await userEvent.click(screen.getByRole('button', { name: 'Continue' }))

      await waitFor(() =>
        expect(posthog.capture).toHaveBeenCalledWith('onboarding_profile_field_error', {
          field: 'user_email',
          code: 'invalid_email',
        })
      )
      expect(posthog.capture).toHaveBeenCalledWith('onboarding_profile_field_error', {
        field: 'full_name',
        code: 'missing_last_name',
      })
      const fullName = screen.getByLabelText('Full name')
      expect(fullName).toHaveFocus()
      await userEvent.type(fullName, ' Doe')
      expect(fullName).toBeValid()
      expect(fullName).not.toHaveAttribute('aria-describedby')
    })

    it('tracks the profile view once with the original auth entry domain', () => {
      const referrer = jest.spyOn(Document.prototype, 'referrer', 'get').mockReturnValue('https://qovery.com/signup')
      captureAuthEntryReferrer()
      referrer.mockReturnValue('https://auth.example.com/callback')
      mockToken({ sub: 'google-oauth2|123', name: 'John Doe', email: 'john@acme.com' })
      renderProfile()
      expect(posthog.capture).toHaveBeenCalledTimes(1)
      expect(posthog.capture).toHaveBeenCalledWith('onboarding_profile_viewed', {
        auth_provider: 'google-oauth2',
        email_class: 'company',
        entry_referrer_domain: 'qovery.com',
      })
    })

    it.each([
      ['john@gmail.com', 'personal'],
      ['john@aol.co.uk', 'personal'],
      ['john@google.com', 'company'],
      ['sam@-acme.com', 'unknown'],
      ['', 'unknown'],
      ['john@acme', 'unknown'],
    ])('classifies the token email %j as %s', (email, emailClass) => {
      mockToken({ sub: 'github|1', name: 'John Doe', email })
      renderProfile()
      expect(posthog.capture).toHaveBeenCalledWith(
        'onboarding_profile_viewed',
        expect.objectContaining({ auth_provider: 'github', email_class: emailClass })
      )
    })

    it('prefills the organization name from the email domain when the company is empty', async () => {
      const { userEvent } = renderProfile()
      const organization = screen.getByLabelText('Organization name')
      expect(organization).toHaveValue('acme')
      expect(screen.getByText('You can change it later.')).toBeInTheDocument()

      await userEvent.clear(screen.getByLabelText('Email'))
      await userEvent.type(screen.getByLabelText('Email'), 'john@eu.globex.co.uk')
      expect(organization).toHaveValue('globex')

      await userEvent.type(screen.getByLabelText('Company name (optional)'), 'Globex Corporation')
      expect(organization).toHaveValue('Globex Corporation')

      await userEvent.clear(screen.getByLabelText('Company name (optional)'))
      expect(organization).toHaveValue('globex')
    })

    it('does not show an organization name error before submit when the suggestion empties', async () => {
      const { userEvent } = renderProfile()
      await userEvent.clear(screen.getByLabelText('Email'))
      await userEvent.type(screen.getByLabelText('Email'), 'john@gmail.com')
      expect(screen.getByLabelText('Organization name')).toHaveValue('')
      expect(screen.queryByText('Please enter your organization name.')).not.toBeInTheDocument()
    })

    it('stops deriving the organization name once the user edits it', async () => {
      const { userEvent } = renderProfile()
      const organization = screen.getByLabelText('Organization name')
      await userEvent.clear(organization)
      await userEvent.type(organization, 'Platform team')

      await userEvent.type(screen.getByLabelText('Company name (optional)'), 'Acme Corp')
      await userEvent.clear(screen.getByLabelText('Email'))
      await userEvent.type(screen.getByLabelText('Email'), 'john@globex.com')

      expect(organization).toHaveValue('Platform team')
    })

    it('does not rename an organization created by a partial submission when the company changes', async () => {
      refreshToken.mockRejectedValueOnce(new Error('Token refresh failed'))
      const { userEvent } = renderProfile()
      await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
      await waitFor(() => expect(createOrganization).toHaveBeenCalledTimes(1))
      await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled())

      await userEvent.type(screen.getByLabelText('Company name (optional)'), 'Acme Corp')
      expect(screen.getByLabelText('Organization name')).toHaveValue('acme')

      await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
      await waitFor(() => expect(navigate).toHaveBeenCalled())
      expect(editOrganization).not.toHaveBeenCalled()
      expect(createOrganization).toHaveBeenCalledTimes(1)
    })

    it('does not overwrite a restored organization name', async () => {
      const { userEvent } = renderSavedProfile()
      await userEvent.clear(screen.getByLabelText('Company name (optional)'))
      await userEvent.type(screen.getByLabelText('Company name (optional)'), 'Another company')
      expect(screen.getByLabelText('Organization name')).toHaveValue(savedProfile.organization_name)
    })

    it('creates the organization without a company name', async () => {
      const { userEvent } = renderProfile()
      expect(screen.getByLabelText('Company name (optional)')).toHaveValue('')

      await userEvent.click(screen.getByRole('button', { name: 'Continue' }))

      await waitFor(() => expect(navigate).toHaveBeenCalled())
      expect(createUserSignUp).toHaveBeenCalledWith(expect.objectContaining({ company_name: '' }))
      expect(createOrganization).toHaveBeenCalledWith({
        organizationRequest: { name: 'acme', plan: PlanEnum.SCALE_2026, admin_emails: ['john@acme.com'] },
      })
      expect(posthog.capture).toHaveBeenCalledWith('onboarding_profile_submit_attempted', {
        valid: true,
        error_fields: [],
      })
    })

    it('explains how to join an existing team without creating anything, and offers to sign out', async () => {
      const { userEvent } = renderProfile()
      const joinTeam = screen.getByRole('button', { name: 'Joining an existing team?' })
      expect(joinTeam).toHaveAttribute('aria-expanded', 'false')
      expect(joinTeam).not.toHaveAttribute('aria-controls')
      expect(screen.queryByText(/Ask an admin of your organization to invite you/)).not.toBeInTheDocument()

      await userEvent.click(joinTeam)

      expect(joinTeam).toHaveAttribute('aria-expanded', 'true')
      expect(joinTeam).toHaveAttribute('aria-controls', 'onboarding-join-team')
      expect(
        screen.getByText(
          "Your team is already on Qovery? Ask an admin of your organization to invite you, then open the invite link from your inbox. Check your spam folder if you can't find it."
        )
      ).toBeInTheDocument()
      expect(posthog.capture).toHaveBeenCalledWith('onboarding_join_existing_team_clicked')
      expect(createOrganization).not.toHaveBeenCalled()
      expect(createUserSignUp).not.toHaveBeenCalled()
      expect(navigate).not.toHaveBeenCalled()

      await userEvent.click(screen.getByRole('button', { name: 'Sign out' }))
      expect(authLogout).toHaveBeenCalledTimes(1)
    })
  })
})
