import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import posthog from 'posthog-js'
import {
  type OrganizationAnnotationsGroupResponse,
  type OrganizationLabelsGroupEnrichedResponse,
} from 'qovery-typescript-axios'
import { useEffect, useMemo, useState } from 'react'
import { match } from 'ts-pattern'
import { getJsonTargetKey, useCreateVariable, useImportVariables } from '@qovery/domains/variables/feature'
import { type ExternalSecretData } from '@qovery/shared/interfaces'
import { FunnelFlowBody, toastError } from '@qovery/shared/ui'
import { prepareVariableImportRequest } from '@qovery/shared/util-js'
import { buildHpaAdvancedSettingsPayload } from '@qovery/shared/util-services'
import { useCreateService } from '../../../../hooks/use-create-service/use-create-service'
import { useDeployService } from '../../../../hooks/use-deploy-service/use-deploy-service'
import { useEditAdvancedSettings } from '../../../../hooks/use-edit-advanced-settings/use-edit-advanced-settings'
import { steps, useApplicationContainerCreateContext } from '../../application-container-creation-flow'
import { buildApplicationContainerCreatePayload } from '../application-container-summary-utils/application-container-summary-utils'
import { ApplicationContainerSummaryView } from '../application-container-summary-view/application-container-summary-view'

export interface ApplicationContainerStepSummaryProps {
  selectedRegistryName?: string
  annotationsGroup: OrganizationAnnotationsGroupResponse[]
  labelsGroup: OrganizationLabelsGroupEnrichedResponse[]
}

export function ApplicationContainerStepSummary({
  selectedRegistryName,
  annotationsGroup,
  labelsGroup,
}: ApplicationContainerStepSummaryProps) {
  const { organizationId = '', projectId = '', environmentId = '', slug = '' } = useParams({ strict: false })
  const search = useSearch({ strict: false })
  const navigate = useNavigate()
  const { creationFlowUrl, generalForm, resourcesForm, portForm, variablesForm, setCurrentStep } =
    useApplicationContainerCreateContext()
  const [submitMode, setSubmitMode] = useState<'create' | 'create-and-deploy' | null>(null)

  const generalData = generalForm.getValues()
  const resourcesData = resourcesForm.getValues()
  const portData = portForm.getValues()
  const variableData = variablesForm.getValues()
  const variablesData = variableData.variables
  const externalSecretsData = variableData.externalSecrets ?? []

  const { mutateAsync: createService } = useCreateService({ organizationId })
  const { mutateAsync: createVariable } = useCreateVariable()
  const { mutateAsync: importVariables } = useImportVariables()
  const { mutateAsync: deployService } = useDeployService({ organizationId, projectId, environmentId })
  const { mutateAsync: editAdvancedSettings } = useEditAdvancedSettings({
    organizationId,
    projectId,
    environmentId,
  })

  useEffect(() => {
    setCurrentStep(steps.length)
  }, [setCurrentStep])

  useEffect(() => {
    if (!generalData.name) {
      navigate({ to: `${creationFlowUrl}/general`, search })
    }
  }, [creationFlowUrl, generalData.name, navigate, search])

  const createPayload = useMemo(
    () =>
      buildApplicationContainerCreatePayload({
        generalData,
        resourcesData,
        portData,
        labelsGroup,
        annotationsGroup,
      }),
    [annotationsGroup, generalData, labelsGroup, portData, resourcesData]
  )

  const goToStep = (step: 'general' | 'resources' | 'ports' | 'health-checks' | 'variables') => {
    navigate({ to: `${creationFlowUrl}/${step}`, search })
  }

  const handleSubmit = async (withDeploy: boolean) => {
    let preparedExternalSecrets: { secret: ExternalSecretData; jsonTargetKey: string | null }[]
    try {
      preparedExternalSecrets = externalSecretsData.map((secret) => ({
        secret,
        jsonTargetKey: getJsonTargetKey(secret),
      }))
    } catch (error) {
      toastError(error instanceof Error ? error : new Error('Could not validate the external secrets.'))
      return
    }

    setSubmitMode(withDeploy ? 'create-and-deploy' : 'create')

    try {
      const service = await match(createPayload)
        .with({ serviceType: 'APPLICATION' }, ({ payload }) =>
          createService({
            environmentId,
            payload: {
              serviceType: 'APPLICATION',
              ...payload,
            },
          })
        )
        .with({ serviceType: 'CONTAINER' }, ({ payload }) =>
          createService({
            environmentId,
            payload: {
              serviceType: 'CONTAINER',
              ...payload,
            },
          })
        )
        .exhaustive()

      const variableImportRequest = prepareVariableImportRequest(variablesData)
      if (variableImportRequest) {
        await importVariables({
          serviceType: createPayload.serviceType,
          serviceId: service.id,
          variableImportRequest,
        })
      }

      // External secret creation errors are surfaced by the mutation notifications but should not block the service creation flow.
      await Promise.allSettled(
        preparedExternalSecrets.map(async ({ secret: externalSecret, jsonTargetKey }) => {
          const scope = externalSecret.scope ?? createPayload.serviceType
          return createVariable({
            variableRequest: {
              key: externalSecret.name,
              value: externalSecret.reference,
              variable_scope: scope,
              variable_parent_id: match(scope)
                .with('ENVIRONMENT', () => environmentId)
                .with('APPLICATION', 'CONTAINER', 'JOB', 'HELM', 'TERRAFORM', () => service.id)
                .with('PROJECT', 'BUILT_IN', 'AGENTIC_WORKFLOW', 'BUILD', () => {
                  throw new Error('Unsupported external secret scope for service creation')
                })
                .exhaustive(),
              is_secret: false,
              mount_path: externalSecret.isFile ? externalSecret.filePath ?? null : null,
              description: externalSecret.description ?? null,
              secret_manager_access_id: externalSecret.secretManagerAccessId ?? null,
              json_target_key: jsonTargetKey,
            },
          })
        })
      )

      if (resourcesData.autoscaling_mode === 'HPA') {
        await editAdvancedSettings({
          serviceId: service.id,
          payload: {
            serviceType: createPayload.serviceType,
            ...buildHpaAdvancedSettingsPayload(resourcesData as unknown as Record<string, unknown>, {}),
          },
        })
      }

      if (withDeploy) {
        await deployService({
          serviceId: service.id,
          serviceType: createPayload.serviceType,
        })
      }

      posthog.capture('create-service', {
        selectedServiceType: slug,
        selectedServiceSubType: search.option ?? search.template ?? slug,
      })

      navigate({
        to: '/organization/$organizationId/project/$projectId/environment/$environmentId/overview',
        params: {
          organizationId,
          projectId,
          environmentId,
        },
      })
    } catch {
      // errors are surfaced by mutation notifications
    } finally {
      setSubmitMode(null)
    }
  }

  return (
    <FunnelFlowBody customContentWidth="max-w-[44rem]">
      <ApplicationContainerSummaryView
        generalData={generalData}
        resourcesData={resourcesData}
        portsData={portData}
        variablesData={variablesData}
        externalSecretsData={externalSecretsData}
        selectedRegistryName={selectedRegistryName}
        annotationsGroup={annotationsGroup}
        labelsGroup={labelsGroup}
        onEditGeneral={() => goToStep('general')}
        onEditResources={() => goToStep('resources')}
        onEditPorts={() => goToStep('ports')}
        onEditHealthchecks={() => goToStep('health-checks')}
        onEditVariables={() => goToStep('variables')}
        onBack={() => goToStep('variables')}
        onSubmit={handleSubmit}
        isLoadingCreate={submitMode === 'create'}
        isLoadingCreateAndDeploy={submitMode === 'create-and-deploy'}
      />
    </FunnelFlowBody>
  )
}

export default ApplicationContainerStepSummary
