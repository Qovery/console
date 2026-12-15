import { Controller, useFormContext } from 'react-hook-form'
import { IconEnum, ServiceTypeEnum } from '@qovery/shared/enums'
import { Icon, InputSelect } from '@qovery/shared/ui'

export interface ServiceSourceSettingProps {
  disabled?: boolean
  onChange?: () => void
}

export function ServiceSourceSetting({ disabled, onChange }: ServiceSourceSettingProps) {
  const { control } = useFormContext<{ serviceType: keyof typeof ServiceTypeEnum }>()

  return (
    <Controller
      name="serviceType"
      control={control}
      rules={{
        required: 'Please select a source.',
      }}
      render={({ field, fieldState: { error } }) => (
        <InputSelect
          dataTestId="input-select-source"
          onChange={(value) => {
            // The select also fires when the selected source is picked again
            if (value !== field.value) onChange?.()
            field.onChange(value)
          }}
          value={field.value}
          options={[
            {
              value: ServiceTypeEnum.APPLICATION,
              label: 'Git provider',
              icon: <Icon name={IconEnum.GIT} className="w-4" />,
            },
            {
              value: ServiceTypeEnum.CONTAINER,
              label: 'Container Registry',
              icon: <Icon name={IconEnum.CONTAINER} className="w-4" />,
            },
          ]}
          label="Application source"
          error={error?.message}
          disabled={disabled}
        />
      )}
    />
  )
}
