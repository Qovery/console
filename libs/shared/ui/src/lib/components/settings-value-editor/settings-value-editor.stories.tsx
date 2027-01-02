import { type Meta, type StoryObj } from '@storybook/react-webpack5'
import { useRef, useState } from 'react'
import { type EditorMode } from './editor-mode'
import { OpenEditorButton } from './open-editor-button'
import { SettingsValueEditor } from './settings-value-editor'

const statusCodesMode: EditorMode<string> = {
  language: 'plaintext',
  initialText: (value) => value.split(',').join('\n'),
  validate: (text) => {
    const lines = text.split('\n')
    const errors = lines.flatMap((line, index) => {
      const code = Number(line.trim())
      return line.trim() === '' || (Number.isInteger(code) && code >= 100 && code <= 599)
        ? []
        : [{ line: index + 1, message: `${line.trim()} is not a status code. Expected a number from 100 to 599.` }]
    })
    const count = lines.filter((line) => line.trim() !== '').length
    return {
      errors,
      status: errors.length > 0 ? `${errors.length} errors to fix` : `${count} status codes`,
    }
  },
  toValue: (text) =>
    text
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .join(','),
  isSame: (a, b) => a === b,
}

interface StoryArgs {
  value: string
  readOnly?: boolean
}

function SettingsValueEditorStory(args: StoryArgs) {
  return <StoryRow key={args.value} {...args} />
}

function StoryRow({ value, readOnly }: StoryArgs) {
  const [open, setOpen] = useState(true)
  const [savedValue, setSavedValue] = useState(value)
  const triggerRef = useRef<HTMLButtonElement>(null)

  return (
    <div className="flex items-center gap-2 text-sm text-neutral">
      <span className="font-code">{savedValue}</span>
      <OpenEditorButton ref={triggerRef} readOnly={readOnly} onClick={() => setOpen(true)} />
      <SettingsValueEditor
        open={open}
        onOpenChange={setOpen}
        onConfirm={setSavedValue}
        title="Custom HTTP errors"
        description="One status code per line. NGINX serves its own error page for these codes."
        settingKey="nginx.controller.custom_http_errors"
        value={savedValue}
        mode={statusCodesMode}
        readOnly={readOnly}
        triggerRef={triggerRef}
      />
    </div>
  )
}

const meta: Meta<typeof SettingsValueEditorStory> = {
  component: SettingsValueEditorStory,
  title: 'SettingsValueEditor',
}

export default meta

type Story = StoryObj<typeof SettingsValueEditorStory>

export const Edit: Story = {
  args: { value: '502,503,504' },
}

export const ManyErrors: Story = {
  args: { value: '502,abc,6000,99,foo,503,bar' },
}

export const View: Story = {
  args: { value: '502,503,504', readOnly: true },
}
