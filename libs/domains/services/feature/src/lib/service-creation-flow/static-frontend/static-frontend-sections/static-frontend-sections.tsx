import { useParams } from '@tanstack/react-router'
import { APIVariableTypeEnum, type VariableResponse } from 'qovery-typescript-axios'
import { useRef, useState } from 'react'
import { useDropzone } from 'react-dropzone'
import { Controller, FormProvider, useForm } from 'react-hook-form'
import { type CreateUpdateVariableModalSubmitData, VariableFormModal } from '@qovery/domains/variables/feature'
import { type VariableData } from '@qovery/shared/interfaces'
import {
  Accordion,
  Button,
  CodeEditor,
  EmptyState,
  Icon,
  InputToggle,
  ModalCrud,
  Tooltip,
  useModal,
} from '@qovery/shared/ui'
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

interface VariableFieldsProps {
  variables: VariableData[]
  onVariablesChange: (variables: VariableData[]) => void
}

export function StaticFrontendVariablesAccordion({
  variables,
  onVariablesChange,
  disabled,
}: VariableFieldsProps & { disabled: boolean }) {
  const [pending, setPending] = useState<VariableData[] | null>(null)
  const [error, setError] = useState('')
  const reader = useRef<FileReader | null>(null)
  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    noClick: true,
    noKeyboard: true,
    multiple: false,
    disabled,
    onDrop(files, rejected) {
      reader.current?.abort()
      setPending(null)
      setError('')
      const file = files[0]
      if (rejected.length || files.length !== 1 || !/^\.env(?:\.[\w.-]+)?$/i.test(file.name)) {
        setError('Choose one .env file, such as .env or .env.local.')
        return
      }
      const next = new FileReader()
      reader.current = next
      next.onerror = () => setError('Could not read the file.')
      next.onload = () => {
        const incoming = mergeVariables([], parseDotEnv(String(next.result)))
        if (!incoming.length) {
          setError('No valid KEY=value pairs found.')
          return
        }
        setPending(incoming)
      }
      next.readAsText(file)
    },
  })
  return (
    <Accordion.Item
      value="variables"
      className="mt-0 border-t border-neutral last:rounded-b-xl data-[state=open]:bg-surface-neutral-subtle"
    >
      <input {...getInputProps({ 'aria-label': 'Choose .env file' })} />
      <h3>
        <Accordion.Trigger
          aria-label="Environment variables"
          className="w-full cursor-pointer gap-2 bg-transparent px-4 font-medium text-neutral focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-brand-strong"
          iconClassName="text-xs"
        >
          <span className="shrink-0">Environment variables</span>
          {error && (
            <span role="alert" className="ml-auto text-right text-xs font-normal text-negative">
              {error}
            </span>
          )}
          {!error && variables.length > 0 && (
            <span className="ml-auto truncate text-xs font-normal text-neutral-subtle">
              {variables.length} {variables.length === 1 ? 'variable' : 'variables'}
            </span>
          )}
        </Accordion.Trigger>
      </h3>
      <Accordion.Content className="-mx-px rounded-t-lg border-x border-t border-neutral bg-surface-neutral">
        {pending ? (
          <div className="flex flex-wrap items-center gap-2 p-4 text-sm text-neutral">
            <p className="mr-auto">
              {pending.length} {pending.length === 1 ? 'variable' : 'variables'} found. Matching keys will be replaced.
            </p>
            <Button type="button" size="sm" color="neutral" variant="plain" onClick={() => setPending(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              color="neutral"
              onClick={() => {
                onVariablesChange(mergeVariables(variables, pending))
                setPending(null)
              }}
            >
              Import variables
            </Button>
          </div>
        ) : (
          <div {...(variables.length === 0 ? getRootProps() : {})} className="relative">
            {!variables.length && isDragActive && (
              <div
                role="status"
                className="pointer-events-none absolute inset-1 z-10 flex items-center justify-center rounded-b-lg rounded-t border border-dashed border-brand bg-surface-neutral text-sm font-medium text-neutral"
              >
                Drop your .env file here
              </div>
            )}
            <StaticFrontendVariablesFields
              variables={variables}
              onVariablesChange={(next) => {
                setError('')
                onVariablesChange(next)
              }}
              chooseFile={open}
            />
          </div>
        )}
      </Accordion.Content>
    </Accordion.Item>
  )
}

function StaticFrontendVariablesFields({
  variables,
  onVariablesChange,
  chooseFile,
}: VariableFieldsProps & { chooseFile: () => void }) {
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
          existingKeys={variables.flatMap(({ variable }, i) => (i !== index && variable ? [variable] : []))}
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

  const empty = variables.length === 0
  const actions = (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <Button
        type="button"
        color="neutral"
        variant="solid"
        size={empty ? 'md' : 'sm'}
        className="text-ssm"
        onClick={() => openVariableModal()}
      >
        <Icon iconName="key" className="text-ssm" />
        Add variable
      </Button>
      <Button
        type="button"
        color="neutral"
        variant="outline"
        size={empty ? 'md' : 'sm'}
        className="text-ssm"
        onClick={() => openVariableModal({ isSecret: true })}
      >
        <Icon iconName="lock-keyhole" iconStyle="regular" className="text-ssm" />
        Add secret
      </Button>
      <Button
        type="button"
        color="neutral"
        variant="plain"
        size={empty ? 'md' : 'sm'}
        className="text-ssm"
        onClick={openDotEnvModal}
      >
        <Icon iconName="paste" iconStyle="regular" className="text-ssm" />
        Paste .env
      </Button>
    </div>
  )
  return (
    <>
      <button
        type="button"
        className="sr-only focus:not-sr-only focus:mb-2 focus:text-sm focus:underline"
        onClick={chooseFile}
      >
        Choose a .env file
      </button>
      {!empty && <div className="flex justify-end border-b border-neutral px-4 py-3">{actions}</div>}
      <div className="overflow-hidden">
        {empty ? (
          <EmptyState
            title="No environment variables added yet"
            icon="lock-keyhole"
            className="h-auto rounded-none border-0 bg-surface-neutral px-8 py-8"
          >
            {actions}
          </EmptyState>
        ) : (
          <>
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_128px] border-b border-neutral text-xs">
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
                className="grid min-h-[60px] grid-cols-[minmax(0,1fr)_minmax(0,1fr)_128px] border-b border-neutral last:border-b-0"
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
                    <span className="flex min-w-0 items-center gap-1">
                      <Icon iconName="lock-keyhole" iconStyle="regular" className="text-xs text-neutral-subtle" />
                      <span className="translate-y-[0.12em] overflow-hidden">***********************</span>
                    </span>
                  ) : (
                    <span className="truncate">{variable.value || '-'}</span>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 border-l border-neutral px-4 py-2">
                  <Tooltip content="Is secret">
                    <div>
                      <InputToggle
                        small
                        ariaLabel={`Secret for ${variable.variable}`}
                        value={Boolean(variable.isSecret)}
                        onChange={(isSecret) =>
                          onVariablesChange(variables.map((item, i) => (i === index ? { ...item, isSecret } : item)))
                        }
                      />
                    </div>
                  </Tooltip>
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
    </>
  )
}
