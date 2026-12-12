import { Heading, Section } from '@qovery/shared/ui'
import { InstanceMetricsSample } from './instance-metrics/instance-metrics'
import { ServiceHeaderLayout } from './service-header/service-header'
import { ServiceLastDeploymentSample } from './service-last-deployment/service-last-deployment'
import { ServiceOverviewLayout } from './service-overview-layout'

export function ServiceOverviewSample() {
  return (
    <ServiceOverviewLayout>
      <ServiceHeaderLayout
        identity={<span className="text-xl font-medium">Application service</span>}
        description="Production application"
        metadata={<span className="text-sm">Repository and service settings</span>}
      />
      <Section className="gap-3">
        <div className="flex items-center justify-between gap-2">
          <Heading>Last deployment</Heading>
          <span className="text-ssm">See all deployments</span>
        </div>
        <ServiceLastDeploymentSample />
      </Section>
      <Section className="gap-3">
        <Heading>Instances</Heading>
        <InstanceMetricsSample />
      </Section>
    </ServiceOverviewLayout>
  )
}

export default ServiceOverviewSample
