import { z } from 'zod'

/** The `q` search param: the router parses `?q=504` as a number and `?q=true` as a boolean, both read back as text. */
export const settingsSearchParam = z
  .union([z.string(), z.number(), z.boolean()])
  .transform(String)
  .optional()
  .catch(undefined)
