import { z } from 'zod'

const money = z.coerce.number().min(0).max(100_000_000)

const clause = z.object({
  heading: z.string().trim().min(2, 'Every clause needs a heading').max(120),
  body: z.string().trim().min(4, 'Every clause needs some text').max(4000),
})

/** Terms shared by drafting and editing an agreement. */
const terms = {
  title: z.string().trim().max(140).default(''),
  monthlyRent: money.optional(),
  securityDeposit: money.optional(),
  startDate: z.string().trim().nullable().optional(),
  endDate: z.string().trim().nullable().optional(),
  dueDayOfMonth: z.coerce.number().int().min(1).max(28).optional(),
  noticePeriodDays: z.coerce.number().int().min(0).max(365).default(30),
  lockInMonths: z.coerce.number().int().min(0).max(60).default(0),
  escalationPercent: z.coerce.number().min(0).max(100).default(0),
  maintenanceIncluded: z.boolean().default(false),
  electricityBorneBy: z.enum(['tenant', 'owner']).default('tenant'),
  permittedUse: z.string().trim().max(80).default('Residential'),
  clauses: z.array(clause).max(40).optional(),
  notes: z.string().trim().max(2000).default(''),
}

export const agreementSchema = z.object({
  tenancyId: z.string().trim().min(1, 'Pick a tenant'),
  ...terms,
})

export const updateAgreementSchema = z
  .object({
    ...terms,
    reason: z.string().trim().max(300).optional(),
  })
  .partial()

/**
 * Signing.
 *
 * A full name, because that is what the document names as the party. Two
 * characters is not a signature and initials are not either.
 */
export const signAgreementSchema = z.object({
  signature: z
    .string()
    .trim()
    // Collapse accidental double-spaces. Capitalisation is left exactly as
    // typed — that is the signer's own hand and not ours to tidy.
    .transform((v) => v.replace(/\s+/g, ' '))
    .pipe(z.string().min(3, 'Type your full name to sign').max(80)),
})

export const declineAgreementSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(4, 'Tell the landlord what needs changing')
    .max(500),
})

export const reasonSchema = z.object({
  reason: z.string().trim().min(4, 'Give a reason — it is kept on the record').max(300),
})
