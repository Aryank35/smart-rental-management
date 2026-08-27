import { Schema, model, type InferSchemaType, type Types } from 'mongoose'

/**
 * Something the owner has to do, or wants to remember.
 *
 * Two kinds live here and they behave differently:
 *
 *   manual     — typed by the owner. Theirs to edit and delete.
 *   complaint  — raised automatically when a tenant reports a problem, and kept
 *                in step with that complaint in both directions.
 *
 * A complaint-sourced task is never hard-deleted: the complaint it came from
 * still exists, so deleting the task would only make it reappear on the next
 * sync. It is cancelled instead, which the sync respects.
 */

/** One step of a bigger job — "buy the washer", "call the plumber". */
const checklistItemSchema = new Schema(
  {
    text: { type: String, required: true, trim: true, maxlength: 200 },
    done: { type: Boolean, default: false },
    doneAt: { type: Date, default: null },
  },
  { _id: true, timestamps: false }
)

const taskSchema = new Schema(
  {
    org: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },

    title: { type: String, required: true, trim: true, maxlength: 160 },
    /** The "note it down for later" half of the feature. Free text. */
    notes: { type: String, trim: true, default: '', maxlength: 4000 },

    status: {
      type: String,
      enum: ['todo', 'in-progress', 'done', 'cancelled'],
      default: 'todo',
      index: true,
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'urgent'],
      default: 'medium',
      index: true,
    },

    /** When it needs doing. Null = no deadline, it just sits on the list. */
    dueDate: { type: Date, default: null, index: true },
    /**
     * When to start nagging. Independent of `dueDate` so the owner can be
     * reminded a week before a deadline, or reminded about something that has
     * no deadline at all.
     */
    remindAt: { type: Date, default: null, index: true },
    completedAt: { type: Date, default: null },

    recurrence: {
      type: String,
      enum: ['none', 'daily', 'weekly', 'fortnightly', 'monthly', 'quarterly', 'yearly'],
      default: 'none',
    },

    checklist: { type: [checklistItemSchema], default: [] },
    /** Free-form tags the owner invents — "garden", "before monsoon". */
    labels: { type: [String], default: [] },

    /** What put this task on the list. */
    source: { type: String, enum: ['manual', 'complaint'], default: 'manual', index: true },
    /** The complaint this task tracks, when it came from one. */
    complaint: { type: Schema.Types.ObjectId, ref: 'Complaint', default: null, index: true },

    /** Who it concerns — all optional, all just context on the card. */
    property: { type: Schema.Types.ObjectId, ref: 'Property', default: null, index: true },
    tenant: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    /** Who is doing it. A staff member, or nobody. */
    staff: { type: Schema.Types.ObjectId, ref: 'Staff', default: null },

    /** Manual ordering within the list; lower floats to the top. */
    sortOrder: { type: Number, default: 0 },
    /** Cleared-away tasks stay on file but drop out of the working list. */
    archivedAt: { type: Date, default: null },

    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
)

// The queries the Tasks screen actually runs.
taskSchema.index({ org: 1, archivedAt: 1, status: 1, dueDate: 1 })
taskSchema.index({ org: 1, archivedAt: 1, sortOrder: 1, createdAt: -1 })
taskSchema.index({ org: 1, remindAt: 1 })

// One task per complaint. This is what makes the automatic generation safe to
// run on every read: a second attempt updates the existing row rather than
// filling the list with duplicates of the same problem.
taskSchema.index(
  { org: 1, complaint: 1 },
  { unique: true, partialFilterExpression: { complaint: { $type: 'objectId' } } }
)

export type TaskDoc = InferSchemaType<typeof taskSchema> & { _id: Types.ObjectId }

export const Task = model('Task', taskSchema)
