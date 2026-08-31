import type { Request, Response } from 'express'
import { FEATURES, FEATURE_GROUPS, LIMITS } from '../config/catalog.js'
import { Plan, toPublicPlan } from '../models/Plan.js'
import { getPlatformSettings, toPublicSettings } from '../models/PlatformSettings.js'
import { Deal } from '../models/Deal.js'
import { Organization } from '../models/Organization.js'
import { Unit } from '../models/Unit.js'
import { Tenancy } from '../models/Tenancy.js'
import { Bill } from '../models/Bill.js'
import { recordAudit } from '../models/AuditLog.js'
import { leadSchema } from '../validation/platform.js'
import { HttpError } from '../utils/http.js'

/**
 * What the marketing site needs, in one request: the copy, the plans on sale,
 * the capability catalog the comparison table is built from, and live numbers
 * that make the case better than any claim could.
 */
export async function getLanding(_req: Request, res: Response) {
  const [settings, plans, owners, units, tenants, rent] = await Promise.all([
    getPlatformSettings(),
    Plan.find({ isPublic: true, status: 'active' }).sort({ sortOrder: 1, monthlyPrice: 1 }),
    Organization.countDocuments({ status: 'active' }),
    Unit.countDocuments(),
    Tenancy.countDocuments({ occupancy: { $ne: 'vacated' } }),
    Bill.aggregate<{ _id: null; total: number }>([
      { $match: { status: 'paid' } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]),
  ])

  res.json({
    settings: toPublicSettings(settings),
    plans: plans.map(toPublicPlan),
    catalog: { groups: FEATURE_GROUPS, features: FEATURES, limits: LIMITS },
    liveStats: {
      owners,
      units,
      tenants,
      rentProcessed: rent[0]?.total ?? 0,
    },
  })
}

/**
 * A prospect asking to be contacted. Landing straight in the deals pipeline as
 * a draft means an enquiry is never a note in an inbox — it is already the
 * beginning of a quote.
 */
export async function createLead(req: Request, res: Response) {
  const input = leadSchema.parse(req.body)

  const plan = input.planSlug
    ? await Plan.findOne({ slug: input.planSlug })
    : await Plan.findOne({ isDefault: true }).sort({ sortOrder: 1 })
  const fallback = plan ?? (await Plan.findOne({ status: 'active' }).sort({ sortOrder: 1 }))
  if (!fallback) throw new HttpError(503, 'Sales enquiries are not available right now.')

  const year = new Date().getFullYear()
  const count = await Deal.countDocuments()

  const deal = await Deal.create({
    code: `TF-${year}-${String(count + 1).padStart(4, '0')}`,
    title: `Inbound — ${input.business || input.name}`,
    prospect: {
      name: input.name,
      business: input.business,
      email: input.email,
      phone: input.phone,
      unitCount: input.unitCount,
    },
    plan: fallback._id,
    billingCycle: 'monthly',
    status: 'draft',
    notes: input.message,
  })

  await recordAudit({
    actorName: 'Website',
    action: 'deal.lead',
    targetType: 'deal',
    targetId: deal._id.toString(),
    targetLabel: deal.code,
    summary: `New enquiry from ${input.name}${input.business ? ` (${input.business})` : ''}`,
  })

  res.status(201).json({ ok: true, reference: deal.code })
}
