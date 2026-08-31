import { z } from 'zod'

/** Naming a key is mandatory — an unlabelled key is one nobody dares revoke. */
export const apiKeySchema = z.object({
  name: z.string().trim().min(2, 'Name the key so you know what it is for').max(60),
})

export const reasonSchema = z.object({
  reason: z.string().trim().min(4, 'Give a reason — it is kept on the record').max(300),
})
