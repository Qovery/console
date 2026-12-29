import { useParams } from '@tanstack/react-router'
import {
  type AgenticWorkflowScheduleResponse,
  type BlueprintStackListItem,
  type Environment,
} from 'qovery-typescript-axios'
import { type ReactNode, Suspense, useMemo, useState } from 'react'
import { RecentActivitySection } from '@qovery/domains/audit-logs/feature'
import {
  type AgenticWorkflow,
  type AnyService,
  type EditableService,
  type Job,
  type Terraform,
  isAgenticWorkflow,
  isArgoCd,
  isEditableService,
} from '@qovery/domains/services/data-access'
import { OutputVariables } from '@qovery/domains/variables/feature'
import { Callout, CopyToClipboardButtonIcon, Heading, Icon, InputText, Link, Navbar, Section } from '@qovery/shared/ui'
import { formatCronExpression } from '@qovery/shared/util-js'
import { AgenticWorkflowLastRun } from '../agentic-workflow-runs/agentic-workflow-runs'
import { getFrontendHostingIcon } from '../blueprint-utils/blueprint-utils'
import { useRunningStatus } from '../hooks/use-running-status/use-running-status'
import { useServiceStack } from '../hooks/use-service-stack/use-service-stack'
import { useService } from '../hooks/use-service/use-service'
import { ScaledObjectStatus, type ScaledObjectStatusDto } from '../keda/scaled-object-status/scaled-object-status'
import { NeedRedeployFlag } from '../need-redeploy-flag/need-redeploy-flag'
import { InstanceMetrics } from './instance-metrics/instance-metrics'
import { ServiceHeader } from './service-header/service-header'
import { ServiceInstance } from './service-instance/service-instance'
import { ServiceLastDeployment } from './service-last-deployment/service-last-deployment'
import { ServiceOverviewSkeleton } from './service-overview-skeleton'

export interface ServiceOverviewProps {
  environment?: Environment
  terraformResourcesSection?: ReactNode
  jobStatusesCallout?: ReactNode
}

function ServiceLastDeploymentSection({
  environment,
  service,
}: {
  environment: Environment
  service: EditableService | AgenticWorkflow
}) {
  return (
    <Section className="gap-3">
      <div className="flex items-center justify-between gap-2">
        <Heading>Last deployment</Heading>
        <Link
          to="/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/deployments"
          params={{
            organizationId: environment.organization.id,
            projectId: environment.project.id,
            environmentId: environment.id,
            serviceId: service.id,
          }}
          color="neutral"
          size="ssm"
          className="gap-0.5 text-neutral-subtle hover:text-neutral"
        >
          See all deployments
          <Icon iconName="angle-right" className="text-ssm" />
        </Link>
      </div>
      <ServiceLastDeployment serviceId={service.id} serviceType={service?.serviceType} service={service} />
    </Section>
  )
}

function StackPartCallout({ environment, stack }: { environment: Environment; stack: BlueprintStackListItem }) {
  return (
    <Callout.Root color="neutral">
      <Callout.Icon>
        <Icon iconName="circle-info" iconStyle="regular" />
      </Callout.Icon>
      <Callout.Text>
        Part of{' '}
        <Link
          to="/organization/$organizationId/project/$projectId/environment/$environmentId/overview"
          params={{
            organizationId: environment.organization.id,
            projectId: environment.project.id,
            environmentId: environment.id,
          }}
          color="neutral"
          underline
          className="font-medium"
        >
          {stack.name}
        </Link>
        : deploy and delete it from its stack.
      </Callout.Text>
    </Callout.Root>
  )
}

function UnreadStacksCallout() {
  return (
    <Callout.Root color="yellow">
      <Callout.Icon>
        <Icon iconName="triangle-exclamation" iconStyle="regular" />
      </Callout.Icon>
      <Callout.Text>
        Deploy and delete are off for this service: the list of stacks couldn't load. Reload the page to try again.
      </Callout.Text>
    </Callout.Root>
  )
}

function ServiceInstancesSection({
  jobStatusesCallout,
  service,
}: {
  jobStatusesCallout?: ReactNode
  service: AnyService
}) {
  return (
    <Section className="gap-3">
      <Heading>Instances</Heading>
      {jobStatusesCallout}
      <ServiceInstance service={service} />
    </Section>
  )
}

function AgenticWorkflowWebhookSection({ webhookUrl }: { webhookUrl: string }) {
  return (
    <Section className="gap-3">
      <div className="flex flex-col gap-1">
        <Heading>Webhook</Heading>
        <p className="text-sm text-neutral-subtle">Use this URL to trigger the workflow from an external service.</p>
      </div>
      <InputText
        name="agentic-workflow-webhook-url"
        label="Webhook URL"
        value={webhookUrl}
        disabled
        rightElement={<CopyToClipboardButtonIcon className="text-sm text-neutral" content={webhookUrl} />}
      />
    </Section>
  )
}

function AgenticWorkflowScheduleSection({ schedule }: { schedule: AgenticWorkflowScheduleResponse }) {
  const description = formatCronExpression(schedule.cron_expression) || schedule.cron_expression

  return (
    <Section className="gap-3">
      <div className="flex flex-col gap-1">
        <Heading>Schedule</Heading>
        <p className="text-sm text-neutral-subtle">Run this agent task automatically on a schedule.</p>
      </div>
      <InputText
        name="agentic-workflow-schedule"
        label="Schedule"
        value={`${description} (${schedule.timezone})`}
        disabled
      />
    </Section>
  )
}

function ServiceMetricsSection({ environmentId, service }: { environmentId: string; service: AnyService }) {
  return (
    <Section className="gap-3">
      <Heading>Instances</Heading>
      <InstanceMetrics environmentId={environmentId} serviceId={service.id} service={service} />
    </Section>
  )
}

function ServiceScaledObjectSection({ scaledObject }: { scaledObject: ScaledObjectStatusDto }) {
  return (
    <Section className="gap-3">
      <Heading>Scaled Object (KEDA)</Heading>
      <ScaledObjectStatus scaledObject={scaledObject} />
    </Section>
  )
}

function ServiceLifecycleOutputVariablesSection({ service }: { service: Job }) {
  return (
    <Section className="gap-3">
      <Heading>Output Variables</Heading>
      <div className="overflow-hidden rounded-lg border border-neutral">
        <OutputVariables className="border-none" serviceId={service.id} serviceType={service?.serviceType} />
      </div>
    </Section>
  )
}

function ServiceTerraformResourcesSection({
  service,
  terraformResourcesSection,
}: {
  service: Terraform
  terraformResourcesSection?: ReactNode
}) {
  const [activeTab, setActiveTab] = useState('variables')

  return (
    <Section className="gap-3">
      <div>
        <div className="overflow-hidden rounded-t-lg border-x border-t border-neutral bg-surface-neutral-subtle">
          <div className="no-scrollbar overflow-x-auto pb-2">
            <Navbar.Root activeId={activeTab} className="ml-3">
              <Navbar.Item
                id="variables"
                href="#"
                onClick={(event) => {
                  event.preventDefault()
                  setActiveTab('variables')
                }}
              >
                Output variables
              </Navbar.Item>
              <Navbar.Item
                id="resources"
                href="#"
                onClick={(event) => {
                  event.preventDefault()
                  setActiveTab('resources')
                }}
              >
                Infrastructure resources
              </Navbar.Item>
            </Navbar.Root>
          </div>
        </div>
        <div className="relative -top-2 rounded-lg bg-background">
          <div className="overflow-hidden rounded-lg border border-neutral">
            {activeTab === 'variables' ? (
              <OutputVariables serviceId={service.id} serviceType={service?.serviceType} className="table-fixed" />
            ) : (
              terraformResourcesSection ?? null
            )}
          </div>
        </div>
      </div>
    </Section>
  )
}

function ServiceOverviewContent({ environment, terraformResourcesSection, jobStatusesCallout }: ServiceOverviewProps) {
  const { environmentId = '', serviceId = '' } = useParams({ strict: false })
  const { data: service } = useService({ environmentId, serviceId, suspense: true })
  const { data: runningStatus } = useRunningStatus({ environmentId, serviceId })
  const { stack, mayBeStackPart } = useServiceStack({ environmentId, service, suspense: true })

  const isTerraformService = useMemo(() => service?.serviceType === 'TERRAFORM', [service])
  const isKedaAutoscaling = useMemo(
    () =>
      (service?.serviceType === 'APPLICATION' || service?.serviceType === 'CONTAINER') &&
      service.autoscaling?.mode === 'KEDA',
    [service]
  )
  const scaledObject = useMemo<ScaledObjectStatusDto | null>(() => {
    if (
      !isKedaAutoscaling ||
      typeof runningStatus !== 'object' ||
      runningStatus === null ||
      !('scaled_object' in runningStatus)
    ) {
      return null
    }

    const candidate = runningStatus.scaled_object
    if (!candidate || typeof candidate !== 'object' || !('name' in candidate) || typeof candidate.name !== 'string') {
      return null
    }

    return candidate as ScaledObjectStatusDto
  }, [isKedaAutoscaling, runningStatus])

  if (!service || !environment) {
    return null
  }

  const hostingIcon = stack?.site
    ? getFrontendHostingIcon(stack.members.find((member) => member.service_id === service.id)?.tag)
    : undefined

  return (
    <>
      {isEditableService(service) && !mayBeStackPart && <NeedRedeployFlag />}
      <div className="flex min-h-0 flex-1 grow flex-col gap-6 pb-24">
        <div className="flex shrink-0 flex-col gap-5 pb-8 pt-6 text-sm">
          <Section className="gap-8">
            <ServiceHeader
              environment={environment}
              service={hostingIcon ? { ...service, icon_uri: hostingIcon } : service}
            />
            {stack ? (
              <StackPartCallout environment={environment} stack={stack} />
            ) : (
              mayBeStackPart && <UnreadStacksCallout />
            )}
            {isAgenticWorkflow(service) &&
              (service.schedule ? (
                <AgenticWorkflowScheduleSection schedule={service.schedule} />
              ) : (
                <AgenticWorkflowWebhookSection webhookUrl={service.webhook.url} />
              ))}
            {(isEditableService(service) || isAgenticWorkflow(service)) && (
              <ServiceLastDeploymentSection environment={environment} service={service} />
            )}
            {isAgenticWorkflow(service) && (
              <Section className="gap-3">
                <div className="flex items-center justify-between gap-2">
                  <Heading>Last run</Heading>
                  <Link
                    to="/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/runs"
                    params={{
                      organizationId: environment.organization.id,
                      projectId: environment.project.id,
                      environmentId: environment.id,
                      serviceId: service.id,
                    }}
                    color="neutral"
                    size="ssm"
                    className="gap-0.5 text-neutral-subtle hover:text-neutral"
                  >
                    See all runs <Icon iconName="angle-right" className="text-ssm" />
                  </Link>
                </div>
                <AgenticWorkflowLastRun key={service.id} serviceId={service.id} />
              </Section>
            )}
            {!isTerraformService && (isEditableService(service) || isAgenticWorkflow(service)) && (
              <ServiceInstancesSection jobStatusesCallout={jobStatusesCallout} service={service} />
            )}
            {isArgoCd(service) && <ServiceMetricsSection environmentId={environment.id} service={service} />}
            {isKedaAutoscaling && scaledObject && <ServiceScaledObjectSection scaledObject={scaledObject} />}
            {service.serviceType === 'JOB' && service.job_type === 'LIFECYCLE' && (
              <ServiceLifecycleOutputVariablesSection service={service} />
            )}
            {service.serviceType === 'TERRAFORM' && (
              <ServiceTerraformResourcesSection
                service={service}
                terraformResourcesSection={terraformResourcesSection}
              />
            )}
            {!isArgoCd(service) && (
              <RecentActivitySection
                scope={{
                  type: 'service',
                  projectId: environment.project.id,
                  environmentId: environment.id,
                  serviceId: service.id,
                }}
              />
            )}
          </Section>
        </div>
      </div>
    </>
  )
}

export function ServiceOverview(props: ServiceOverviewProps) {
  return (
    <Suspense fallback={<ServiceOverviewSkeleton />}>
      <ServiceOverviewContent {...props} />
    </Suspense>
  )
}
