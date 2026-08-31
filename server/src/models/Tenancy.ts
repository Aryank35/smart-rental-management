import { Schema, model, type InferSchemaType, type Types } from 'mongoose'

const tenancySchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    org: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    property: { type: Schema.Types.ObjectId, ref: 'Property', index: true },
    unit: { type: Schema.Types.ObjectId, ref: 'Unit', index: true },
    /**
      * The owner's own name for this tenant — "Sharma ji", "the corner shop".
      *
      * Private to the landlord: it lives on the tenancy rather than on the User
      * so the tenant never sees whatever their landlord calls them, and every
      * tenant-facing response builds its fields explicitly rather than spreading
      * this document.
      */
     referenceName: { type: String, default: '', trim: true },

    // Denormalized for tenant-facing display (kept in sync when unit is assigned).
    propertyName: { type: String, required: true },
    roomNumber: { type: String, required: true },
    floor: { type: Number, required: true },
    occupancy: {
      type: String,
      enum: ['active', 'notice-period', 'vacated'],
      default: 'active',
    },
    movedInAt: { type: Date, required: true },
    agreementEndsAt: { type: Date, required: true },
    /** Set when the tenant is offboarded; cleared on restore. */
    offboardReason: { type: String, default: null },
    offboardedAt: { type: Date, default: null },

    // Rent configuration
    monthlyRent: { type: Number, required: true },
    securityDeposit: { type: Number, required: true },
    dueDayOfMonth: { type: Number, default: 5 },
    penaltyPerDay: { type: Number, default: 100 },
    graceDays: { type: Number, default: 3 },

    // Denormalized unit facilities (copied at assignment, for tenant display).
    furnished: { type: String, default: 'unfurnished' },
    amenities: { type: [String], default: [] },

    // Security-deposit settlement (set at offboard, cleared on restore).
    depositSettled: { type: Boolean, default: false },
    depositDeducted: { type: Number, default: 0 },
    depositDeductionNote: { type: String, default: '' },
    /** Amount returned to the tenant after deductions; null until settled. */
    depositRefunded: { type: Number, default: null },
  },
  { timestamps: true }
)

export type TenancyDoc = InferSchemaType<typeof tenancySchema> & { _id: Types.ObjectId }

export const Tenancy = model('Tenancy', tenancySchema)
