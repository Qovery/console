import { useParams } from '@tanstack/react-router'
import { APIVariableTypeEnum, type VariableResponse } from 'qovery-typescript-axios'
import { Controller, FormProvider, useForm } from 'react-hook-form'
import { type CreateUpdateVariableModalSubmitData, VariableFormModal } from '@qovery/domains/variables/feature'
import { type VariableData } from '@qovery/shared/interfaces'
import { Button, CodeEditor, EmptyState, Icon, ModalCrud, Tooltip, useModal } from '@qovery/shared/ui'
import { mergeVariables, parseDotEnv } from '../static-frontend-utils/static-frontend-utils'

function DotEnvModal({ onClose, onSubmit }: { onClose: () => void; onSubmit: (content: string) => void }) {
  const methods = useForm<{ content: string }>({ defaultValues: { content: '' } })
  const content = methods.watch('content')

  return (
    <FormProvider {...methods}>
      <ModalCrud
        title="Paste .env"
        description="Keys containing SECRET, TOKEN, PASSWORD or KEY are added as secrets. Existing keys are replaced."
        submitLabel="Import variables"
        submitDisabled={!content.trim()}
        onClose={onClose}
        onSubmit={methods.handleSubmit(({ content }) => {
          onSubmit(content)
          onClose()
        })}
      >
        <div className="overflow-hidden rounded-md border border-neutral">
          <Controller
            name="content"
            control={methods.control}
            render={({ field }) => (
              <CodeEditor
                height="280px"
                language="ini"
                value={field.value}
                onChange={(value) => field.onChange(value ?? '')}
              />
            )}
          />
        </div>
      </ModalCrud>
    </FormProvider>
  )
}

function toModalVariable(variable: VariableData, index: number): VariableResponse {
  return {
    id: `local-variable-${index}`,
    key: variable.variable ?? '',
    value: variable.value ?? '',
    description: variable.description ?? '',
    is_secret: variable.isSecret,
    scope: 'BUILD',
    variable_type: APIVariableTypeEnum.VALUE,
    mount_path: null,
    enable_interpolation_in_file: false,
  } as VariableResponse
}

function fromModalVariable(data: CreateUpdateVariableModalSubmitData): VariableData {
  return {
    variable: data.key,
    value: data.value ?? '',
    scope: data.scope,
    isSecret: data.isSecret,
    description: data.description?.trim() ? data.description : undefined,
  }
}

// Same card as the variables step of the application creation flow, plus a quick .env paste.
export function StaticFrontendVariablesFields({
  variables,
  onVariablesChange,
}: {
  variables: VariableData[]
  onVariablesChange: (variables: VariableData[]) => void
}) {
  const { projectId = '', environmentId = '' } = useParams({ strict: false })
  const { openModal, closeModal } = useModal()
  const openVariableModal = ({ isSecret = false, index }: { isSecret?: boolean; index?: number } = {}) => {
    const currentVariable = typeof index === 'number' ? variables[index] : undefined

    openModal({
      content: (
        <VariableFormModal
          closeModal={closeModal}
          mode={currentVariable ? 'UPDATE' : 'CREATE'}
          type={APIVariableTypeEnum.VALUE}
          variable={currentVariable && typeof index === 'number' ? toModalVariable(currentVariable, index) : undefined}
          onSubmit={(data) => {
            const variable = fromModalVariable(data)
            onVariablesChange(
              typeof index === 'number'
                ? variables.map((current, i) => (i === index ? variable : current))
                : [...variables, variable]
            )
          }}
          scope="BUILD"
          isSecret={currentVariable ? currentVariable.isSecret : isSecret}
          projectId={projectId}
          environmentId={environmentId}
        />
      ),
      options: {
        fakeModal: true,
      },
    })
  }

  const openDotEnvModal = () =>
    openModal({
      content: (
        <DotEnvModal
          onClose={closeModal}
          onSubmit={(content) => onVariablesChange(mergeVariables(variables, parseDotEnv(content)))}
        />
      ),
    })

  const headerActions = (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <Button type="button" color="neutral" variant="plain" size="sm" className="text-ssm" onClick={openDotEnvModal}>
        <Icon iconName="paste" iconStyle="regular" className="text-ssm" />
        Paste .env
      </Button>
      <Button
        type="button"
        color="neutral"
        variant="outline"
        size="sm"
        className="text-ssm"
        onClick={() => openVariableModal({ isSecret: true })}
      >
        <Icon iconName="lock-keyhole" iconStyle="regular" className="text-ssm" />
        Add secret
      </Button>
      <Button
        type="button"
        color="neutral"
        variant="solid"
        size="sm"
        className="text-ssm"
        onClick={() => openVariableModal()}
      >
        <Icon iconName="key" className="text-ssm" />
        Add variable
      </Button>
    </div>
  )

  return (
    <section>
      <div className="relative overflow-hidden rounded-t-lg border-x border-t border-neutral bg-surface-neutral-subtle">
        <div className="flex min-h-[52px] items-center justify-between px-4 pb-5 pt-3">
          <p className="text-sm font-medium text-neutral">Build variables</p>
          {variables.length > 0 && headerActions}
        </div>
      </div>

      <div className="relative -mt-2 rounded-lg">
        <div className="overflow-hidden rounded-lg border border-neutral bg-surface-neutral">
          {variables.length === 0 ? (
            <EmptyState
              title="No build variables added yet"
              icon="lock-keyhole"
              className="h-auto rounded-none border-0 bg-transparent px-8 py-8"
            >
              {headerActions}
            </EmptyState>
          ) : (
            <>
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_88px] border-b border-neutral text-xs">
                <div className="flex h-11 items-center px-4 font-code font-normal text-neutral">Name</div>
                <div className="flex h-11 items-center border-l border-neutral px-4 font-code font-normal text-neutral">
                  Value
                </div>
                <div className="flex h-11 items-center justify-start border-l border-neutral px-4 font-code font-normal text-neutral">
                  Actions
                </div>
              </div>

              {variables.map((variable, index) => (
                <div
                  key={`${variable.variable}-${index}`}
                  className="grid min-h-[60px] grid-cols-[minmax(0,1fr)_minmax(0,1fr)_88px] border-b border-neutral last:border-b-0"
                >
                  <div className="flex min-w-0 flex-col justify-center gap-1 px-4 py-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate text-sm font-medium text-neutral">{variable.variable}</span>
                      {variable.description && (
                        <Tooltip content={variable.description}>
                          <span>
                            <Icon iconName="circle-info" iconStyle="regular" className="text-neutral-subtle" />
                          </span>
                        </Tooltip>
                      )}
                    </div>
                  </div>

                  <div className="flex min-w-0 items-center border-l border-neutral px-4 py-2 text-sm text-neutral">
                    {variable.isSecret ? (
                      <span className="flex items-center gap-1">
                        <Icon iconName="lock-keyhole" iconStyle="regular" className="text-xs text-neutral-subtle" />
                        ***********************
                      </span>
                    ) : (
                      <span className="truncate">{variable.value || '-'}</span>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-2 border-l border-neutral px-4 py-2">
                    <Button
                      aria-label={`Edit ${variable.variable}`}
                      type="button"
                      color="neutral"
                      variant="outline"
                      size="xs"
                      iconOnly
                      onClick={() => openVariableModal({ index })}
                    >
                      <Icon iconName="pen" />
                    </Button>
                    <Button
                      aria-label={`Delete ${variable.variable}`}
                      type="button"
                      color="neutral"
                      variant="outline"
                      size="xs"
                      iconOnly
                      onClick={() => onVariablesChange(variables.filter((_, i) => i !== index))}
                    >
                      <Icon iconName="trash" />
                    </Button>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </section>
  )
}
