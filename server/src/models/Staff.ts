import { Schema, model, type InferSchemaType, type Types } from 'mongoose'

/** A staff member / service provider working for the organization. */
const staffSchema = new Schema(
  {
    org: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true, default: '' },
    address: { type: String, trim: true, default: '' },
    profession: {
      type: String,
      enum: [
        'manager',
        'caretaker',
        'plumber',
        'electrician',
        'cleaner',
        'security',
        'gardener',
        'accountant',
        'other',
      ],
      default: 'other',
    },
    /** Weekdays the staff is available, e.g. ['Mon','Tue','Wed']. */
    availabilityDays: { type: [String], default: [] },
    /** Daily availability window, 24h "HH:MM" strings. */
    availableFrom: { type: String, default: '' },
    availableTo: { type: String, default: '' },
    notes: { type: String, trim: true, default: '' },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  },
  { timestamps: true }
)

export type StaffDoc = InferSchemaType<typeof staffSchema> & { _id: Types.ObjectId }

export const Staff = model('Staff', staffSchema)
