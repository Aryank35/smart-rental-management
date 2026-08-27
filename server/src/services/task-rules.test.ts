import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  checklistComplete,
  checklistProgress,
  complaintIsSettled,
  complaintStatusForTask,
  daysBetween,
  dueState,
  isOpen,
  needsAttention,
  nextDueDate,
  nextRemindAt,
  reminderDue,
  sortTasks,
  startOfDay,
  taskCounts,
  taskFromComplaint,
  taskStatusForComplaint,
  type ComplaintLike,
  type TaskRow,
} from './task-rules.js'

/**
 * The rules of the to-do list, stated as tests.
 *
 * What counts as overdue, when a reminder fires, when a repeating job comes
 * back and what a tenant's complaint turns into — these decide whether the
 * owner is told the right thing at the right time, so they are pinned down
 * here rather than left to the screen that happens to render them.
 */

const NOW = new Date(2026, 7, 27, 10, 0) // 27 Aug 2026, 10:00 local
const day = (offset: number, hour = 9) =>
  new Date(2026, 7, 27 + offset, hour, 0)

let seq = 0
const task = (extra: Partial<TaskRow> = {}): TaskRow => ({
  id: `t${++seq}`,
  status: 'todo',
  priority: 'medium',
  dueDate: null,
  remindAt: null,
  ...extra,
})

/* ================================ due dates =============================== */

describe('when something is due', () => {
  it('counts a task due later today as due today, not overdue', () => {
    // 08:00 has already passed, but the day has not.
    assert.equal(dueState(task({ dueDate: day(0, 8) }), NOW), 'today')
  })

  it('calls yesterday overdue', () => {
    assert.equal(dueState(task({ dueDate: day(-1) }), NOW), 'overdue')
  })

  it('names tomorrow separately from anything further out', () => {
    assert.equal(dueState(task({ dueDate: day(1) }), NOW), 'tomorrow')
    assert.equal(dueState(task({ dueDate: day(5) }), NOW), 'later')
  })

  it('says nothing about a task with no deadline', () => {
    assert.equal(dueState(task(), NOW), 'none')
  })

  it('never calls a finished task overdue, however late it was', () => {
    const late = task({ dueDate: day(-30), status: 'done' })
    assert.equal(dueState(late, NOW), 'none')
    assert.equal(needsAttention(late, NOW), false)
  })

  it('measures whole days regardless of the time of day', () => {
    assert.equal(daysBetween(NOW, day(3, 23)), 3)
    assert.equal(daysBetween(NOW, day(-2, 1)), -2)
    assert.equal(startOfDay(NOW).getHours(), 0)
  })
})

/* ================================ reminders =============================== */

describe('reminders', () => {
  it('fires once the moment has passed', () => {
    assert.equal(reminderDue(task({ remindAt: new Date(2026, 7, 27, 9, 0) }), NOW), true)
  })

  it('stays quiet until then', () => {
    assert.equal(reminderDue(task({ remindAt: new Date(2026, 7, 27, 11, 0) }), NOW), false)
  })

  it('never nags about something already dealt with', () => {
    const done = task({ remindAt: day(-1), status: 'done' })
    assert.equal(reminderDue(done, NOW), false)
  })

  it('counts as needing attention even with no due date', () => {
    assert.equal(needsAttention(task({ remindAt: day(-1) }), NOW), true)
  })
})

/* ============================== repeating jobs ============================ */

describe('repeating tasks', () => {
  it('comes back a week later, counted from when it was due', () => {
    const next = nextDueDate(day(-2), 'weekly', NOW)
    assert.equal(daysBetween(day(-2), next!), 7)
  })

  it('does not drift when it is ticked off late', () => {
    // Due Monday, done Wednesday: still due the following Monday, not Wednesday.
    const due = day(-2)
    const next = nextDueDate(due, 'weekly', NOW)
    assert.equal(next!.getDay(), due.getDay())
  })

  it('rolls past today when it is very overdue', () => {
    const next = nextDueDate(new Date(2026, 0, 1), 'monthly', NOW)
    assert.ok(next! > NOW, 'the next occurrence must be in the future')
    assert.equal(next!.getDate(), 1)
  })

  it('steps a month, a quarter and a year correctly', () => {
    assert.equal(nextDueDate(day(0), 'monthly', NOW)!.getMonth(), 8)
    assert.equal(nextDueDate(day(0), 'quarterly', NOW)!.getMonth(), 10)
    assert.equal(nextDueDate(day(0), 'yearly', NOW)!.getFullYear(), 2027)
  })

  it('has no next date when it does not repeat', () => {
    assert.equal(nextDueDate(day(0), 'none', NOW), null)
  })

  it('keeps the reminder the same distance ahead of the new due date', () => {
    const oldDue = day(10)
    const remind = day(7) // three days before
    const newDue = nextDueDate(oldDue, 'monthly', NOW)!
    const moved = nextRemindAt(remind, oldDue, newDue)!
    assert.equal(daysBetween(moved, newDue), 3)
  })
})

/* ================================ ordering ================================ */

describe('the order the list reads in', () => {
  it('puts anything overdue above everything else', () => {
    const lateLow = task({ dueDate: day(-1), priority: 'low' })
    const urgentLater = task({ dueDate: day(4), priority: 'urgent' })
    const [first] = sortTasks([urgentLater, lateLow], NOW)
    assert.equal(first.id, lateLow.id)
  })

  it('then sorts by how important it is', () => {
    const low = task({ priority: 'low' })
    const urgent = task({ priority: 'urgent' })
    const medium = task({ priority: 'medium' })
    assert.deepEqual(
      sortTasks([low, medium, urgent], NOW).map((t) => t.priority),
      ['urgent', 'medium', 'low']
    )
  })

  it('then by what is due soonest, with undated tasks last', () => {
    const soon = task({ dueDate: day(1) })
    const later = task({ dueDate: day(9) })
    const undated = task()
    assert.deepEqual(
      sortTasks([undated, later, soon], NOW).map((t) => t.id),
      [soon.id, later.id, undated.id]
    )
  })

  it('respects the owner’s own order between equals', () => {
    const a = task({ priority: 'high', sortOrder: 2 })
    const b = task({ priority: 'high', sortOrder: 1 })
    assert.equal(sortTasks([a, b], NOW)[0].id, b.id)
  })

  it('leaves the caller’s array alone', () => {
    const rows = [task({ priority: 'low' }), task({ priority: 'urgent' })]
    const before = rows.map((t) => t.id)
    sortTasks(rows, NOW)
    assert.deepEqual(rows.map((t) => t.id), before)
  })
})

/* ================================ checklist =============================== */

describe('steps within a task', () => {
  it('reports how far through the owner is', () => {
    const progress = checklistProgress([
      { text: 'Buy washer', done: true },
      { text: 'Fit it', done: false },
      { text: 'Check for leaks', done: false },
    ])
    assert.deepEqual(progress, { done: 1, total: 3, percent: 33 })
  })

  it('reads as zero rather than dividing by nothing when there are no steps', () => {
    assert.deepEqual(checklistProgress([]), { done: 0, total: 0, percent: 0 })
    assert.equal(checklistComplete([]), false)
  })

  it('is complete only when every step is ticked', () => {
    assert.equal(checklistComplete([{ text: 'a', done: true }]), true)
    assert.equal(checklistComplete([{ text: 'a', done: true }, { text: 'b', done: false }]), false)
  })
})

/* ================================= counts ================================= */

describe('the counts in the header', () => {
  it('separates what is open, late, due today and reminding', () => {
    const counts = taskCounts(
      [
        task({ dueDate: day(-3) }),
        task({ dueDate: day(0) }),
        task({ remindAt: day(-1) }),
        task({ dueDate: day(6) }),
        { ...task({ status: 'done' }), completedAt: day(0) },
        { ...task({ status: 'done' }), completedAt: day(-4) },
        task({ status: 'cancelled' }),
      ],
      NOW
    )
    assert.equal(counts.open, 4)
    assert.equal(counts.overdue, 1)
    assert.equal(counts.dueToday, 1)
    assert.equal(counts.reminders, 1)
    assert.equal(counts.done, 2)
    assert.equal(counts.doneToday, 1)
  })

  it('treats a cancelled task as neither open nor done', () => {
    const counts = taskCounts([task({ status: 'cancelled' })], NOW)
    assert.equal(counts.open, 0)
    assert.equal(counts.done, 0)
  })

  it('agrees with isOpen about what is still on the list', () => {
    assert.equal(isOpen(task({ status: 'todo' })), true)
    assert.equal(isOpen(task({ status: 'in-progress' })), true)
    assert.equal(isOpen(task({ status: 'done' })), false)
    assert.equal(isOpen(task({ status: 'cancelled' })), false)
  })
})

/* ==================== complaints becoming to-dos ========================== */

const complaint = (extra: Partial<ComplaintLike> = {}): ComplaintLike => ({
  id: 'c1',
  title: 'Kitchen tap is leaking',
  category: 'plumbing',
  priority: 'medium',
  status: 'open',
  description: 'Steady drip from the mixer tap, worse in the morning.',
  location: 'Flat 2B kitchen',
  referenceNo: 'CMP-2026-001234',
  raisedAt: day(0),
  tenantName: 'Rajashree',
  ...extra,
})

describe('a tenant’s complaint becoming a to-do', () => {
  it('carries the tenant’s own words across, not a summary', () => {
    const built = taskFromComplaint(complaint())
    assert.equal(built.title, 'Kitchen tap is leaking')
    assert.match(built.notes, /Steady drip from the mixer tap/)
  })

  it('keeps the location and reference, which are what make it actionable', () => {
    const built = taskFromComplaint(complaint())
    assert.match(built.notes, /Flat 2B kitchen/)
    assert.match(built.notes, /CMP-2026-001234/)
    assert.match(built.notes, /Rajashree/)
  })

  it('gives urgent problems today and minor ones a fortnight', () => {
    assert.equal(daysBetween(day(0), taskFromComplaint(complaint({ priority: 'urgent' })).dueDate), 0)
    assert.equal(daysBetween(day(0), taskFromComplaint(complaint({ priority: 'high' })).dueDate), 2)
    assert.equal(daysBetween(day(0), taskFromComplaint(complaint({ priority: 'medium' })).dueDate), 7)
    assert.equal(daysBetween(day(0), taskFromComplaint(complaint({ priority: 'low' })).dueDate), 14)
  })

  it('nags immediately when the problem is urgent, and not otherwise', () => {
    assert.notEqual(taskFromComplaint(complaint({ priority: 'urgent' })).remindAt, null)
    assert.equal(taskFromComplaint(complaint({ priority: 'low' })).remindAt, null)
  })

  it('takes the complaint’s priority as its own', () => {
    assert.equal(taskFromComplaint(complaint({ priority: 'urgent' })).priority, 'urgent')
  })

  it('arrives already done when the complaint was settled before the sync ran', () => {
    assert.equal(taskFromComplaint(complaint({ status: 'resolved' })).status, 'done')
    assert.equal(taskFromComplaint(complaint({ status: 'closed' })).status, 'done')
    assert.equal(taskFromComplaint(complaint({ status: 'open' })).status, 'todo')
  })
})

describe('keeping the complaint and its to-do in step', () => {
  it('knows which complaint states are finished', () => {
    assert.equal(complaintIsSettled('resolved'), true)
    assert.equal(complaintIsSettled('closed'), true)
    assert.equal(complaintIsSettled('open'), false)
    assert.equal(complaintIsSettled('in-progress'), false)
  })

  it('ticks the task off when the complaint is settled', () => {
    assert.equal(taskStatusForComplaint('resolved'), 'done')
    assert.equal(taskStatusForComplaint('closed'), 'done')
  })

  it('carries "in progress" across in both directions', () => {
    assert.equal(taskStatusForComplaint('in-progress'), 'in-progress')
    assert.equal(complaintStatusForTask('in-progress'), 'in-progress')
  })

  it('resolves the complaint when the owner ticks the task off', () => {
    assert.equal(complaintStatusForTask('done'), 'resolved')
  })

  it('reopens the complaint when the task goes back on the list', () => {
    assert.equal(complaintStatusForTask('todo'), 'open')
  })

  it('closes the complaint when the task is cancelled', () => {
    assert.equal(complaintStatusForTask('cancelled'), 'closed')
  })

  it('round-trips: a settled complaint ticks the task, which resolves it again', () => {
    const status = taskStatusForComplaint('resolved')
    assert.equal(complaintStatusForTask(status), 'resolved')
  })
})
