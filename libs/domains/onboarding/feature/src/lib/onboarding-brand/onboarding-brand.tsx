import { Link } from '@tanstack/react-router'
import { LogoBrandedIcon } from '@qovery/shared/ui'

export function OnboardingBrand({ linkHome }: { linkHome: boolean }) {
  const logo = (
    <LogoBrandedIcon
      className="h-6 w-auto text-neutral"
      role="img"
      aria-hidden={linkHome ? true : undefined}
      aria-label={linkHome ? undefined : 'Qovery'}
    />
  )

  // No organization exists yet, so "/" only redirects back to this form.
  if (!linkHome) return <div className="inline-flex">{logo}</div>

  return (
    <Link
      to="/"
      aria-label="Qovery home"
      className="focus-visible:ring-brand cursor-pointer rounded focus-visible:ring-2 focus-visible:ring-offset-4 focus-visible:ring-offset-background-secondary"
    >
      {logo}
    </Link>
  )
}
