import { Outlet, createFileRoute, useMatchRoute } from '@tanstack/react-router'
import { match } from 'ts-pattern'
import { OnboardingBrand, OnboardingCard, OnboardingCopilot } from '@qovery/domains/onboarding/feature'
import { UserMenu } from '../../../app/components/header/user-menu/user-menu'

export const Route = createFileRoute('/_authenticated/onboarding')({
  component: OnboardingLayout,
})

function OnboardingLayout() {
  const matchRoute = useMatchRoute()
  const isProfile = Boolean(matchRoute({ to: '/onboarding/profile' }))
  const isDemoCluster = Boolean(matchRoute({ to: '/onboarding/organization/$organizationId/demo-cluster' }))
  const step = match({ isProfile })
    .with({ isProfile: true }, () => 1 as const)
    .otherwise(() => 2 as const)
  return (
    <div className="fixed inset-0 z-10 flex flex-col overflow-y-auto bg-background-secondary">
      <header className="absolute inset-x-0 top-0 flex items-center justify-between px-4 py-4 sm:px-8">
        <OnboardingBrand linkHome={!isProfile} />
        <UserMenu />
      </header>
      <main className="layout-onboarding flex min-h-full shrink-0 flex-col items-center justify-start px-4 pb-6 pt-24 sm:justify-center sm:py-20">
        <OnboardingCard step={step}>
          <Outlet />
        </OnboardingCard>
        {isDemoCluster && <OnboardingCopilot />}
      </main>
    </div>
  )
}
