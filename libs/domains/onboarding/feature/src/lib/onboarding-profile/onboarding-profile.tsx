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
import { InputText, toast, toastError } from '@qovery/shared/ui'
import { getStoredUtmParams, useDocumentTitle } from '@qovery/shared/util-hooks'
import { OnboardingForm } from '../onboarding-form/onboarding-form'
import { pushToDataLayer } from '../utils/data-layer'
import { suggestedOrganizationName } from '../utils/organization-name'
import {
  type PendingOnboarding,
  type ProfileFormValues,
  readPendingOnboarding,
  savePendingOnboarding,
} from '../utils/pending-onboarding'
import { isPersonalEmail } from '../utils/personal-email-domains'

// Shared by the email field validation and the analytics email class.
const EMAIL_PATTERN = /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i

// Visual order of the fields: the first invalid one gets the focus on submit.
const FIELD_ORDER = ['full_name', 'user_email', 'company_name', 'organization_name', 'phone'] as const

const ERROR_CODES: Partial<Record<keyof ProfileFormValues, Record<string, string>>> = {
  user_email: { pattern: 'invalid_email' },
  organization_name: { validate: 'required', pattern: 'reserved_name' },
  phone: { pattern: 'invalid_phone' },
}

// Personal emails are accepted; the class only keeps the funnel segmentable.
function emailClass(email: string) {
  if (!EMAIL_PATTERN.test(email)) return 'unknown'
  return isPersonalEmail(email) ? 'personal' : 'company'
}

function referrerDomain() {
  try {
    return document.referrer ? new URL(document.referrer).hostname : null
  } catch {
    return null
  }
}

export function OnboardingProfile() {
  const auth = useAuth()
  return <OnboardingProfileForm key={auth.user?.sub} auth={auth} />
}

function OnboardingProfileForm({ auth }: { auth: ReturnType<typeof useAuth> }) {
  useDocumentTitle('Onboarding Profile - Qovery')
  const navigate = useNavigate()
  const { user, getAccessTokenSilently } = auth

  const submissionInFlight = useRef(false)
  const [submitting, setSubmitting] = useState(false)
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
  const { data: userSignUp, refetch: refetchUserSignUp } = useUserSignUp()
  const { mutateAsync: createUserSignUp } = useCreateUserSignUp()

  const defaultEmail = user?.email?.trim() || userSignUp?.user_email?.trim() || ''
  // A restored or hand-typed organization name is the user's choice: stop deriving it.
  const organizationNameEdited = useRef(Boolean(initialPending))
  const [showJoinTeam, setShowJoinTeam] = useState(false)

  const viewTracked = useRef(false)
  useEffect(() => {
    if (viewTracked.current) return
    viewTracked.current = true
    posthog.capture('onboarding_profile_viewed', {
      auth_provider: user?.sub?.split('|')[0] ?? null,
      email_class: emailClass(defaultEmail),
      entry_referrer_domain: referrerDomain(),
    })
    // Track the first render only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const methods = useForm<ProfileFormValues>({
    mode: 'onChange',
    shouldFocusError: false,
    resetOptions: { keepDirtyValues: true },
    defaultValues: initialPending
      ? { ...initialPending.profile, user_email: initialPending.profile.user_email || defaultEmail }
      : undefined,
    values: initialPending
      ? undefined
      : {
          full_name: user?.name?.trim() || [userSignUp?.first_name, userSignUp?.last_name].filter(Boolean).join(' '),
          user_email: defaultEmail,
          organization_name: suggestedOrganizationName(userSignUp?.company_name ?? '', defaultEmail),
          company_name: userSignUp?.company_name ?? '',
          phone: '',
        },
  })

  const syncOrganizationName = (companyName: string, email: string) => {
    // Once an organization exists, its name changes only when the user edits it.
    if (organizationNameEdited.current || pending) return
    const organizationName = suggestedOrganizationName(companyName, email)
    if (organizationName === methods.getValues('organization_name')) return
    // Revalidate only to refresh an error already shown, never to show a new one before submit.
    methods.setValue('organization_name', organizationName, {
      shouldDirty: true,
      shouldValidate: Boolean(methods.getFieldState('organization_name').error),
    })
  }

  const onInvalid = (errors: FieldErrors<ProfileFormValues>) => {
    const errorFields = FIELD_ORDER.filter((field) => errors[field])
    posthog.capture('onboarding_profile_submit_attempted', { valid: false, error_fields: errorFields })
    for (const field of errorFields) {
      const type = String(errors[field]?.type ?? 'invalid')
      const code =
        field === 'full_name' && type === 'validate'
          ? methods.getValues('full_name').trim()
            ? 'missing_last_name'
            : 'required'
          : ERROR_CODES[field]?.[type] ?? type
      posthog.capture('onboarding_profile_field_error', { field, code })
    }
    if (errorFields[0]) methods.setFocus(errorFields[0])
  }

  const onSubmit = methods.handleSubmit(async (data) => {
    const userEmail = data.user_email.trim()
    if (!userEmail || submissionInFlight.current) return
    posthog.capture('onboarding_profile_submit_attempted', { valid: true, error_fields: [] })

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
          use_cases: userSignUp?.user_questions ? userSignUp.user_questions.split(',') : [],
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
  }, onInvalid)

  const toggleJoinTeam = () => {
    if (!showJoinTeam) posthog.capture('onboarding_join_existing_team_clicked')
    setShowJoinTeam(!showJoinTeam)
  }

  return (
    <FormProvider {...methods}>
      <OnboardingForm
        title="Create your organization"
        description="Tell us more about yourself"
        onSubmit={onSubmit}
        loading={submitting || methods.formState.isSubmitting}
        footer={
          <div className="flex flex-col items-center gap-2 pt-2 text-center text-sm">
            <button
              type="button"
              onClick={toggleJoinTeam}
              aria-expanded={showJoinTeam}
              aria-controls={showJoinTeam ? 'onboarding-join-team' : undefined}
              className="focus-visible:ring-brand rounded font-medium text-neutral-subtle underline-offset-2 hover:text-neutral hover:underline focus-visible:outline-none focus-visible:ring-2"
            >
              Joining an existing team?
            </button>
            {showJoinTeam && (
              <div id="onboarding-join-team" className="flex flex-col items-center gap-2 text-neutral-subtle">
                <p>
                  Your team is already on Qovery? Ask an admin of your organization to invite you, then open the invite
                  link from your inbox. Check your spam folder if you can't find it.
                </p>
                <button
                  type="button"
                  onClick={() => auth.authLogout()}
                  className="focus-visible:ring-brand rounded font-medium text-neutral underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2"
                >
                  Sign out
                </button>
              </div>
            )}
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
            <InputText {...field} readOnly={submitting} label="Full name" autoComplete="name" error={error?.message} />
          )}
        />
        <Controller
          name="user_email"
          control={methods.control}
          rules={{
            required: 'Please enter your email.',
            pattern: {
              value: EMAIL_PATTERN,
              message: 'Please enter a valid email address.',
            },
          }}
          render={({ field, fieldState: { error } }) => (
            <InputText
              {...field}
              readOnly={submitting}
              onChange={(event) => {
                syncOrganizationName(methods.getValues('company_name'), event.target.value)
                field.onChange(event)
              }}
              type="email"
              label="Email"
              autoComplete="email"
              error={error?.message}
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
                syncOrganizationName(event.target.value, methods.getValues('user_email'))
                field.onChange(event)
              }}
              label="Company name (optional)"
              autoComplete="organization"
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
              onChange={(event) => {
                organizationNameEdited.current = event.target.value.trim() !== ''
                field.onChange(event)
              }}
              label="Organization name"
              hint="You can change it later."
              error={
                field.value.trim().toLowerCase() === 'test'
                  ? 'Please choose an organization name other than "test".'
                  : error?.message
              }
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
      </OnboardingForm>
    </FormProvider>
  )
}
