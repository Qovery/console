import { getProfileEmail } from './profile-email'

export function organizationNameFromEmail(email: string): string {
  return getProfileEmail(email).organizationName
}

export function suggestedOrganizationName(companyName: string, email: string): string {
  return companyName.trim() || organizationNameFromEmail(email)
}
