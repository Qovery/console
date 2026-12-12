import { Heading, MeasuredSkeleton, Section } from '@qovery/shared/ui'
import { InstanceMetricsSkeleton } from './instance-metrics/instance-metrics'
import { ServiceHeaderLayout } from './service-header/service-header'
import { ServiceLastDeploymentSkeleton } from './service-last-deployment/service-last-deployment'
import { ServiceOverviewLayout } from './service-overview-layout'

export function ServiceOverviewSkeleton() {
  return (
    <ServiceOverviewLayout>
      <MeasuredSkeleton loading label="Loading service">
        <ServiceHeaderLayout
          identity={<span className="text-xl font-medium">Application service</span>}
          description="Production application"
          metadata={<span className="text-sm">Repository and service settings</span>}
        />
      </MeasuredSkeleton>
      <Section className="gap-3">
        <div className="flex items-center justify-between gap-2">
          <Heading>Last deployment</Heading>
          <MeasuredSkeleton loading>
            <span className="text-ssm">See all deployments</span>
          </MeasuredSkeleton>
        </div>
        <ServiceLastDeploymentSkeleton />
      </Section>
      <Section className="gap-3">
        <Heading>Instances</Heading>
        <InstanceMetricsSkeleton />
      </Section>
    </ServiceOverviewLayout>
  )
}

export default ServiceOverviewSkeleton
