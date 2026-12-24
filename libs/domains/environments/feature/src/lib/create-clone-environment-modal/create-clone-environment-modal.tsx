import { useNavigate } from '@tanstack/react-router'
import {
  type CreateEnvironmentModeEnum,
  type Environment,
  EnvironmentModeEnum,
  KubernetesEnum,
} from 'qovery-typescript-axios'
import { type FormEvent } from 'react'
import { Controller, FormProvider, useForm } from 'react-hook-form'
import { P, match } from 'ts-pattern'
import { supportsNetworkIsolation, useClusters } from '@qovery/domains/clusters/feature'
import { useProjects } from '@qovery/domains/projects/feature'
import { isArgoCd, isEditableService } from '@qovery/domains/services/data-access'
import { useServices } from '@qovery/domains/services/feature'
import {
  Callout,
  EnvironmentMode,
  ExternalLink,
  Icon,
  InputSelect,
  InputText,
  ModalCrud,
  useModal,
} from '@qovery/shared/ui'
import { useCloneEnvironment } from '../hooks/use-clone-environment/use-clone-environment'
import { useCreateEnvironment } from '../hooks/use-create-environment/use-create-environment'

export interface CreateCloneEnvironmentModalProps {
  projectId: string
  organizationId: string
  environmentToClone?: Environment
  onClose: () => void
  onSuccess?: (environmentId: string) => void
  type?: EnvironmentModeEnum
}

export function CreateCloneEnvironmentModal({
  projectId,
  organizationId,
  environmentToClone,
  onClose,
  onSuccess,
  type,
}: CreateCloneEnvironmentModalProps) {
  const navigate = useNavigate()
  const { enableAlertClickOutside } = useModal()
  const { data: clusters = [] } = useClusters({ organizationId })
  const { data: projects = [] } = useProjects({ organizationId })
  const { data: services = [] } = useServices({ environmentId: environmentToClone?.id })
  const hasArgoCdServices = services.some(isArgoCd)
  const hasQoveryServices = services.some(isEditableService)
  const shouldDisplayArgoCdCloneWarning = Boolean(environmentToClone) && hasArgoCdServices && hasQoveryServices

  const { mutateAsync: createEnvironment, isLoading: isCreateEnvironmentLoading } = useCreateEnvironment()
  const { mutateAsync: cloneEnvironment, isLoading: isCloneEnvironmentLoading } = useCloneEnvironment()

  const methods = useForm({
    mode: 'onChange',
    defaultValues: {
      name: environmentToClone?.name ? environmentToClone.name + '-clone' : '',
      cluster: clusters.find(({ is_default }) => is_default)?.id,
      mode: type ?? EnvironmentModeEnum.DEVELOPMENT,
      project_id: projectId,
    },
  })

  methods.watch(() => enableAlertClickOutside(methods.formState.isDirty))

  const selectedCluster = clusters.find(({ id }) => id === methods.watch('cluster'))
  const isSourceIsolated = Boolean(environmentToClone?.isolated)
  const clusterSupportsNetworkIsolation = supportsNetworkIsolation(selectedCluster)
  const networkIsolationHint = match({
    clusterSupportsNetworkIsolation,
    isClone: Boolean(environmentToClone),
    isSourceIsolated,
  })
    .with(
      { clusterSupportsNetworkIsolation: true, isClone: false },
      () =>
        "Network isolation starts with this cluster's default. You can change it later in the environment's Network settings."
    )
    .with(
      { clusterSupportsNetworkIsolation: true, isSourceIsolated: true },
      () => 'The clone keeps network isolation on and its allowed traffic sources, copied from the source environment.'
    )
    .otherwise(() => undefined)
  const shouldDisplayUnsupportedIsolationWarning =
    isSourceIsolated && Boolean(selectedCluster) && !clusterSupportsNetworkIsolation

  const handleResult = (environmentId: string, project_id: string) => {
    if (onSuccess) {
      onSuccess(environmentId)
    } else {
      navigate({
        to: `/organization/${organizationId}/project/${project_id}/environment/${environmentId}/overview`,
      })
    }
  }

  const onSubmit = methods.handleSubmit(async ({ name, cluster, mode, project_id }) => {
    if (environmentToClone) {
      const result = await cloneEnvironment({
        environmentId: environmentToClone.id,
        payload: {
          name,
          mode: mode as EnvironmentModeEnum,
          cluster_id: cluster,
          project_id,
        },
      })
      handleResult(result.id, project_id)
    } else {
      const result = await createEnvironment({
        projectId: project_id,
        payload: {
          name: name,
          mode: mode as CreateEnvironmentModeEnum,
          cluster: cluster,
        },
      })
      handleResult(result.id, project_id)
    }
    onClose()
  })

  const environmentModes = [
    {
      value: EnvironmentModeEnum.DEVELOPMENT,
      label: 'Development',
      icon: <EnvironmentMode mode="DEVELOPMENT" variant="shrink" />,
    },
    {
      value: EnvironmentModeEnum.STAGING,
      label: 'Staging',
      icon: <EnvironmentMode mode="STAGING" variant="shrink" />,
    },
    {
      value: EnvironmentModeEnum.PRODUCTION,
      label: 'Production',
      icon: <EnvironmentMode mode="PRODUCTION" variant="shrink" />,
    },
  ]

  return (
    <FormProvider {...methods}>
      <ModalCrud
        title={environmentToClone ? 'Clone Environment' : 'Create Environment'}
        description={
          environmentToClone
            ? 'Clone the environment on the same or different target cluster.'
            : 'Create a new environment and deploy your applications.'
        }
        onClose={onClose}
        onSubmit={onSubmit}
        loading={isCreateEnvironmentLoading || isCloneEnvironmentLoading}
        submitLabel={environmentToClone ? 'Clone' : 'Create'}
        howItWorks={
          environmentToClone ? (
            <>
              <div>
                It creates a new environment having the same configuration of the source environment. All the
                configurations will be copied within the new environment except for the custom domains defined on the
                services. The environment will be cloned on the selected cluster and with the selected type. Once
                cloned, you will be able to deploy it.
              </div>
              <ExternalLink
                className="mt-2"
                href="https://www.qovery.com/docs/configuration/environment#clone-environment"
              >
                Documentation
              </ExternalLink>
            </>
          ) : (
            <>
              <div>
                Create a new environment to deploy your applications. You can create a new environment by defining:
              </div>
              <ol className="ml-3 list-disc">
                <li className="mb-2 mt-2">its name</li>
                <li className="mb-2">
                  the cluster: you can select one of the existing clusters. Cluster can't be changed after the
                  environment creation.
                </li>
                <li className="mb-2">
                  the type: it defines the type of environment you are creating among Production, Staging, Development.
                </li>
              </ol>
              <ExternalLink
                className="mt-2"
                href="https://www.qovery.com/docs/configuration/environment#create-an-environment"
              >
                Documentation
              </ExternalLink>
            </>
          )
        }
      >
        {environmentToClone && (
          <InputText
            className="mb-3"
            name="clone"
            value={environmentToClone.name}
            label="Environment to clone"
            disabled={true}
          />
        )}
        <Controller
          name="name"
          control={methods.control}
          rules={{
            required: 'Please enter a value',
          }}
          render={({ field, fieldState: { error } }) => (
            <InputText
              className="mb-3"
              name={field.name}
              onChange={(event: FormEvent<HTMLInputElement>) => {
                field.onChange(event.currentTarget.value)
              }}
              value={field.value}
              label={environmentToClone?.name ? 'New environment name' : 'Environment name'}
              error={error?.message}
              autoFocus
            />
          )}
        />
        <Controller
          name="project_id"
          control={methods.control}
          rules={{
            required: 'Please select a target project.',
          }}
          render={({ field, fieldState: { error } }) => (
            <InputSelect
              className="mb-3"
              onChange={field.onChange}
              value={field.value}
              label="Target project"
              error={error?.message}
              options={projects.map((p) => ({
                value: p.id,
                label: p.name,
              }))}
              disabled={!environmentToClone}
              portal
            />
          )}
        />
        <Controller
          name="cluster"
          control={methods.control}
          rules={{
            required: 'Please select a value.',
          }}
          render={({ field, fieldState: { error } }) => (
            <InputSelect
              dataTestId="input-select-cluster"
              className="mb-3"
              onChange={field.onChange}
              value={field.value}
              label="Cluster"
              error={error?.message}
              hint={networkIsolationHint}
              options={
                clusters?.map((c) => {
                  const clusterType = match([c.cloud_provider, c.kubernetes])
                    .with(['AWS', KubernetesEnum.MANAGED], ['AWS', undefined], () => 'Managed (EKS)')
                    .with(['AWS', KubernetesEnum.SELF_MANAGED], ['AWS', undefined], () => 'Self-managed')
                    .with(
                      ['AWS', KubernetesEnum.PARTIALLY_MANAGED],
                      ['AWS', undefined],
                      () => 'Partially managed (EKS Anywhere)'
                    )
                    .with(['SCW', P._], () => 'Managed (Kapsule)')
                    .with(['GCP', KubernetesEnum.SELF_MANAGED], () => 'Self-managed')
                    .with(['GCP', P._], () => 'GKE (Autopilot)')
                    .with(['ON_PREMISE', P._], () => 'On-premise')
                    .with(['AZURE', KubernetesEnum.SELF_MANAGED], () => 'Self-managed')
                    .with(['AZURE', P._], () => 'Azure')
                    .with(['DO', P._], () => 'DO')
                    .with(['OVH', P._], () => 'OVH')
                    .with(['CIVO', P._], () => 'CIVO')
                    .with(['HETZNER', P._], () => 'Hetzner')
                    .with(['ORACLE', P._], () => 'Oracle')
                    .with(['IBM', P._], () => 'IBM')
                    .exhaustive()

                  return {
                    value: c.id,
                    label: `${c.name} - ${clusterType}`,
                    icon: <Icon width={16} height={16} name={c.cloud_provider} />,
                  }
                }) ?? []
              }
              portal={true}
            />
          )}
        />
        <Controller
          name="mode"
          control={methods.control}
          rules={{
            required: 'Please select a value.',
          }}
          render={({ field }) => (
            <InputSelect
              className="mb-3"
              dataTestId="input-select-mode"
              options={environmentModes}
              onChange={field.onChange}
              value={field.value}
              label="Type"
              portal={true}
            />
          )}
        />
        {shouldDisplayArgoCdCloneWarning && (
          <Callout.Root className="mb-3" color="yellow">
            <Callout.Icon>
              <Icon iconName="triangle-exclamation" iconStyle="regular" />
            </Callout.Icon>
            <Callout.Text>ArgoCD imported services will not be cloned.</Callout.Text>
          </Callout.Root>
        )}
        {shouldDisplayUnsupportedIsolationWarning && (
          <Callout.Root className="mb-3" color="yellow">
            <Callout.Icon>
              <Icon iconName="triangle-exclamation" iconStyle="regular" />
            </Callout.Icon>
            <Callout.Text>
              Network isolation doesn't work on this cluster: the clone keeps the setting, but it won't be isolated.
            </Callout.Text>
          </Callout.Root>
        )}
      </ModalCrud>
    </FormProvider>
  )
}

export default CreateCloneEnvironmentModal
