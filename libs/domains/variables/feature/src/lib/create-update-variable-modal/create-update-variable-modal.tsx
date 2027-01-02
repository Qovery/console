import { type APIVariableScopeEnum, type APIVariableTypeEnum } from 'qovery-typescript-axios'
import { useId, useRef, useState } from 'react'
import { Controller, FormProvider, useForm } from 'react-hook-form'
import { match } from 'ts-pattern'
import { type VariableResponse } from '@qovery/domains/variables/data-access'
import { isExternalSecretVariable } from '@qovery/domains/variables/util'
import {
  Button,
  Callout,
  Checkbox,
  Icon,
  InputSelect,
  InputText,
  InputTextArea,
  InputToggle,
  ModalCrud,
  SegmentedControl,
  Tooltip,
  useModal,
} from '@qovery/shared/ui'
import {
  computeAvailableScope,
  environmentVariableFile,
  generateScopeLabel,
  getEnvironmentVariableFileMountPath,
} from '@qovery/shared/util-js'
import DropdownVariable from '../dropdown-variable/dropdown-variable'
import { useCreateVariableAlias } from '../hooks/use-create-variable-alias/use-create-variable-alias'
import { useCreateVariableOverride } from '../hooks/use-create-variable-override/use-create-variable-override'
import { useCreateVariable } from '../hooks/use-create-variable/use-create-variable'
import { useEditVariable } from '../hooks/use-edit-variable/use-edit-variable'
import { VariableValueEditorModal } from './variable-value-editor-modal/variable-value-editor-modal'

type Scope = Exclude<keyof typeof APIVariableScopeEnum, 'BUILT_IN'>
type ValueEditorScope = Extract<Scope, 'APPLICATION' | 'CONTAINER' | 'JOB' | 'HELM' | 'TERRAFORM'>

function isValueEditorScope(scope: Scope | undefined): scope is ValueEditorScope {
  return ['APPLICATION', 'CONTAINER', 'JOB', 'HELM', 'TERRAFORM'].includes(scope ?? '')
}

function getValueEditorLanguage({ isFile, mountPath }: { isFile: boolean; mountPath?: string }) {
  if (!isFile || !mountPath) {
    return 'plaintext'
  }

  const normalizedMountPath = mountPath.toLowerCase()

  if (normalizedMountPath.endsWith('.yaml') || normalizedMountPath.endsWith('.yml')) {
    return 'yaml'
  }

  if (normalizedMountPath.endsWith('.json')) {
    return 'json'
  }

  return 'plaintext'
}

export type CreateUpdateVariableModalSubmitData = {
  key: string
  value?: string | null
  description?: string
  scope: Scope
  isSecret: boolean
  enable_interpolation_in_file?: boolean
  mountPath?: string
  isFile: boolean
}

type CreateUpdateVariableModalScopeProps =
  | {
      scope: Extract<Scope, 'PROJECT'>
      projectId: string
    }
  | {
      scope: Extract<Scope, 'ENVIRONMENT'>
      projectId: string
      environmentId: string
    }
  | {
      scope: Exclude<Scope, 'PROJECT' | 'ENVIRONMENT'>
      projectId: string
      environmentId: string
      serviceId: string
    }

export type VariableFormModalProps = {
  closeModal: () => void
  onSubmit: (data: CreateUpdateVariableModalSubmitData) => void | Promise<void>
  loading?: boolean
  variable?: VariableResponse
  mode: 'CREATE' | 'UPDATE'
  type: keyof typeof APIVariableTypeEnum
  isSecret?: boolean
  hasClusterSecretManagerConfigured?: boolean
  // Prefill used when the modal is opened from another flow, e.g. an override proposed after a creation conflict
  defaultValue?: string | null
  defaultScope?: keyof typeof APIVariableScopeEnum
  // Other keys of a list that is not persisted yet, where the API cannot report a conflict
  existingKeys?: string[]
  scope: Scope
  projectId?: string
  environmentId?: string
  serviceId?: string
}

export function VariableFormModal(props: VariableFormModalProps) {
  const {
    scope,
    closeModal,
    onSubmit,
    loading = false,
    variable,
    mode,
    type,
    isSecret,
    hasClusterSecretManagerConfigured = false,
    defaultValue,
    defaultScope: initialScope,
    existingKeys,
  } = props
  const isCreateValue = mode === 'CREATE' && type === 'VALUE'
  const [isFileVariable, setIsFileVariable] = useState(() =>
    Boolean(type === 'FILE' || (variable && environmentVariableFile(variable)))
  )
  const { enableAlertClickOutside } = useModal()
  const [isValueEditorOpen, setIsValueEditorOpen] = useState(false)
  const [showSecretValue, setShowSecretValue] = useState(false)
  const showSecretValueId = useId()
  const isSecretVariable = isCreateValue ? Boolean(isSecret) : Boolean(variable?.is_secret)

  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  const handleInsertVariable = ({
    variableKey,
    value,
    onChange,
  }: {
    variableKey: string
    value: string
    onChange: (value: string) => void
  }) => {
    const textarea = textareaRef.current
    if (!textarea) return

    const startPos = textarea.selectionStart ?? 0
    const endPos = textarea.selectionEnd ?? 0

    const newValue = value.substring(0, startPos) + `{{${variableKey}}}` + value.substring(endPos)

    onChange(newValue)
    // setTimeout is required to refocus the textarea after a potential re-render caused by the value update.
    setTimeout(() => textarea?.focus(), 50)
  }

  // Compute available scopes
  const availableScopes: Scope[] =
    scope === 'BUILD'
      ? ['BUILD']
      : (computeAvailableScope(variable?.scope, false, scope, type === 'OVERRIDE') as Scope[])

  const defaultScope =
    availableScopes.find((availableScope) => availableScope === initialScope) ??
    // Check if it's a file and the scope is one of services and assign the default scope to 'ENVIRONMENT'
    (isFileVariable && ['APPLICATION', 'CONTAINER', 'JOB', 'HELM'].includes(scope)
      ? 'ENVIRONMENT'
      : variable?.scope === 'BUILT_IN'
        ? undefined
        : mode === 'CREATE' && type === 'OVERRIDE'
          ? availableScopes[0]
          : variable?.scope
            ? variable.scope
            : availableScopes[availableScopes.length - 1])

  const mountPath = getEnvironmentVariableFileMountPath(variable)

  const methods = useForm<{
    key: string
    value?: string | null
    description?: string
    scope: Scope
    isSecret: boolean
    enable_interpolation_in_file?: boolean
    mountPath?: string
  }>({
    defaultValues: {
      key: variable?.key,
      scope: defaultScope,
      value: defaultValue !== undefined ? defaultValue : variable?.value,
      isSecret: isSecretVariable,
      description: variable?.description,
      enable_interpolation_in_file: isFileVariable ? variable?.enable_interpolation_in_file ?? true : undefined,
      mountPath,
    },
    mode: 'onChange',
  })

  const handleVariableFormatChange = (isFileSelected: boolean) => {
    setIsFileVariable(isFileSelected)

    if (!isFileSelected) {
      return
    }

    if (methods.getValues('enable_interpolation_in_file') === undefined) {
      methods.setValue('enable_interpolation_in_file', true)
    }

    const currentScope = methods.getValues('scope')

    if (currentScope && ['APPLICATION', 'CONTAINER', 'JOB', 'HELM'].includes(currentScope)) {
      methods.setValue('scope', 'ENVIRONMENT', { shouldValidate: true, shouldDirty: true })
    }
  }

  methods.watch(() => enableAlertClickOutside(methods.formState.isDirty))
  const watchScope = methods.watch('scope')
  const watchMountPath = methods.watch('mountPath')
  const valueEditorLanguage = getValueEditorLanguage({ isFile: isFileVariable, mountPath: watchMountPath })
  const valueEditorServiceId = isValueEditorScope(watchScope) ? props.serviceId : undefined
  const valueEditorScope = isValueEditorScope(watchScope) ? watchScope : undefined

  const _onSubmit = methods.handleSubmit(async (data) => {
    const cloneData = { ...data }

    // allow empty variable value
    if (!cloneData.value) cloneData.value = ''

    if (!isFileVariable) {
      delete cloneData.mountPath
      delete cloneData.enable_interpolation_in_file
    } else if (cloneData.enable_interpolation_in_file === undefined) {
      cloneData.enable_interpolation_in_file = true
    }

    try {
      await onSubmit({
        ...cloneData,
        isFile: isFileVariable,
      })
      closeModal()
    } catch (e) {
      console.error(e)
    }
  })

  let title = ''
  if (mode === 'CREATE' && type === 'VALUE') {
    title = 'New'
  } else if (mode === 'UPDATE') {
    title = 'Edit ' + (type === 'ALIAS' ? 'alias' : type === 'OVERRIDE' ? 'override' : '')
  } else if (mode === 'CREATE') {
    title = 'Create ' + (type === 'ALIAS' ? 'alias' : type === 'OVERRIDE' ? 'override' : '')
  }

  if (isCreateValue) {
    title += isSecretVariable ? ' secret' : ' variable'
  } else if (mode === 'UPDATE' && type !== 'ALIAS' && type !== 'OVERRIDE') {
    title += isSecretVariable ? ' secret' : ' variable'
  } else {
    title += ' variable'
  }

  title += isFileVariable ? ' file' : ''

  const description = match({ type, isFileVariable })
    .with({ type: 'ALIAS' }, () => 'Aliases allow you to specify a different name for a variable on a specific scope.')
    .with({ type: 'OVERRIDE' }, () => 'Overrides allow you to define a different env var value on a specific scope.')
    .with(
      { isFileVariable: true },
      () =>
        'The content of the Value field will be mounted as a file in the specified "Path". Accessing the environment variable at runtime will return the "Path" of the file.'
    )
    .otherwise(() =>
      isSecretVariable
        ? 'Secrets can only be accessed by your application at runtime. Use them for sensitive values such as tokens, credentials, and private configuration.'
        : "Environment variables can be accessed at both build and run time. Set them as ARGS in your Dockerfile to use them during build processes. At runtime, they're available to your application automatically."
    )

  return (
    <FormProvider {...methods}>
      <ModalCrud
        title={title}
        description={description}
        submitLabel="Confirm"
        onClose={closeModal}
        onSubmit={_onSubmit}
        loading={loading}
      >
        {isCreateValue && scope !== 'BUILD' && (
          <SegmentedControl.Root
            aria-label="Variable format"
            className="mb-3 w-full text-sm"
            value={isFileVariable ? 'FILE' : 'VALUE'}
            onValueChange={(value) => handleVariableFormatChange(value === 'FILE')}
          >
            <SegmentedControl.Item value="VALUE">Value</SegmentedControl.Item>
            <SegmentedControl.Item value="FILE">As file</SegmentedControl.Item>
          </SegmentedControl.Root>
        )}

        {type === 'ALIAS' || type === 'OVERRIDE' ? (
          <InputText className="mb-3" name="Variable" value={variable?.key} label="Variable" disabled />
        ) : (
          <Controller
            name="key"
            control={methods.control}
            rules={{
              required: 'Please enter a variable key.',
              validate: (key) =>
                !existingKeys?.some((existingKey) => existingKey.trim() === key.trim()) ||
                'This variable already exists.',
            }}
            render={({ field, fieldState: { error } }) => (
              <InputText
                className="mb-3"
                name={field.name}
                onChange={field.onChange}
                value={field.value}
                label="Variable"
                error={error?.message}
              />
            )}
          />
        )}

        {isFileVariable &&
          (type === 'ALIAS' || type === 'OVERRIDE' || mode === 'UPDATE' ? (
            <InputText className="mb-3" name="Path" value={mountPath} label="Path" disabled />
          ) : (
            <Controller
              name="mountPath"
              control={methods.control}
              rules={{
                required: 'Please enter a mount path.',
              }}
              render={({ field, fieldState: { error } }) => (
                <div
                  onFocusCapture={() => {
                    if (!field.value) {
                      field.onChange('/')
                    }
                  }}
                >
                  <InputText
                    className="mb-3"
                    name={field.name}
                    onChange={field.onChange}
                    value={field.value}
                    label="Path"
                    error={error?.message}
                  />
                </div>
              )}
            />
          ))}

        {type === 'ALIAS' && (
          <div>
            <div className="mb-3 flex items-center">
              <Icon
                iconName="arrow-turn-down-right"
                iconStyle="regular"
                className="ml-1 mr-2 text-2xs text-neutral-disabled"
              />
              <span className="mr-3 inline-flex h-4 items-center rounded-sm bg-surface-info-component px-1 text-2xs font-bold text-info">
                ALIAS
              </span>
            </div>

            <Controller
              name="key"
              control={methods.control}
              rules={{
                required: 'Please enter a variable key.',
              }}
              render={({ field, fieldState: { error } }) => (
                <InputText
                  className="mb-3"
                  name={field.name}
                  onChange={field.onChange}
                  value={field.value}
                  label="New variable"
                  error={error?.message}
                />
              )}
            />
          </div>
        )}

        {type === 'OVERRIDE' && (
          <div className="mb-3 flex items-center">
            <Icon
              iconName="arrow-turn-down-right"
              iconStyle="regular"
              className="ml-1 mr-2 text-2xs text-neutral-subtle"
            />
            <span className="mr-3 inline-flex h-4 items-center rounded-sm bg-surface-brand-component px-1 text-2xs font-bold text-brand">
              OVERRIDE
            </span>
          </div>
        )}

        {(type === 'VALUE' || type === 'FILE' || type === 'OVERRIDE') && (
          <Controller
            name="value"
            control={methods.control}
            render={({ field: { name, onChange, value }, fieldState: { error } }) => (
              <>
                <div className="mb-2 flex justify-end">
                  <Button type="button" size="sm" variant="outline" onClick={() => setIsValueEditorOpen(true)}>
                    <Icon iconName="arrows-maximize" iconStyle="regular" className="text-xs" />
                    Open editor
                  </Button>
                </div>
                <div className="relative">
                  <InputTextArea
                    ref={textareaRef}
                    className={isSecretVariable ? 'mb-2' : 'mb-3'}
                    name={name}
                    onChange={onChange}
                    value={value}
                    label="Value"
                    error={error?.message}
                    maskValue={isSecretVariable && !showSecretValue}
                  />
                  {props.environmentId && (
                    <DropdownVariable
                      environmentId={props.environmentId}
                      serviceId={valueEditorServiceId}
                      scope={valueEditorScope}
                      onChange={(variableKey) => handleInsertVariable({ variableKey, value: value || '', onChange })}
                    >
                      <Button
                        size="md"
                        type="button"
                        color="neutral"
                        variant="surface"
                        className="absolute bottom-1.5 right-1.5 w-8 justify-center"
                      >
                        <Icon className="text-sm" iconName="wand-magic-sparkles" />
                      </Button>
                    </DropdownVariable>
                  )}
                </div>
                {isSecretVariable && (
                  <div className="mb-3 flex w-fit items-center gap-2">
                    <Checkbox
                      id={showSecretValueId}
                      checked={showSecretValue}
                      onCheckedChange={(checked) => setShowSecretValue(checked === true)}
                    />
                    <label htmlFor={showSecretValueId} className="text-sm font-medium text-neutral">
                      Show value
                    </label>
                  </div>
                )}
                <VariableValueEditorModal
                  open={isValueEditorOpen}
                  onOpenChange={setIsValueEditorOpen}
                  value={value}
                  onSave={onChange}
                  title="Value editor"
                  description="Edit the value in a larger editor."
                  language={valueEditorLanguage}
                  environmentId={props.environmentId}
                  serviceId={valueEditorServiceId}
                  scope={valueEditorScope}
                />
              </>
            )}
          />
        )}

        {isFileVariable && (
          <Controller
            name="enable_interpolation_in_file"
            control={methods.control}
            render={({ field }) => (
              <InputToggle
                small
                align="top"
                className="mb-3 mt-5"
                value={field.value}
                onChange={field.onChange}
                title="Variable interpolation"
                description="Enable the variable interpolation feature within the file content. Use {{<var_name>}} to access the variable value."
              />
            )}
          />
        )}

        <Controller
          name="scope"
          control={methods.control}
          rules={{
            required: 'Please select a value.',
          }}
          render={({ field }) =>
            mode === 'UPDATE' ? (
              <InputText
                className="mb-3"
                name="Scope"
                value={generateScopeLabel(field.value)}
                label="Scope"
                rightElement={
                  <Tooltip content="Scope can't be changed. Re-create the var with the right scope." side="left">
                    <div>
                      <Icon iconName="circle-info" className="text-sm text-neutral-subtle" />
                    </div>
                  </Tooltip>
                }
                disabled
              />
            ) : (
              <InputSelect
                className="mb-4"
                portal
                options={availableScopes.map((s) => ({ value: s, label: generateScopeLabel(s) }))}
                onChange={field.onChange}
                value={field.value}
                label="Scope"
              />
            )
          }
        />

        {isCreateValue && isSecretVariable && hasClusterSecretManagerConfigured && (
          <Callout.Root color="yellow" className="mb-3">
            <Callout.Icon>
              <Icon iconName="exclamation-triangle" iconStyle="regular" />
            </Callout.Icon>
            <Callout.Text>
              Are you sure you want to create a Qovery secret? External secrets are already configured on this cluster.
            </Callout.Text>
          </Callout.Root>
        )}

        {scope === 'APPLICATION' && watchScope !== 'APPLICATION' && (
          <Callout.Root color="yellow" className="mb-3">
            <Callout.Icon>
              <Icon iconName="info-circle" iconStyle="regular" />
            </Callout.Icon>
            <Callout.Text className="relative top-0.5">
              Environment will need to be redeployed to apply this variable
            </Callout.Text>
          </Callout.Root>
        )}

        <Controller
          name="description"
          control={methods.control}
          rules={{
            maxLength: {
              value: 255,
              message: 'Description must be less than 255 characters.',
            },
          }}
          render={({ field, fieldState: { error } }) => (
            <InputText
              className="mb-3"
              name={field.name}
              onChange={field.onChange}
              value={field.value}
              label="Description (optional)"
              error={error?.message}
            />
          )}
        />
      </ModalCrud>
    </FormProvider>
  )
}

export type CreateUpdateVariableModalProps = {
  closeModal: () => void
  onSubmit?: (variable?: VariableResponse | void) => void
  variable?: VariableResponse
  mode: 'CREATE' | 'UPDATE'
  type: keyof typeof APIVariableTypeEnum
  isSecret?: boolean
  hasClusterSecretManagerConfigured?: boolean
  defaultValue?: string | null
  defaultScope?: keyof typeof APIVariableScopeEnum
} & CreateUpdateVariableModalScopeProps

// API-backed wrapper around VariableFormModal. Use VariableFormModal directly when a flow needs to collect variable data
// without persisting it immediately, for example before a service has been created.
export function CreateUpdateVariableModal(props: CreateUpdateVariableModalProps) {
  const { onSubmit, variable } = props
  const [loading, setLoading] = useState(false)
  const { openModal, enableAlertClickOutside } = useModal()

  const { mutateAsync: createVariable } = useCreateVariable({
    // Swap this modal for the override flow, keeping the value and scope the user picked
    onCreateOverride: ({ parentVariable, variableRequest }) => {
      // The creation form may have armed the unsaved-changes guard; the override form starts clean
      enableAlertClickOutside(false)
      openModal({
        content: (
          <CreateUpdateVariableModal
            {...props}
            // The modal provider renders this at the same position as the current modal: a new key forces a
            // remount so the override form starts from the parent variable, not from this form's state
            key={`override-${parentVariable.id}`}
            mode="CREATE"
            type="OVERRIDE"
            variable={parentVariable}
            defaultValue={variableRequest.value}
            defaultScope={variableRequest.variable_scope}
          />
        ),
        options: {
          fakeModal: true,
        },
      })
    },
  })
  const { mutateAsync: createVariableAlias } = useCreateVariableAlias()
  const { mutateAsync: createVariableOverride } = useCreateVariableOverride()
  const { mutateAsync: editVariable } = useEditVariable()

  const handleSubmit = async (data: CreateUpdateVariableModalSubmitData) => {
    setLoading(true)

    try {
      const parentId = match(data)
        .with({ scope: 'PROJECT' }, () => props.projectId)
        .with({ scope: 'ENVIRONMENT' }, () => {
          if ('environmentId' in props) {
            return props.environmentId
          }
          throw new Error('Scope mismatch')
        })
        .with(
          { scope: 'APPLICATION' },
          { scope: 'CONTAINER' },
          { scope: 'JOB' },
          { scope: 'HELM' },
          { scope: 'TERRAFORM' },
          { scope: 'AGENTIC_WORKFLOW' },
          () => {
            if ('serviceId' in props) {
              return props.serviceId
            }
            throw new Error('Scope mismatch')
          }
        )
        .with({ scope: 'BUILD' }, () => {
          throw new Error('Scope mismatch')
        })
        .with({ scope: undefined }, () => {
          throw new Error('scope undefined')
        })
        .exhaustive()

      const result = await match(props)
        .with({ mode: 'CREATE', type: 'VALUE' }, () =>
          createVariable({
            variableRequest: {
              is_secret: data.isSecret,
              key: data.key,
              value: data.value || '',
              description: data.description,
              mount_path: data.mountPath || null,
              variable_parent_id: parentId,
              variable_scope: data.scope,
              enable_interpolation_in_file: data.enable_interpolation_in_file,
            },
          })
        )
        .with({ mode: 'CREATE', type: 'ALIAS' }, () => {
          if (!variable) {
            throw new Error('No variable to be based on')
          }
          return createVariableAlias({
            variableId: variable.id,
            variableAliasRequest: {
              alias_scope: data.scope,
              alias_parent_id: parentId,
              key: data.key,
              description: data.description,
              enable_interpolation_in_file: data.enable_interpolation_in_file ?? false,
            },
          })
        })
        .with({ mode: 'CREATE', type: 'OVERRIDE' }, () => {
          if (!variable) {
            throw new Error('No variable to be based on')
          }
          return createVariableOverride({
            variableId: variable.id,
            variableOverrideRequest: {
              override_scope: data.scope,
              override_parent_id: parentId,
              value: data.value || '',
              description: data.description,
              enable_interpolation_in_file: data.enable_interpolation_in_file ?? false,
            },
          })
        })
        .with(
          { mode: 'CREATE', type: 'FILE' },
          { mode: 'CREATE', type: 'BUILT_IN' },
          { mode: 'CREATE', type: 'EXTERNAL_SECRET' },
          { mode: 'CREATE', type: 'FILE_EXTERNAL_SECRET' },
          () => {
            return Promise.resolve()
          }
        )
        .with({ mode: 'UPDATE' }, () => {
          if (!variable) {
            throw new Error('No variable to be based on')
          }

          // Allowing a null value for the variable when updating permits retaining the current value.
          // For newly created variables, a value is required and an empty string will be set if not provided.
          return editVariable({
            variableId: variable.id,
            variableEditRequest: {
              key: data.key,
              ...(isExternalSecretVariable(variable)
                ? {
                    secret_manager_access_id: variable.secret_manager_access_id,
                    json_target_key: variable.json_target_key ?? null,
                  }
                : {}),
              value: variable.aliased_variable?.key || data.value,
              description: data.description,
              enable_interpolation_in_file: data.enable_interpolation_in_file ?? false,
            },
          })
        })
        .exhaustive()

      onSubmit?.(result)
    } finally {
      setLoading(false)
    }
  }

  return <VariableFormModal {...props} loading={loading} onSubmit={handleSubmit} />
}

export default CreateUpdateVariableModal
