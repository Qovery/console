import { useQuery } from '@tanstack/react-query'
import { type BlueprintCreationResponse } from 'qovery-typescript-axios'
import { match } from 'ts-pattern'
import { queries } from '@qovery/state/util-queries'
import { useStaticFrontendCreationStatus } from '../use-static-frontend-creation-status/use-static-frontend-creation-status'

export function useFrontendProgress(created: BlueprintCreationResponse) {
  const environmentId = created.environment_id
  const { state, stack, output, urlKey } = useStaticFrontendCreationStatus(environmentId, created)
  const deployment = state === 'replaced' ? undefined : stack.data?.latest_deployment
  const history = useQuery({
    ...queries.environments.deploymentHistoryV2({ environmentId, pageSize: 100 }),
    enabled: deployment?.phase === 'DEPLOYING_STAGES' && state === 'pending',
    refetchInterval: 5000,
    retry: false,
    select: (runs) => runs?.find((run) => run.identifier.execution_id === deployment?.execution_id)?.stages,
  })
  const members = stack.data?.members?.filter((member) => member.service_type === 'TERRAFORM') ?? []
  const hosting = (['storage', 'cdn'] as const).flatMap((key) => {
    const id = members.find((member) => member.stage === key)?.service_id
    if (!id) return []
    const stage = history.data?.find((stage) => stage.services.some((service) => service.identifier.service_id === id))
    if (!stage) return []
    const name = key === 'storage' ? 'Storage' : 'Content delivery (CDN)'
    const label = match(stage.status)
      .with('ONGOING', () => (key === 'storage' ? 'Setting up storage…' : 'Configuring content delivery (CDN)…'))
      .with('DONE', () => name + ' ready')
      .with('QUEUED', () => name + ' queued')
      .with('ERROR', () => name + ' setup failed')
      .with('SKIPPED', () => name + ' skipped')
      .with('CANCELED', () => name + ' setup canceled')
      .exhaustive()
    return [{ key, status: stage.status, label }]
  })
  const infrastructureReady = hosting.length === 2 && hosting.every(({ status }) => status === 'DONE')
  return { state, deployment, hosting, history, infrastructureReady, stack, output, urlKey }
}
