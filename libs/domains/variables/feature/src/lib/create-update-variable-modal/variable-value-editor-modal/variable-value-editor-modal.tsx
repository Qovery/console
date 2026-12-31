import { type FormEventHandler, useEffect } from 'react'
import { Controller, FormProvider, useForm } from 'react-hook-form'
import { type VariableScope } from '@qovery/domains/variables/data-access'
import { CodeEditor, FullScreenEditorFrame, ModalCrud } from '@qovery/shared/ui'
import { CodeEditorVariable } from '../../code-editor-variable/code-editor-variable'

type VariableValueEditorModalScope = Extract<VariableScope, 'APPLICATION' | 'CONTAINER' | 'JOB' | 'HELM' | 'TERRAFORM'>

const VALUE_EDITOR_HEIGHT = 'calc(100dvh - 238px)'

export interface VariableValueEditorModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  value?: string | null
  onSave: (value: string) => void
  title: string
  description: string
  language: string
  environmentId?: string
  serviceId?: string
  scope?: VariableValueEditorModalScope
}

export function VariableValueEditorModal({
  open,
  onOpenChange,
  value,
  onSave,
  title,
  description,
  language,
  environmentId,
  serviceId,
  scope,
}: VariableValueEditorModalProps) {
  const methods = useForm<{ value: string }>({
    mode: 'onChange',
    defaultValues: {
      value: value ?? '',
    },
  })

  useEffect(() => {
    if (open) {
      methods.reset({ value: value ?? '' })
    }
  }, [methods, open, value])

  const handleClose = () => onOpenChange(false)
  const handleSubmit: FormEventHandler<HTMLFormElement> = (event) => {
    event.stopPropagation()

    return methods.handleSubmit(({ value }) => {
      onSave(value)
      handleClose()
    })(event)
  }

  return (
    <FullScreenEditorFrame open={open} onOpenChange={onOpenChange} title={title} description={description}>
      <FormProvider {...methods}>
        <ModalCrud
          title={title}
          description={description}
          onSubmit={handleSubmit}
          onClose={handleClose}
          submitLabel="Confirm"
        >
          <div className="overflow-hidden rounded-md border border-neutral">
            <Controller
              name="value"
              control={methods.control}
              render={({ field }) =>
                environmentId ? (
                  <CodeEditorVariable
                    environmentId={environmentId}
                    serviceId={serviceId}
                    scope={scope}
                    width="100%"
                    height={VALUE_EDITOR_HEIGHT}
                    language={language}
                    value={field.value}
                    onChange={field.onChange}
                  />
                ) : (
                  <CodeEditor
                    width="100%"
                    height={VALUE_EDITOR_HEIGHT}
                    language={language}
                    value={field.value}
                    onChange={field.onChange}
                  />
                )
              }
            />
          </div>
        </ModalCrud>
      </FormProvider>
    </FullScreenEditorFrame>
  )
}

export default VariableValueEditorModal
