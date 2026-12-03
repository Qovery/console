import { Outlet, createFileRoute, useParams } from '@tanstack/react-router'
import { Sidebar } from '@qovery/shared/ui'

export const Route = createFileRoute('/_authenticated/organization/$organizationId/project/$projectId/settings')({
  component: RouteComponent,
})

function RouteComponent() {
  const { organizationId, projectId } = useParams({ strict: false })

  const pathSettings = `/organization/${organizationId}/project/${projectId}/settings`

  const generalLink = {
    title: 'General',
    to: `${pathSettings}/general`,
    icon: 'gear' as const,
  }

  const costBudgetLink = {
    title: 'Cost & budget',
    to: `${pathSettings}/cost-budget`,
    icon: 'wallet' as const,
  }

  const dangerZoneLink = {
    title: 'Danger zone',
    to: `${pathSettings}/danger-zone`,
    icon: 'skull' as const,
  }

  const LINKS_SETTINGS = [generalLink, costBudgetLink, dangerZoneLink]

  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      <aside className="relative shrink-0 self-stretch border-b border-neutral md:min-h-[calc(100dvh-2.75rem-4rem)] md:w-52 md:border-b-0 md:border-r">
        <div className="md:sticky md:top-16">
          <Sidebar.Root mobileLabel="Settings sections" className="md:mt-6">
            {LINKS_SETTINGS.map((link) => (
              <Sidebar.Item key={link.to} to={link.to} icon={link.icon}>
                {link.title}
              </Sidebar.Item>
            ))}
          </Sidebar.Root>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <div className="container mx-auto px-0">
          <Outlet />
        </div>
      </div>
    </div>
  )
}
