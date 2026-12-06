import posthog from 'posthog-js'
import { type FieldErrors } from 'react-hook-form'
import { type ProfileFormValues } from '../utils/pending-onboarding'
import { isPersonalEmail } from '../utils/personal-email-domains'

const PROFILE_FIELDS = ['full_name', 'user_email', 'company_name', 'phone', 'organization_name'] as const

const FIELD_ERROR_CODES: Record<string, string> = {
  'Please enter your first and last name.': 'missing_last_name',
  'Please enter your work email.': 'required',
  'Please enter a valid email address.': 'invalid_email',
  'Please enter your professional email address.': 'personal_domain',
  'Please enter a valid phone number.': 'invalid_phone',
  'Please enter your organization name.': 'required',
  'Please choose an organization name other than "test".': 'reserved_name',
}

const AUTH_PROVIDER_BY_CONNECTION: Record<string, string> = {
  'google-oauth2': 'google',
  github: 'github',
  Gitlab: 'gitlab',
  bitbucket: 'bitbucket',
  windowslive: 'microsoft',
  auth0: 'email',
  samlp: 'saml',
  oidc: 'saml',
}

export type ProfileEmailClass = 'personal' | 'company' | 'unknown'

export function authProviderFromSubject(sub?: string): string {
  const connection = sub?.split('|')[0]
  if (!connection) return 'unknown'
  return AUTH_PROVIDER_BY_CONNECTION[connection] ?? 'unknown'
}

export function emailClass(email: string): ProfileEmailClass {
  const trimmed = email.trim()
  if (!trimmed.includes('@')) return 'unknown'
  return isPersonalEmail(trimmed) ? 'personal' : 'company'
}

export function entryReferrerDomain(): string | null {
  if (typeof document === 'undefined' || !document.referrer) return null
  try {
    return new URL(document.referrer).hostname || null
  } catch {
    return null
  }
}

type ProfileField = (typeof PROFILE_FIELDS)[number]

export function profileErrorFields(errors: FieldErrors<ProfileFormValues>): ProfileField[] {
  return PROFILE_FIELDS.filter((field): field is ProfileField => Boolean(errors[field]))
}

export function profileFieldErrorCode(message?: string): string {
  if (!message) return 'invalid'
  return FIELD_ERROR_CODES[message] ?? 'invalid'
}

export function trackOnboardingProfileViewed(properties: {
  auth_provider: string
  email_class: ProfileEmailClass
  entry_referrer_domain: string | null
}) {
  posthog.capture('onboarding_profile_viewed', properties)
}

export function trackOnboardingProfileSubmitAttempted(properties: { valid: boolean; error_fields: string[] }) {
  posthog.capture('onboarding_profile_submit_attempted', properties)
}

export function trackOnboardingProfileFieldError(properties: { field: string; code: string }) {
  posthog.capture('onboarding_profile_field_error', properties)
}

export function trackOnboardingProfileJoinTeamClicked() {
  posthog.capture('onboarding_profile_join_team_clicked')
}
