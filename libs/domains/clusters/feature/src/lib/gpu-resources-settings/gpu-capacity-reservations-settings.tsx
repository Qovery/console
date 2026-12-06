import { useState } from 'react'
import { useController, useFormContext } from 'react-hook-form'
import { type ClusterResourcesData } from '@qovery/shared/interfaces'
import { InputTextArea, Tooltip } from '@qovery/shared/ui'
import {
  parseCapacityReservationIds,
  toCapacityReservationIdsValue,
  validateCapacityReservationIds,
} from '../utils/capacity-reservation-ids'

const SPOT_ENABLED_REASON = 'Capacity reservations are on-demand capacity: disable GPU spot instances to set them.'

export function GpuCapacityReservationsSettings() {
  const { control, watch } = useFormContext<ClusterResourcesData>()
  const isGpuSpotEnabled = watch('karpenter.qovery_node_pools.gpu_override.spot_enabled') === true
  const {
    field,
    fieldState: { error },
  } = useController({
    name: 'karpenter.qovery_node_pools.gpu_override.capacity_reservation_ids',
    control,
    rules: {
      validate: (value) => validateCapacityReservationIds(Array.from(value ?? [])),
    },
  })
  const ids = Array.from(field.value ?? [])
  const [text, setText] = useState(() => ids.join('\n'))
  const isTextInSync = parseCapacityReservationIds(text).join('\n') === ids.join('\n')

  return (
    <Tooltip content={SPOT_ENABLED_REASON} disabled={!isGpuSpotEnabled}>
      <div>
        <InputTextArea
          label="Capacity reservations (optional)"
          name={field.name}
          value={isTextInSync ? text : ids.join('\n')}
          onChange={(event) => {
            const nextText = event.currentTarget.value
            setText(nextText)
            field.onChange(toCapacityReservationIdsValue(parseCapacityReservationIds(nextText)))
          }}
          disabled={isGpuSpotEnabled}
          error={error?.message}
          hint={
            isGpuSpotEnabled ? (
              SPOT_ENABLED_REASON
            ) : (
              <>
                EC2 On-Demand Capacity Reservation ids (cr-…), separated by commas or new lines. AWS only. Adding ids
                moves no running node: GPU nodes launched afterwards go into the reservation. Removing or changing ids
                replaces the GPU nodes running in the old reservation, each new node starting first. A reservation that
                matches nothing (other zone, other instance type, expired) is skipped and nodes fall back to on-demand.
              </>
            )
          }
        />
      </div>
    </Tooltip>
  )
}

export default GpuCapacityReservationsSettings
