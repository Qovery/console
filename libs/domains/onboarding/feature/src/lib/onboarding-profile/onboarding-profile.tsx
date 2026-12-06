import { useNavigate } from '@tanstack/react-router'
import posthog from 'posthog-js'
import { TypeOfUseEnum } from 'qovery-typescript-axios'
import { useEffect, useRef, useState } from 'react'
import { Controller, type FieldErrors, FormProvider, useForm } from 'react-hook-form'
import {
  DEFAULT_PLAN,
  useCreateOrganization,
  useEditOrganization,
  useOrganization,
  useOrganizations,
} from '@qovery/domains/organizations/feature'
import { useCreateProject } from '@qovery/domains/projects/feature'
import { useCreateUserSignUp, useUserSignUp } from '@qovery/domains/users-sign-up/feature'
import { useAuth } from '@qovery/shared/auth'
import { Button, InputText, toast, toastError } from '@qovery/shared/ui'
import { getStoredUtmParams, useDocumentTitle } from '@qovery/shared/util-hooks'
import { OnboardingForm } from '../onboarding-form/onboarding-form'
import { pushToDataLayer } from '../utils/data-layer'
import {
  type PendingOnboarding,
  type ProfileFormValues,
  readPendingOnboarding,
  savePendingOnboarding,
} from '../utils/pending-onboarding'
import { isPersonalEmail } from '../utils/personal-email-domains'
import { organizationNameForCompany, suggestedOrganizationName } from '../utils/suggested-organization-name'
import {
  authProviderFromSubject,
  emailClass,
  entryReferrerDomain,
  profileErrorFields,
  profileFieldErrorCode,
  trackOnboardingProfileFieldError,
  trackOnboardingProfileJoinTeamClicked,
  trackOnboardingProfileSubmitAttempted,
  trackOnboardingProfileViewed,
} from './onboarding-profile-tracking'

export function OnboardingProfile() {
  const auth = useAuth()
  return <OnboardingProfileForm key={auth.user?.sub} auth={auth} />
}

function OnboardingProfileForm({ auth }: { auth: ReturnType<typeof useAuth> }) {
  useDocumentTitle('Onboarding Profile - Qovery')
  const navigate = useNavigate()
  const { user, getAccessTokenSilently, authLogout } = auth

  const submissionInFlight = useRef(false)
  const [submitting, setSubmitting] = useState(false)
  const [joiningTeam, setJoiningTeam] = useState(false)
  // Keep restored defaults stable: saving progress must not reset a running submission.
  const [initialPending] = useState(() => readPendingOnboarding(user?.sub))
  const [pending, setPending] = useState(initialPending)
  const updatePending = (value: PendingOnboarding | undefined) => {
    savePendingOnboarding(user?.sub, value)
    setPending(value)
  }
  const { mutateAsync: createProject } = useCreateProject({ silently: true })
  const { mutateAsync: createOrganization } = useCreateOrganization()
  const { mutateAsync: editOrganization } = useEditOrganization()
  const { refetch: refetchOrganization } = useOrganization({
    organizationId: pending?.organizationId ?? '',
    enabled: false,
  })
  const { refetch: refetchOrganizations } = useOrganizations({ enabled: false })
  const { data: userSignUp, refetch: refetchUserSignUp, isFetched: isUserSignUpFetched } = useUserSignUp()
  const { mutateAsync: createUserSignUp } = useCreateUserSignUp()

  const tokenEmail = user?.email?.trim() || ''
  const defaultEmail = tokenEmail || userSignUp?.user_email?.trim() || ''
  const defaultFullName =
    user?.name?.trim() || [userSignUp?.first_name, userSignUp?.last_name].filter(Boolean).join(' ')
  const defaultCompanyName = userSignUp?.company_name ?? ''
  const profileViewTracked = useRef(false)
  // Follow the company name until the user edits the organization name, including after they edit it back.
  const organizationNameCustomized = useRef(Boolean(initialPending))

  useEffect(() => {
    if (profileViewTracked.current) return
    // A saved signup email can arrive after the first paint. Wait for it when the token has none.
    if (!tokenEmail && !isUserSignUpFetched) return
    profileViewTracked.current = true
    trackOnboardingProfileViewed({
      auth_provider: authProviderFromSubject(user?.sub),
      email_class: emailClass(defaultEmail),
      entry_referrer_domain: entryReferrerDomain(),
    })
  }, [defaultEmail, isUserSignUpFetched, tokenEmail, user?.sub])

  const methods = useForm<ProfileFormValues>({
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    resetOptions: { keepDirtyValues: true },
    defaultValues: initialPending
      ? { ...initialPending.profile, user_email: initialPending.profile.user_email || defaultEmail }
      : undefined,
    values: initialPending
      ? undefined
      : {
          full_name: defaultFullName,
          user_email: defaultEmail,
          organization_name: defaultCompanyName.trim()
            ? defaultCompanyName
            : suggestedOrganizationName({ fullName: defaultFullName, email: defaultEmail }),
          company_name: defaultCompanyName,
          phone: '',
        },
  })

  const syncOrganizationName = ({
    companyName = methods.getValues('company_name'),
    fullName = methods.getValues('full_name'),
    email = methods.getValues('user_email'),
  }: {
    companyName?: string
    fullName?: string
    email?: string
  } = {}) => {
    if (organizationNameCustomized.current || pending) return
    const next = organizationNameForCompany({ companyName, fullName, email })
    if (methods.getValues('organization_name') === next) return
    methods.setValue('organization_name', next, {
      shouldDirty: true,
      shouldValidate: methods.formState.isSubmitted,
    })
  }

  const reportInvalid = (errors: FieldErrors<ProfileFormValues>) => {
    const errorFields = profileErrorFields(errors)
    trackOnboardingProfileSubmitAttempted({ valid: false, error_fields: errorFields })
    for (const field of errorFields) {
      trackOnboardingProfileFieldError({
        field,
        code: profileFieldErrorCode(errors[field]?.message),
      })
    }
  }

  const onSubmit = methods.handleSubmit(async (data) => {
    const userEmail = data.user_email.trim()
    if (!userEmail || submissionInFlight.current) return

    trackOnboardingProfileSubmitAttempted({ valid: true, error_fields: [] })
    submissionInFlight.current = true
    setSubmitting(true)

    const [firstName, ...lastName] = data.full_name.trim().split(/\s+/)
    let organizationId = pending?.organizationId
    let progress = pending

    const saveProfile = async () => {
      await createUserSignUp({
        ...userSignUp,
        first_name: firstName,
        last_name: lastName.join(' '),
        user_email: userEmail,
        company_name: data.company_name.trim(),
        type_of_use: userSignUp?.type_of_use ?? TypeOfUseEnum.WORK,
        phone: data.phone,
        qovery_usage: userSignUp?.qovery_usage ?? '',
        current_step: userSignUp?.current_step ?? 'project',
      })

      await refetchUserSignUp({ throwOnError: true, cancelRefetch: false })
    }

    try {
      if (progress?.completionTracked) {
        const { data: organizations, isError } = await refetchOrganizations({ cancelRefetch: false })
        if (isError || !organizations) {
          toastError(new Error('Unable to load your organizations. Please try again.'))
          return
        }
        if (!organizations.some((organization) => organization.id === organizationId)) {
          organizationId = undefined
          progress = undefined
        }
      }
      if (progress && organizationId) {
        const previousProfile = progress.profile
        const profileChanged = (['full_name', 'user_email', 'company_name', 'phone'] as const).some(
          (field) => data[field].trim() !== previousProfile[field].trim()
        )
        if (profileChanged) {
          await saveProfile()
          progress = { ...progress, profile: { ...data, organization_name: progress.profile.organization_name } }
          updatePending(progress)
        }
        if (data.organization_name.trim() !== progress.profile.organization_name.trim()) {
          const { data: organization, isError } = await refetchOrganization({ cancelRefetch: false })
          if (isError || !organization) {
            toastError(new Error('Unable to load your organization. Please try again.'))
            return
          }
          await editOrganization({
            organizationId,
            organizationRequest: {
              ...organization,
              description: organization.description ?? '',
              name: data.organization_name.trim(),
            },
          })
          progress = { ...progress, profile: { ...progress.profile, organization_name: data.organization_name } }
          updatePending(progress)
        }
      }

      // Back returns to the completed profile; only resume the next step.
      if (progress?.projectId && progress.completionTracked) {
        await navigate({
          to: '/onboarding/organization/$organizationId/cluster',
          params: { organizationId: progress.organizationId },
        })
        return
      }

      if (!organizationId) {
        await saveProfile()

        const organization = await createOrganization({
          organizationRequest: {
            name: data.organization_name.trim() || data.company_name.trim(),
            plan: DEFAULT_PLAN,
            admin_emails: [userEmail],
          },
        })
        organizationId = organization.id
        progress = { organizationId: organization.id, profile: data }
        updatePending(progress)
      }

      try {
        await getAccessTokenSilently({ cacheMode: 'off' })
      } catch (error) {
        toastError(error as Error)
        return
      }

      if (!progress?.projectId) {
        const project = await createProject({ organizationId, projectRequest: { name: 'main' } })
        progress = { organizationId, profile: data, projectId: project.id }
        updatePending(progress)
      }

      if (!progress.completionTracked) {
        posthog.capture('onboarding-tailor-experience-completed', {
          first_name: firstName,
          last_name: lastName.join(' '),
          company_name: data.company_name.trim(),
          phone: data.phone,
        })

        posthog.capture('onboarding-organization-created', {
          plan: DEFAULT_PLAN,
          first_name: firstName,
          last_name: lastName.join(' '),
          company_name: data.company_name.trim(),
          phone: data.phone,
        })
        posthog.capture('user-signed-up', {
          email: userEmail,
          first_name: firstName,
          last_name: lastName.join(' '),
          company: data.company_name.trim(),
          job_title: userSignUp?.user_role ?? '',
          phone: data.phone,
          organization_id: organizationId,
          signup_source: 'Console',
          ...getStoredUtmParams(),
        })
        pushToDataLayer({ event: 'onboarding-organization-created', plan: DEFAULT_PLAN })
        updatePending({ ...progress, completionTracked: true })
      }
      await navigate({ to: '/onboarding/organization/$organizationId/cluster', params: { organizationId } })
      toast('success', 'Your organization has been created')
    } catch (error) {
      console.error(error)
    } finally {
      submissionInFlight.current = false
      setSubmitting(false)
    }
  }, reportInvalid)

  const signOut = () => {
    void Promise.resolve(authLogout()).catch((error: unknown) => console.error(error))
  }

  if (joiningTeam) {
    return (
      <OnboardingForm
        title="Joining an existing team?"
        description="Your admin needs to invite you. Check your inbox for the invite email. This page does not create an organization."
        onSubmit={() => undefined}
        hideSubmit
        footer={
          <div className="flex flex-col gap-2">
            <Button
              type="button"
              size="lg"
              color="neutral"
              variant="outline"
              className="w-full justify-center text-base font-medium"
              onClick={() => setJoiningTeam(false)}
            >
              Create an organization instead
            </Button>
            <Button
              type="button"
              variant="plain"
              color="neutral"
              size="md"
              className="w-full justify-center"
              onClick={signOut}
            >
              Sign out
            </Button>
          </div>
        }
      />
    )
  }

  return (
    <FormProvider {...methods}>
      <OnboardingForm
        title="Create your organization"
        description="Tell us more about yourself"
        onSubmit={onSubmit}
        loading={submitting || methods.formState.isSubmitting}
        footer={
          <div className="flex flex-col gap-1">
            <Button
              type="button"
              variant="plain"
              color="brand"
              size="md"
              className="w-full justify-center"
              disabled={submitting}
              onClick={() => {
                trackOnboardingProfileJoinTeamClicked()
                setJoiningTeam(true)
              }}
            >
              Joining an existing team?
            </Button>
            <Button
              type="button"
              variant="plain"
              color="neutral"
              size="md"
              className="w-full justify-center"
              onClick={signOut}
            >
              Sign out
            </Button>
          </div>
        }
      >
        <Controller
          name="full_name"
          control={methods.control}
          rules={{
            validate: (value) => value.trim().split(/\s+/).length >= 2 || 'Please enter your first and last name.',
          }}
          render={({ field, fieldState: { error } }) => (
            <InputText
              {...field}
              readOnly={submitting}
              label="Full name"
              autoComplete="name"
              error={error?.message}
              onChange={(event) => {
                field.onChange(event)
                syncOrganizationName({ fullName: event.target.value })
              }}
            />
          )}
        />
        <Controller
          name="user_email"
          control={methods.control}
          rules={{
            required: 'Please enter your work email.',
            validate: (value) => !isPersonalEmail(value.trim()) || 'Please enter your professional email address.',
            pattern: {
              value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
              message: 'Please enter a valid email address.',
            },
          }}
          render={({ field, fieldState: { error } }) => (
            <InputText
              {...field}
              readOnly={submitting}
              type="email"
              label="Work email"
              autoComplete="email"
              error={error?.message}
              onChange={(event) => {
                field.onChange(event)
                syncOrganizationName({ email: event.target.value })
              }}
            />
          )}
        />
        <Controller
          name="company_name"
          control={methods.control}
          render={({ field, fieldState: { error } }) => (
            <InputText
              {...field}
              readOnly={submitting}
              onChange={(event) => {
                field.onChange(event)
                syncOrganizationName({ companyName: event.target.value })
              }}
              label="Company name (optional)"
              autoComplete="organization"
              error={error?.message}
            />
          )}
        />
        <Controller
          name="phone"
          control={methods.control}
          rules={{
            pattern: {
              value: /^(?=(?:\D*\d){7})[\d\s+\-()]+$/,
              message: 'Please enter a valid phone number.',
            },
          }}
          render={({ field, fieldState: { error } }) => (
            <InputText
              {...field}
              readOnly={submitting}
              label="Phone number (optional)"
              autoComplete="tel"
              error={error?.message}
            />
          )}
        />
        <Controller
          name="organization_name"
          control={methods.control}
          rules={{
            validate: (value) => !!value.trim() || 'Please enter your organization name.',
            pattern: {
              value: /^(?!\s*test\s*$)/i,
              message: 'Please choose an organization name other than "test".',
            },
          }}
          render={({ field, fieldState: { error } }) => (
            <InputText
              {...field}
              readOnly={submitting}
              label="Organization name"
              error={error?.message}
              onChange={(event) => {
                organizationNameCustomized.current = true
                field.onChange(event)
              }}
            />
          )}
        />
      </OnboardingForm>
    </FormProvider>
  )
}
