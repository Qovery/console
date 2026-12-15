import { type ServiceStorageStorageInner, StorageTypeEnum } from 'qovery-typescript-axios'
import { useEffect } from 'react'
import { Controller, FormProvider, useForm, useWatch } from 'react-hook-form'
import { match } from 'ts-pattern'
import { type Application, type Container } from '@qovery/domains/services/data-access'
import { useEditService } from '@qovery/domains/services/feature'
import { Callout, Icon, InputSelect, InputText, ModalCrud, useModal } from '@qovery/shared/ui'
import { buildEditServicePayload } from '@qovery/shared/util-services'

export interface ApplicationContainerStorageModalProps {
  organizationId: string
  projectId: string
  service: Application | Container
  onClose: () => void
  storage?: ServiceStorageStorageInner
  isServiceDeployed?: boolean
}

const MIN_STORAGE_SIZE = 4
const MAX_STORAGE_SIZE = 512

interface StorageFormData {
  size: number
  type: StorageTypeEnum
  mount_point: string
}

export function ApplicationContainerStorageModal({
  organizationId,
  projectId,
  service,
  onClose,
  storage,
  isServiceDeployed = false,
}: ApplicationContainerStorageModalProps) {
  const { enableAlertClickOutside } = useModal()
  const { mutateAsync: editService, isLoading } = useEditService({
    organizationId,
    projectId,
    environmentId: service.environment.id,
  })

  const methods = useForm<StorageFormData>({
    defaultValues: {
      size: storage?.size ?? MIN_STORAGE_SIZE,
      type: storage?.type ?? StorageTypeEnum.FAST_SSD,
      mount_point: storage?.mount_point ?? '',
    },
    mode: 'onChange',
  })
  const enteredSize = useWatch({ control: methods.control, name: 'size' })

  const deployedSize = isServiceDeployed ? storage?.size : undefined
  const minSize = deployedSize ?? MIN_STORAGE_SIZE
  const maxSize = Math.max(MAX_STORAGE_SIZE, minSize)
  const maxSizeMessage = `${maxSize} GiB is the maximum size.`
  const rangeError = minSize === maxSize ? maxSizeMessage : `The size must be between ${minSize} and ${maxSize} GiB.`
  const sizeHint = match(deployedSize)
    .with(undefined, () => undefined)
    .when(
      (size) => size >= MAX_STORAGE_SIZE,
      () => maxSizeMessage
    )
    .otherwise((size) => `Minimum ${size} GiB, the current size. A new size is used from the next deployment.`)
  const newSize = Number(enteredSize)
  const isIncreasingDeployedSize = deployedSize !== undefined && newSize > deployedSize && newSize <= maxSize

  useEffect(() => {
    enableAlertClickOutside(methods.formState.isDirty)
  }, [enableAlertClickOutside, methods.formState.isDirty])

  const onSubmit = methods.handleSubmit(async (formData) => {
    const data = { ...formData, size: Number(formData.size) }
    const request = storage?.id
      ? {
          storage: service.storage?.map((serviceStorage) =>
            serviceStorage.id === storage.id ? { ...serviceStorage, ...data } : serviceStorage
          ),
        }
      : {
          storage: [...(service.storage ?? []), data],
        }

    const payload = match(service)
      .with({ serviceType: 'APPLICATION' }, (application) => buildEditServicePayload({ service: application, request }))
      .with({ serviceType: 'CONTAINER' }, (container) => buildEditServicePayload({ service: container, request }))
      .exhaustive()

    try {
      await editService({
        serviceId: service.id,
        payload,
      })
      onClose()
    } catch (error) {
      console.error(error)
    }
  })

  return (
    <FormProvider {...methods}>
      <ModalCrud
        title={storage ? 'Edit storage' : 'Create storage'}
        isEdit={Boolean(storage)}
        loading={isLoading}
        onSubmit={onSubmit}
        onClose={onClose}
      >
        <Controller
          name="size"
          control={methods.control}
          rules={{
            required: 'Please enter a value.',
            max: {
              value: maxSize,
              message: rangeError,
            },
            min: {
              value: minSize,
              message:
                deployedSize === undefined
                  ? rangeError
                  : `Storage can't be reduced on a deployed service. Enter ${deployedSize} GiB or more.`,
            },
          }}
          render={({ field, fieldState: { error } }) => (
            <InputText
              className="mb-3"
              name={field.name}
              onChange={field.onChange}
              value={field.value}
              error={error?.message}
              hint={sizeHint}
              label="Size in GiB"
              type="number"
              autoFocus
            />
          )}
        />

        <Controller
          name="mount_point"
          control={methods.control}
          rules={{
            required: 'Please enter a value.',
            pattern: {
              message: 'Use a path like /data; / alone is not allowed',
              value: /^\/.?\w+.*/,
            },
          }}
          render={({ field, fieldState: { error } }) => (
            <InputText
              className="mb-3"
              name={field.name}
              onChange={field.onChange}
              value={field.value}
              error={error?.message}
              label="Mounting Path"
            />
          )}
        />

        <Controller
          name="type"
          control={methods.control}
          rules={{
            required: 'Please enter a value.',
          }}
          render={({ field, fieldState: { error } }) => (
            <InputSelect
              className="mb-6"
              onChange={(value) => field.onChange(value)}
              value={field.value}
              error={error?.message}
              options={Object.values(StorageTypeEnum).map((type) => ({ value: type, label: type }))}
              label="Type"
              disabled
            />
          )}
        />

        {isIncreasingDeployedSize && (
          <Callout.Root color="yellow">
            <Callout.Icon>
              <Icon iconName="circle-info" iconStyle="regular" />
            </Callout.Icon>
            <Callout.Text>
              Increasing the size can't be undone, even before you redeploy: the disk can't be reduced afterwards. The
              new size applies when you redeploy the service. AWS allows one resize per disk every 6 hours.
            </Callout.Text>
          </Callout.Root>
        )}
      </ModalCrud>
    </FormProvider>
  )
}

export default ApplicationContainerStorageModal
