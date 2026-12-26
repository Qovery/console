import { Heading, InputSearch, MeasuredSkeleton } from '@qovery/shared/ui'
import { DeploymentLogStepRow } from './deployment-log-step-row'

const ignoreSampleInteraction = () => undefined

const samplePhases = [
  { label: 'Pre-check', steps: ['Check configuration', 'Validate resources', 'Check dependencies'] },
  { label: 'Build', steps: ['Clone repository', 'Build image', 'Push image'] },
  { label: 'Deploy', steps: ['Deploy resources', 'Check readiness'] },
]

export function DeploymentLogsSkeleton() {
  return (
    <div role="status" aria-label="Loading deployment logs" className="h-full w-full overflow-y-auto">
      <MeasuredSkeleton loading>
        <section className="container mx-auto flex flex-col gap-3 px-4 pb-10 pt-8">
          <div className="flex items-center justify-between gap-4">
            <Heading level={2}>Logs</Heading>
            <InputSearch
              className="w-[200px]"
              customSize="h-8 pl-[30px] text-sm"
              placeholder="Search logs"
              value=""
              onChange={ignoreSampleInteraction}
            />
          </div>
          {samplePhases.map(({ label, steps }) => (
            <div key={label} className="rounded-lg border border-neutral bg-surface-neutral-subtle">
              <div className="flex h-12 items-center px-4">
                <Heading level={3}>{label}</Heading>
              </div>
              <div className="-mx-px -mb-px overflow-hidden rounded-lg border border-neutral bg-surface-neutral">
                {steps.map((name) => (
                  <DeploymentLogStepRow
                    key={name}
                    step={{ name, isLive: false, lines: [], status: 'SUCCESS', durationSec: 30 }}
                    label={name}
                    isOpen={false}
                    searchQuery=""
                    onToggle={ignoreSampleInteraction}
                    onSelectLine={ignoreSampleInteraction}
                    onScrolledToLine={ignoreSampleInteraction}
                  />
                ))}
              </div>
            </div>
          ))}
        </section>
      </MeasuredSkeleton>
    </div>
  )
}
