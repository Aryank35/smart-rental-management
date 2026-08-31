import { createHash, randomBytes } from 'node:crypto'
import { Schema, model, type InferSchemaType, type Types } from 'mongoose'

/**
 * A key that lets a customer's own systems read their workspace.
 *
 * The secret is never stored. What is kept is a SHA-256 of it plus a short
 * visible prefix, so a key can be recognised in a list and revoked, but a
 * database dump does not hand anyone working credentials. The full key is
 * shown exactly once, at creation, and cannot be recovered afterwards.
 */
const apiKeySchema = new Schema(
  {
    org: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    /** What it is for, in the owner's words — "Tally sync", "our website". */
    name: { type: String, required: true, trim: true },
    /** The first characters, shown so a key is identifiable in a list. */
    prefix: { type: String, required: true, index: true },
    /** SHA-256 of the full key. Never the key itself. */
    hash: { type: String, required: true, select: false },

    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    lastUsedAt: { type: Date, default: null },
    /** Set when revoked; the row is kept so the audit trail stays intact. */
    revokedAt: { type: Date, default: null },
    revokeReason: { type: String, default: '' },
  },
  { timestamps: true }
)

export type ApiKeyDoc = InferSchemaType<typeof apiKeySchema> & { _id: Types.ObjectId }

export const ApiKey = model('ApiKey', apiKeySchema)

/** `tf_live_` plus 32 hex characters — recognisable, and long enough. */
export function generateApiKey() {
  const secret = randomBytes(16).toString('hex')
  const key = `tf_live_${secret}`
  return { key, prefix: key.slice(0, 16), hash: hashApiKey(key) }
}

export function hashApiKey(key: string) {
  return createHash('sha256').update(key).digest('hex')
}

export function toPublicApiKey(k: ApiKeyDoc) {
  return {
    id: k._id.toString(),
    name: k.name,
    /** Enough to recognise, never enough to use. */
    prefix: `${k.prefix}…`,
    createdAt: new Date((k as { createdAt?: Date }).createdAt ?? Date.now()).toISOString(),
    lastUsedAt: k.lastUsedAt ? new Date(k.lastUsedAt).toISOString() : null,
    revokedAt: k.revokedAt ? new Date(k.revokedAt).toISOString() : null,
    revokeReason: k.revokeReason ?? '',
    active: !k.revokedAt,
  }
}
