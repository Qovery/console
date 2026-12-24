import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type BlueprintCreationResponse, type BlueprintDetailsResponse } from 'qovery-typescript-axios'
import { toast } from '@qovery/shared/ui'
import { queries } from '@qovery/state/util-queries'

export const frontendDeploymentKey = (environmentId: string) => ['frontend-deployment', environmentId] as const

export function frontendUrlKey(stack?: BlueprintDetailsResponse) {
  const cdn = stack?.members?.find((member) => member.stage === 'cdn')?.service_id
  return cdn && 'QOVERY_OUTPUT_TERRAFORM_Z' + cdn.slice(0, 8).toUpperCase() + '_URL'
}

export function cloudFrontUrl(value?: string | null) {
  return value && /^https:\/\/[a-z0-9-]+\.cloudfront\.net\/?$/i.test(value) ? value : undefined
}

// The create request returns before the Terraform services exist. Follow the
// accepted deployment only while its environment's service list is mounted.
export function useFrontendDeployment(environmentId: string) {
  const client = useQueryClient()
  const key = frontendDeploymentKey(environmentId)
  const { data: pending } = useQuery<BlueprintCreationResponse | null>({ queryKey: key, enabled: false })
  useQuery({
    ...queries.services.blueprint({ blueprintId: pending?.id ?? '' }),
    enabled: Boolean(pending),
    refetchInterval: 5000,
    staleTime: 0,
    onError() {
      const current = client.getQueryData<BlueprintCreationResponse | null>(key)
      if (!pending || current?.id !== pending.id || current.deployment_id !== pending.deployment_id) return
      client.setQueryData(key, null)
      toast('warning', 'Frontend deployment status unavailable', 'The deployment may still be running.')
    },
    onSuccess(stack) {
      const deployment = stack.latest_deployment
      if (!pending || !deployment) return
      if (deployment.id !== pending.deployment_id) {
        client.setQueryData(key, null)
        return
      }
      const list = queries.services.list(environmentId)
      const services = client.getQueryData<Awaited<ReturnType<typeof list.queryFn>>>(list.queryKey)
      const missing = stack.members?.some(
        (member) =>
          member.service_type === 'TERRAFORM' &&
          member.service_id &&
          !services?.some((service) => service.id === member.service_id)
      )
      if (missing) {
        void client.invalidateQueries({ queryKey: list.queryKey })
        void client.invalidateQueries({ queryKey: queries.services.stacks(environmentId).queryKey })
      }
      if (deployment.status === 'RUNNING') {
        client.setQueryData(key, null)
        const urlKey = frontendUrlKey(stack)
        const notify = (value?: string | null) => {
          const url = cloudFrontUrl(value)
          if (url) {
            toast(
              'success',
              'Frontend deployed',
              stack.name,
              () => window.open(url, '_blank', 'noopener,noreferrer'),
              'Open site'
            )
          } else toast('success', 'Frontend deployed', stack.name)
        }
        if (!urlKey) return notify()
        void client
          .fetchQuery({
            ...queries.variables.list({ parentId: environmentId, scope: 'ENVIRONMENT', isSecret: false }),
            staleTime: 0,
          })
          .then(
            (variables) => notify(variables?.find((v) => v.key === urlKey)?.value),
            () => notify()
          )
      } else if (['FAILED', 'CANCELED', 'INTERNAL_ERROR'].includes(deployment.status)) {
        client.setQueryData(key, null)
        toast(
          'error',
          'Frontend deployment stopped',
          [deployment.failed_member, deployment.error_message || deployment.status].filter(Boolean).join(' · ')
        )
      }
    },
  })
}
