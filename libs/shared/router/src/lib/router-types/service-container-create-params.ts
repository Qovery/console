import { z } from 'zod'

const serviceCreateSourceEnum = z.enum(['application', 'container'])

export const serviceCreateParamsSchema = z.object({
  source: serviceCreateSourceEnum.optional(),
  template: z.string().optional(),
  option: z.string().optional(),
})

export type ServiceCreateParams = z.infer<typeof serviceCreateParamsSchema>

export const applicationContainerCreateParamsSchema = serviceCreateParamsSchema
export type ApplicationContainerCreateParams = ServiceCreateParams

// The Job card: the job type is chosen on the general step, and links to the former cron and lifecycle job flows
// open it with their type selected
export const jobCreateParamsSchema = serviceCreateParamsSchema.extend({
  jobType: z.enum(['CRON', 'LIFECYCLE', 'KEDA']).optional(),
})

export type JobCreateParams = z.infer<typeof jobCreateParamsSchema>
