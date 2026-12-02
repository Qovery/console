import {
  type OrganizationAnnotationsGroupResponse,
  type OrganizationLabelsGroupEnrichedResponse,
  TerraformAutoDeployConfigTerraformActionEnum,
} from 'qovery-typescript-axios'
import { match } from 'ts-pattern'
import { type EditableService } from '@qovery/domains/services/data-access'
import { type ApplicationGeneralData, type JobGeneralData } from '@qovery/shared/interfaces'
import { buildEditServicePayload } from '@qovery/shared/util-services'
import { type ServiceGeneralData } from './service-general-default-values'
import {
  type DatabaseGeneralData,
  type HelmGeneralData,
  type ServiceSourceType,
  type TerraformGeneralData,
  getSelectedSourceType,
  getStoredSourceType,
  handleContainerSubmit,
  handleGitApplicationSubmit,
  handleHelmSubmit,
  handleJobSubmit,
  handleTerraformSubmit,
} from './service-general-settings-payloads'

export function getServiceSourceSwitch(
  service: EditableService,
  data: ServiceGeneralData
): ServiceSourceType | undefined {
  if (service.serviceType !== 'APPLICATION' && service.serviceType !== 'JOB') {
    return undefined
  }

  const selectedSourceType = getSelectedSourceType(service, data as ApplicationGeneralData | JobGeneralData)

  return selectedSourceType === getStoredSourceType(service) ? undefined : selectedSourceType
}

export function getServiceSourceSwitchWarning(service: EditableService, sourceSwitch: ServiceSourceType) {
  const autoDeployWarning = match({ ...service, sourceSwitch })
    .with(
      { serviceType: 'APPLICATION', auto_deploy: true, sourceSwitch: 'CONTAINER' },
      () => 'Auto-deploy is turned off: an application running a registry image is not redeployed on a new tag.'
    )
    .with({ auto_deploy: true }, () => 'Auto-deploy is turned off: turn it back on once the source is saved.')
    .otherwise(() => undefined)
  const previewWarning = match(service)
    .with(
      { auto_preview: true },
      () => 'Preview environments are turned off for this service: turn them back on in the environment settings.'
    )
    .otherwise(() => undefined)

  return [autoDeployWarning, previewWarning].filter(Boolean).join(' ') || undefined
}

export function buildServiceGeneralPayload({
  service,
  data,
  labelsGroups,
  annotationsGroups,
  isImageEdited = false,
}: {
  service: EditableService
  data: ServiceGeneralData
  labelsGroups: OrganizationLabelsGroupEnrichedResponse[]
  annotationsGroups: OrganizationAnnotationsGroupResponse[]
  isImageEdited?: boolean
}) {
  const payload = match(service)
    .with({ serviceType: 'APPLICATION' }, (application) => ({
      ...handleGitApplicationSubmit(
        data as ApplicationGeneralData,
        application,
        labelsGroups,
        annotationsGroups,
        isImageEdited
      ),
      serviceType: application.serviceType,
    }))
    .with({ serviceType: 'JOB' }, (job) => ({
      ...handleJobSubmit(data as JobGeneralData, job, labelsGroups, annotationsGroups),
      serviceType: job.serviceType,
    }))
    .with({ serviceType: 'CONTAINER' }, (container) => ({
      ...handleContainerSubmit(data as ApplicationGeneralData, container, labelsGroups, annotationsGroups),
      serviceType: container.serviceType,
    }))
    .with({ serviceType: 'HELM' }, (helm) => ({
      ...handleHelmSubmit(data as HelmGeneralData, helm),
      serviceType: helm.serviceType,
    }))
    .with({ serviceType: 'TERRAFORM' }, (terraform) => ({
      ...handleTerraformSubmit(data as TerraformGeneralData, terraform),
      serviceType: terraform.serviceType,
    }))
    .with({ serviceType: 'DATABASE' }, (database) => {
      const { annotations_groups, labels_groups, ...request } = data as DatabaseGeneralData
      return buildEditServicePayload({
        service: database,
        request: {
          ...request,
          labels_groups: labelsGroups.filter((group) => labels_groups?.includes(group.id)),
          annotations_groups: annotationsGroups.filter((group) => annotations_groups?.includes(group.id)),
        },
      })
    })
    .exhaustive()

  if ('is_public_repository' in data && data.is_public_repository) {
    if ('auto_deploy_config' in payload) {
      payload.auto_deploy_config = {
        terraform_action:
          payload.auto_deploy_config?.terraform_action ?? TerraformAutoDeployConfigTerraformActionEnum.DEFAULT,
        auto_deploy: false,
      }
    } else if ('auto_deploy' in payload) {
      payload.auto_deploy = false
    }
  }

  return payload
}
