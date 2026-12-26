import type { Meta, StoryFn } from '@storybook/react-webpack5'
import Button from '../button/button'
import { Skeleton, type SkeletonProps } from './skeleton'
import { MeasuredSkeleton } from './skeleton-provider'

export default {
  component: Skeleton,
  title: 'Skeleton',
} as Meta

const Template: StoryFn<SkeletonProps> = (args) => (
  <Skeleton {...args}>
    <Button type="button" size="lg">
      Not hidden by Skeleton
    </Button>
  </Skeleton>
)

export const Primary = Template.bind({})

Primary.args = {
  show: true,
  width: 177,
  height: 36,
  rounded: false,
  square: false,
}

export const Measured: StoryFn<SkeletonProps> = ({ show }) => (
  <MeasuredSkeleton loading={show} label="Loading deployment">
    <article className="flex items-center justify-between gap-4 rounded-md border border-neutral p-4">
      <div>
        <p className="font-medium">Production deployment</p>
        <p className="text-sm text-neutral-subtle">Application service</p>
      </div>
      <Button size="sm">View logs</Button>
    </article>
  </MeasuredSkeleton>
)
Measured.args = { show: true }
