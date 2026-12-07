const STORAGE_KEY = 'auth_entry_referrer_domain'

export function captureAuthEntryReferrer() {
  try {
    if (sessionStorage.getItem(STORAGE_KEY) !== null) return

    // Remember direct entries too, so an Auth0 retry cannot replace them with its own domain.
    const hostname = document.referrer ? new URL(document.referrer).hostname : ''
    sessionStorage.setItem(STORAGE_KEY, hostname)
  } catch {
    // Attribution is optional when storage or the referrer is unavailable.
  }
}

export function readAuthEntryReferrer(): string | null {
  try {
    return sessionStorage.getItem(STORAGE_KEY) || null
  } catch {
    return null
  }
}
