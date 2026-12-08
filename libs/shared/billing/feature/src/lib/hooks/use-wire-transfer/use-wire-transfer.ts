/*
 * The organization's bank transfer status (pricing-api), shared by the billing pages, the alerts and the plan
 * change: one query key, so a page reads it once. With the derived values the pages need (wirePayment).
 *
 *   const wire = useWireTransfer({ organizationId, client })
 *   wire.paysByWire // undefined while not known
 */
import { useQuery } from '@tanstack/react-query'
import { type PricingClient, billing } from '@qovery/shared/billing/data-access'
import { type WireStatus, wirePayment } from '../../utils/wire-transfer-rules'

export function useWireTransfer({
  organizationId,
  client,
  enabled = true,
}: {
  organizationId: string
  client: PricingClient
  enabled?: boolean
}) {
  const query = useQuery({
    ...billing.wireTransfer({ client, organizationId }),
    enabled: enabled && Boolean(client.wireTransfer),
    retry: false,
    refetchOnWindowFocus: false,
  })
  const status: WireStatus = {
    readable: Boolean(client.wireTransfer),
    isSuccess: query.isSuccess,
    isError: query.isError,
    data: query.data,
  }
  return { query, status, ...wirePayment(status) }
}
