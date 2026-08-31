import { Schema, model, type InferSchemaType, type Types } from 'mongoose'

const emergencyContactSchema = new Schema(
  {
    name: { type: String, required: true },
    phone: { type: String, required: true },
    relation: { type: String },
  },
  { _id: false }
)

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    /** Optional — tenants may be onboarded without one and add it later. */
    email: { type: String, lowercase: true, trim: true },
    phone: { type: String, required: true, unique: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    /**
     * tenant     — renter, sees their own portal
     * admin      — landlord / owner of one organization
     * superadmin — runs the platform itself; belongs to no organization
     */
    role: { type: String, enum: ['tenant', 'admin', 'superadmin'], default: 'tenant' },
    /** The organization this user belongs to (admin owns it; tenant is a member). */
    org: { type: Schema.Types.ObjectId, ref: 'Organization', index: true },
    /** Tenant lifecycle — set to 'inactive' when offboarded. */
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
    avatarUrl: { type: String },
    occupation: { type: String },
    emergencyContact: { type: emergencyContactSchema },
    profileComplete: { type: Boolean, default: false },
    /**
     * Notification read state. The feed itself is derived from real records, so
     * only what the user has already seen needs storing: everything up to
     * `readAt`, plus individually opened items.
     */
    notifications: {
      readAt: { type: Date, default: null },
      readIds: { type: [String], default: [] },
    },
  },
  { timestamps: true }
)

/**
 * Unique only among users that actually have an email — a partial index lets
 * any number of users leave it unset.
 */
userSchema.index(
  { email: 1 },
  { unique: true, partialFilterExpression: { email: { $type: 'string' } } }
)

export type UserDoc = InferSchemaType<typeof userSchema> & { _id: Types.ObjectId }

export const User = model('User', userSchema)

/** Shape returned to clients — never includes the password hash. */
export function toPublicUser(user: UserDoc) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email ?? '',
    phone: user.phone,
    role: user.role,
    orgId: user.org ? user.org.toString() : undefined,
    status: user.status,
    avatarUrl: user.avatarUrl ?? undefined,
    occupation: user.occupation ?? undefined,
    emergencyContact: user.emergencyContact ?? undefined,
    profileComplete: user.profileComplete,
  }
}
