import { Schema, model, type InferSchemaType, type Types } from 'mongoose'

/**
 * A record of everything the super admin does to a customer's account.
 *
 * Suspending a workspace, rewriting a price or handing out a feature are all
 * actions someone will eventually ask about. Writing them down at the moment
 * they happen is far cheaper than reconstructing them later.
 */
const auditLogSchema = new Schema(
  {
    actor: { type: Schema.Types.ObjectId, ref: 'User' },
    actorName: { type: String, default: '' },
    /** Dotted verb, e.g. "org.suspend", "plan.update", "deal.accept". */
    action: { type: String, required: true, index: true },
    /** What the action was performed on. */
    targetType: { type: String, default: '' },
    targetId: { type: String, default: '' },
    targetLabel: { type: String, default: '' },
    /** Human sentence — the line the console actually renders. */
    summary: { type: String, default: '' },
    meta: { type: Schema.Types.Mixed, default: {} },
    at: { type: Date, default: () => new Date(), index: true },
  },
  { timestamps: false }
)

export type AuditLogDoc = InferSchemaType<typeof auditLogSchema> & { _id: Types.ObjectId }

export const AuditLog = model('AuditLog', auditLogSchema)

/** Fire-and-forget: an audit write must never fail the action it describes. */
export function recordAudit(entry: {
  actor?: Types.ObjectId | string
  actorName?: string
  action: string
  targetType?: string
  targetId?: string
  targetLabel?: string
  summary?: string
  meta?: Record<string, unknown>
}) {
  return AuditLog.create({ ...entry, at: new Date() }).catch(() => null)
}

export function toPublicAudit(log: AuditLogDoc) {
  return {
    id: log._id.toString(),
    actorName: log.actorName ?? '',
    action: log.action,
    targetType: log.targetType ?? '',
    targetId: log.targetId ?? '',
    targetLabel: log.targetLabel ?? '',
    summary: log.summary ?? '',
    meta: (log.meta ?? {}) as Record<string, unknown>,
    at: new Date(log.at).toISOString(),
  }
}
