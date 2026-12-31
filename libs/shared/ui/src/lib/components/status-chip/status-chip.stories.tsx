import type { Meta } from '@storybook/react-webpack5'
import { StateEnum, StepMetricStatusEnum } from 'qovery-typescript-axios'
import { RunningState } from '@qovery/shared/enums'
import { StatusChip, type StatusChipProps } from './status-chip'

const AllStatus = [...Object.values(RunningState), ...Object.values(StateEnum), ...Object.values(StepMetricStatusEnum)]

const Story: Meta<typeof StatusChip> = {
  component: StatusChip,
  title: 'Status/StatusChip',
  argTypes: {
    status: {
      options: AllStatus,
      defaultValue: StateEnum.DEPLOYED,
      control: { type: 'select' },
    },
  },
  decorators: [
    (Story) => (
      <div style={{ background: 'white', padding: '3em' }}>
        <div className="inline-flex">
          <Story />
        </div>
      </div>
    ),
  ],
}

export const Primary = {
  render: (props: StatusChipProps) => <StatusChip {...props} />,
}

export default Story

const deploymentStatuses = [
  'QUEUED',
  'DEPLOYING',
  'BUILDING',
  'RESTARTING',
  'STOPPING',
  'CANCELING',
  'DELETING',
  'DEPLOYED',
  'RESTARTED',
  'WARNING',
  'ERROR',
  'BUILD_ERROR',
  'SKIPPED',
  'STOPPED',
  'CANCELED',
  'DELETED',
  'UNKNOWN',
] as const

export const Deployment = {
  render: () => (
    <div className="grid grid-cols-[auto_repeat(3,auto)] items-center gap-3 text-sm text-neutral">
      <span>Status</span>
      <span>Operation</span>
      <span>Monochrome</span>
      <span>Summary</span>
      {deploymentStatuses.map((status) => (
        <div className="contents" key={status}>
          <span>{status}</span>
          <StatusChip presentation="deployment" status={status} />
          <StatusChip presentation="deployment" variant="monochrome" status={status} />
          <StatusChip presentation="summary" status={status} />
        </div>
      ))}
    </div>
  ),
}
