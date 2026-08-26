import { z } from 'zod'

const componentMode = z.enum(['fixed', 'metered', 'none'])
const amount = z.coerce.number().min(0).max(10000000)
const reading = z.coerce.number().min(0).max(100000000)

export const utilityConfigSchema = z.object({
  method: z.enum([
    'fixed',
    'submeter',
    'submeter-water-common',
    'submeter-fixed-water-common',
    'custom',
  ]),
  electricity: z.object({
    mode: componentMode,
    fixedAmount: amount.default(0),
    rateSource: z.enum(['derived', 'manual']).default('derived'),
    manualRate: z.coerce.number().min(0).max(10000).default(0),
  }),
  water: z.object({
    mode: componentMode,
    fixedAmount: amount.default(0),
    allocation: z.enum(['equal', 'submeter']).default('equal'),
  }),
  common: z.object({
    mode: componentMode,
    fixedAmount: amount.default(0),
  }),
  dueDayOfMonth: z.coerce.number().int().min(1).max(28).default(10),
})
export type UtilityConfigInput = z.infer<typeof utilityConfigSchema>

export const createMeterSchema = z.object({
  propertyId: z.string().min(1),
  kind: z.enum(['electricity', 'water', 'common']),
  scope: z.enum(['main', 'sub']),
  label: z.string().trim().min(1).max(40),
  /** Required for sub-meters — the unit the meter serves. */
  unitId: z.string().min(1).nullable().optional(),
  /** Optional for sub-meters — which main connection feeds this meter. */
  parentMeterId: z.string().min(1).nullable().optional(),
  initialReading: reading.default(0),
  initialReadingDate: z.coerce.date().optional(),
  notes: z.string().trim().max(300).optional().default(''),
})

export const updateMeterSchema = z.object({
  label: z.string().trim().min(1).max(40).optional(),
  unitId: z.string().min(1).nullable().optional(),
  parentMeterId: z.string().min(1).nullable().optional(),
  initialReading: reading.optional(),
  initialReadingDate: z.coerce.date().optional(),
  status: z.enum(['active', 'inactive']).optional(),
  notes: z.string().trim().max(300).optional(),
})

export const openRunSchema = z.object({
  propertyId: z.string().min(1),
  /** Canonical period key, e.g. "2026-08". */
  period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use a YYYY-MM period'),
  dueDate: z.coerce.date().optional(),
})

/** One of the tenant's sub-meters — they may be responsible for several. */
const tenantMeterReadingSchema = z.object({
  meterId: z.string().min(1),
  currentReading: reading.nullable().optional(),
  overrideReason: z.string().trim().max(200).optional(),
})

const tenantReadingSchema = z.object({
  tenancyId: z.string().min(1),
  /** Every meter assigned to this tenant, electricity and water alike. */
  meters: z.array(tenantMeterReadingSchema).max(20).optional(),
})

/** One main meter's figures for the period. */
const mainReadingSchema = z.object({
  meterId: z.string().min(1),
  currentReading: reading.nullable().optional(),
  units: z.coerce.number().min(0).max(100000000).nullable().optional(),
  amount: amount.nullable().optional(),
})

export const saveRunSchema = z.object({
  dueDate: z.coerce.date().optional(),
  electricity: z
    .object({
      /** Per-connection figures when the property has main meters. */
      mains: z.array(mainReadingSchema).max(50).optional(),
      /** Used only when no main meter is recorded for the property. */
      mainCurrentReading: reading.nullable().optional(),
      mainUnits: z.coerce.number().min(0).max(100000000).nullable().optional(),
      mainAmount: amount.nullable().optional(),
    })
    .optional(),
  water: z
    .object({
      mains: z.array(mainReadingSchema).max(50).optional(),
      currentReading: reading.nullable().optional(),
      totalAmount: amount.nullable().optional(),
    })
    .optional(),
  common: z
    .object({
      mains: z.array(mainReadingSchema).max(50).optional(),
      currentReading: reading.nullable().optional(),
      totalAmount: amount.nullable().optional(),
    })
    .optional(),
  tenants: z.array(tenantReadingSchema).max(500).optional(),
})
export type SaveRunInput = z.infer<typeof saveRunSchema>

export const reopenRunSchema = z.object({
  reason: z.string().trim().min(4, 'Give a reason for reopening this bill').max(300),
})

export const tenantDocumentSchema = z.object({
  title: z.string().trim().min(2).max(120),
  category: z.enum(['agreement', 'receipt', 'id-proof', 'notice', 'other']).default('id-proof'),
  fileName: z.string().trim().min(1).max(200),
  mimeType: z.string().trim().min(1).max(120),
  dataUrl: z.string().min(1),
  sizeBytes: z.coerce.number().min(0).default(0),
})
