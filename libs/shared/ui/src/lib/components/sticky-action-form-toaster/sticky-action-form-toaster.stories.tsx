import type { Meta, StoryFn } from '@storybook/react-webpack5'
import { StickyActionFormToaster } from './sticky-action-form-toaster'

export default {
  component: StickyActionFormToaster,
  title: 'StickyActionFormToaster',
} as Meta<typeof StickyActionFormToaster>

const Template: StoryFn<typeof StickyActionFormToaster> = (args) => <StickyActionFormToaster {...args} />

export const Primary = Template.bind({})
Primary.args = {
  description: 'Warning, there are still unsaved changes!',
  resetLabel: '',
  submitLabel: 'Save modifications',
  disabledValidation: false,
}

export const DiscardAndSave = Template.bind({})
DiscardAndSave.args = {
  visible: true,
  description: '2 unsaved changes',
  resetLabel: 'Discard',
  submitLabel: 'Save',
  disabledValidation: false,
  onReset: () => undefined,
  onSubmit: () => undefined,
}

export const Saving = Template.bind({})
Saving.args = {
  ...DiscardAndSave.args,
  loading: true,
}

export const NodeDescription = Template.bind({})
NodeDescription.args = {
  ...DiscardAndSave.args,
  description: (
    <>
      <strong>2</strong> unsaved changes
    </>
  ),
}
