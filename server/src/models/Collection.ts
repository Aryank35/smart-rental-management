import { Schema, model, type InferSchemaType, type Types } from 'mongoose'

/** A single contributor's entry within a collection. */
const contributionEntrySchema = new Schema(
  {
    /** The contributing member; null for a manually-added guest. */
    user: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    /** Denormalized display name (member name or guest name). */
    name: { type: String, required: true, trim: true },
    role: { type: String, enum: ['owner', 'tenant', 'guest'], default: 'tenant' },
    /** Amount the participant is asked to contribute; 0 = "any amount". */
    expectedAmount: { type: Number, default: 0, min: 0 },
    /** Amount actually collected so far. */
    paidAmount: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ['pending', 'paid'], default: 'pending' },
    method: {
      type: String,
      enum: ['UPI', 'Card', 'Net Banking', 'Cash', null],
      default: null,
    },
    paidOn: { type: Date, default: null },
    note: { type: String, trim: true, default: '' },
  },
  { _id: true, timestamps: false }
)

/**
 * A community collection / fund — money pooled by tenants and the owner for a
 * shared event (puja, festival, party), a common purchase, welfare, etc.
 */
const collectionSchema = new Schema(
  {
    org: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    title: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['festival', 'puja', 'party', 'purchase', 'maintenance', 'welfare', 'other'],
      default: 'festival',
    },
    description: { type: String, trim: true, default: '' },
    /** Optional deadline to collect by. */
    dueDate: { type: Date, default: null },
    status: { type: String, enum: ['open', 'closed', 'cancelled'], default: 'open' },
    /** How much of the contributor list tenants may see: own+totals vs everyone. */
    visibility: { type: String, enum: ['summary', 'full'], default: 'summary' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    entries: { type: [contributionEntrySchema], default: [] },
  },
  { timestamps: true }
)

export type ContributionEntryDoc = InferSchemaType<typeof contributionEntrySchema> & {
  _id: Types.ObjectId
}
export type CollectionDoc = InferSchemaType<typeof collectionSchema> & { _id: Types.ObjectId }

export const Collection = model('Collection', collectionSchema)
