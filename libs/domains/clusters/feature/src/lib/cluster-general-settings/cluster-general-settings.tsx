import { Controller, useFormContext } from 'react-hook-form'
import { useUserRole } from '@qovery/shared/iam/feature'
import { type ClusterGeneralData } from '@qovery/shared/interfaces'
import { InputText, InputTextArea, InputToggle } from '@qovery/shared/ui'
import { isZonesCountProvider } from '../cluster-zones-count-setting/cluster-zones-count-setting'
import { GkeKmsKey } from '../gcp-kms-key/gke-kms-key'

export interface ClusterGeneralSettingsProps {
  fromDetail?: boolean
}

export function ClusterGeneralSettings(props: ClusterGeneralSettingsProps) {
  const { fromDetail } = props
  const { control, setValue, watch } = useFormContext<ClusterGeneralData>()
  const { isQoveryAdminUser } = useUserRole()

  const metricsEnabled = watch('metrics_parameters.enabled')
  const cloudProvider = watch('cloud_provider')
  const installationType = watch('installation_type')
  // Only managed clusters get the zones count setting (EKS Anywhere and self-managed never ask for it)
  const showZonesCountHint = !fromDetail && installationType === 'MANAGED' && isZonesCountProvider(cloudProvider)

  return (
    <div>
      <Controller
        name="name"
        control={control}
        rules={{
          required: 'Please enter a name.',
        }}
        render={({ field, fieldState: { error } }) => (
          <InputText
            className="mb-3"
            dataTestId="input-name"
            name={field.name}
            onChange={(e) => {
              if (!fromDetail && e.target.value.toLowerCase().includes('prod')) {
                setValue('production', true)
              }
              field.onChange(e)
            }}
            value={field.value}
            label="Cluster name"
            error={error?.message}
          />
        )}
      />
      <Controller
        name="description"
        control={control}
        render={({ field }) => (
          <InputTextArea
            className={`${!fromDetail ? 'mb-3' : 'mb-5'}`}
            dataTestId="input-description"
            name={field.name}
            onChange={field.onChange}
            value={field.value}
            label="Description"
          />
        )}
      />
      <Controller
        name="production"
        control={control}
        render={({ field }) => (
          <div
            className={`${
              !fromDetail
                ? 'mb-3 rounded border border-neutral bg-surface-neutral-subtle p-4'
                : 'relative pt-5 before:absolute before:-left-5 before:top-0 before:block before:h-[1px] before:w-[calc(100%+40px)] before:bg-surface-neutral-component before:content-[""]'
            }`}
          >
            <InputToggle
              dataTestId="input-production-toggle"
              value={field.value}
              onChange={field.onChange}
              title="Production cluster"
              description={
                showZonesCountHint
                  ? "Actions on productions clusters will be more restricted. Production clusters run in at least 2 availability zones: a cluster created with a single zone can't be switched to production later."
                  : 'Actions on productions clusters will be more restricted'
              }
              align="top"
              small
            />
          </div>
        )}
      />
      {cloudProvider === 'GCP' && <GkeKmsKey fromDetail={fromDetail} />}
      {fromDetail && isQoveryAdminUser && (
        <>
          <Controller
            name="metrics_parameters.enabled"
            control={control}
            render={({ field }) => (
              <div className="mt-5">
                <InputToggle
                  value={field.value}
                  onChange={field.onChange}
                  title="Metrics enabled"
                  description="Enable metrics for the cluster (Qovery admin only)"
                  align="top"
                  small
                />
              </div>
            )}
          />
          <Controller
            name="metrics_parameters.configuration.alerting.enabled"
            control={control}
            render={({ field }) => (
              <div className="mt-5">
                <InputToggle
                  value={field.value}
                  onChange={field.onChange}
                  title="Alert enabled"
                  description="Enable alerts for the cluster (requires metrics to be enabled)"
                  align="top"
                  small
                  disabled={!metricsEnabled}
                />
              </div>
            )}
          />
          {cloudProvider === 'AWS' && (
            <Controller
              name="metrics_parameters.configuration.cloud_watch_export_config.enabled"
              control={control}
              render={({ field }) => (
                <div className="mt-5">
                  <InputToggle
                    value={field.value}
                    onChange={field.onChange}
                    title="CloudWatch exporter enabled"
                    description="Monitor AWS managed database (RDS)"
                    align="top"
                    small
                    disabled={!metricsEnabled}
                  />
                </div>
              )}
            />
          )}
        </>
      )}
    </div>
  )
}

export default ClusterGeneralSettings
