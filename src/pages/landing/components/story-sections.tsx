import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight,
  BookOpenCheck,
  Calculator,
  Check,
  MessageCircleWarning,
  PhoneCall,
  Receipt,
  X,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { Reveal, Section } from './landing-ui'
import { Stagger, StaggerItem, TiltCard } from './motion-parts'

/* ============================ the problem ============================ */

const PAINS = [
  {
    icon: Calculator,
    title: 'Two evenings with a calculator',
    body: 'Meter readings on paper, slabs worked out by hand, and one arithmetic slip that a tenant will find before you do.',
  },
  {
    icon: PhoneCall,
    title: '"How much do I owe this month?"',
    body: 'The same question from a different tenant every week, and no single place either of you can look it up.',
  },
  {
    icon: BookOpenCheck,
    title: 'A notebook that is the only copy',
    body: 'Who paid, who did not, what was agreed — all in one book, in one handwriting, in one house.',
  },
  {
    icon: MessageCircleWarning,
    title: 'Repairs that live in WhatsApp',
    body: 'A complaint scrolls out of sight, nobody is sure whether the plumber came, and the tenant asks again.',
  },
]

/**
 * The problem, before the product.
 *
 * A landlord decides whether this is for them in the first ten seconds, and
 * they decide it by recognising their own week — not by reading a feature
 * list. Naming the mess precisely is what earns the right to describe the fix.
 */
export function ProblemSection() {
  return (
    <Section
      id="problem"
      eyebrow="If this sounds familiar"
      title="Running rentals is mostly admin"
      description="None of it is hard. All of it is fiddly, repetitive, and lands on you at the end of every month."
    >
      <Stagger className="grid gap-4 sm:grid-cols-2">
        {PAINS.map((pain) => (
          <StaggerItem key={pain.title}>
            <TiltCard>
              <Card className="h-full transition-colors hover:border-destructive/40">
                <CardContent className="flex gap-4 p-5">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
                    <pain.icon className="size-5" />
                  </span>
                  <div>
                    <h3 className="font-semibold">{pain.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                      {pain.body}
                    </p>
                  </div>
                </CardContent>
              </Card>
            </TiltCard>
          </StaggerItem>
        ))}
      </Stagger>

      <Reveal delay={0.15}>
        <p className="mt-8 text-center text-base">
          <span className="text-muted-foreground">
            None of that is the business. It is the tax on the business —
          </span>{' '}
          <span className="font-semibold">and it is the part software is good at.</span>
        </p>
      </Reveal>
    </Section>
  )
}

/* ============================ before / after ============================ */

const COMPARISON = [
  {
    job: 'Working out this month’s rent',
    before: 'A spreadsheet you remember to update, or a notebook you do not',
    after: 'Raised for every tenant in one click, on the day you choose',
  },
  {
    job: 'Electricity bills',
    before: 'Readings on paper, slabs by hand, arguments about the total',
    after: 'Punch in the reading — consumption, slab and total worked out and itemised',
  },
  {
    job: 'Telling a tenant what they owe',
    before: 'A phone call, or a photo of a page',
    after: 'They open their own app and see it, with every past receipt beside it',
  },
  {
    job: 'A repair request',
    before: 'A WhatsApp message that scrolls away',
    after: 'A ticket with a status, an owner and a date it was closed',
  },
  {
    job: 'Knowing what the business earns',
    before: 'A guess, once a year, at tax time',
    after: 'Income against expenses, month by month, with the receipts attached',
  },
  {
    job: 'The rental agreement',
    before: 'Printed, signed in person, filed somewhere',
    after: 'Drafted, signed online, and a copy in both your hands forever',
  },
]

/**
 * The same jobs, done twice.
 *
 * Feature lists describe the product; this describes the reader's day, which
 * is the thing they are actually deciding about. Rows reveal on hover so the
 * eye is drawn across each pair rather than down one column.
 */
export function ComparisonSection() {
  const [active, setActive] = useState<number | null>(null)

  return (
    <Section
      id="compare"
      eyebrow="What actually changes"
      title="The same jobs, minus the fiddling"
      description="Nothing here is new work. It is the work you already do, done by the software instead of by you."
      className="bg-muted/30"
    >
      <Reveal>
        <Card className="overflow-hidden">
          {/* Column headings, stated once, so each row can stay short. */}
          <div className="grid grid-cols-[1fr_1fr] gap-px border-b border-border bg-border sm:grid-cols-[1.1fr_1fr_1fr]">
            <div className="hidden bg-card px-5 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground sm:block">
              The job
            </div>
            <div className="bg-card px-5 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              How it goes now
            </div>
            <div className="bg-card px-5 py-3 text-xs font-semibold uppercase tracking-wider text-primary">
              With TenantFlow
            </div>
          </div>

          <div className="divide-y divide-border">
            {COMPARISON.map((row, i) => (
              <motion.div
                key={row.job}
                onMouseEnter={() => setActive(i)}
                onMouseLeave={() => setActive(null)}
                className={cn(
                  'grid grid-cols-[1fr_1fr] gap-x-5 px-5 py-4 transition-colors sm:grid-cols-[1.1fr_1fr_1fr]',
                  active === i && 'bg-primary/[0.04]'
                )}
              >
                <p className="col-span-2 mb-2 text-sm font-semibold sm:col-span-1 sm:mb-0">
                  {row.job}
                </p>

                <p className="flex items-start gap-2 text-sm text-muted-foreground">
                  <X className="mt-0.5 size-4 shrink-0 text-destructive/70" />
                  {row.before}
                </p>

                <p className="flex items-start gap-2 text-sm">
                  <Check className="mt-0.5 size-4 shrink-0 text-success" />
                  {row.after}
                </p>
              </motion.div>
            ))}
          </div>
        </Card>
      </Reveal>
    </Section>
  )
}

/* ============================ a month, in order ============================ */

const TIMELINE = [
  {
    day: '1st',
    title: 'Rent goes out',
    body: 'Every active tenant gets this month’s bill, with the due date and any penalty rules already applied.',
    icon: Receipt,
  },
  {
    day: '3rd',
    title: 'Meter readings',
    body: 'Walk the building once, type the numbers in. Every electricity bill is worked out and issued.',
    icon: Calculator,
  },
  {
    day: '5th',
    title: 'Tenants pay',
    body: 'They open their portal, see exactly what is due, and pay. Receipts issue themselves.',
    icon: Check,
  },
  {
    day: '6th',
    title: 'You chase nobody',
    body: 'Whoever has not paid is already on your to-do list, with the amount and how late they are.',
    icon: MessageCircleWarning,
  },
  {
    day: 'End',
    title: 'The month closes itself',
    body: 'Collections, arrears and expenses are already added up. Nothing to reconcile.',
    icon: BookOpenCheck,
  },
]

/**
 * A month on the product, in the order it happens.
 *
 * "How it works" is usually a list of capabilities; this is a calendar, which
 * is how a landlord actually experiences the thing they are buying.
 */
export function TimelineSection() {
  const [open, setOpen] = useState(0)

  return (
    <Section
      id="month"
      eyebrow="A month on TenantFlow"
      title="What the month actually looks like"
      description="Five moments. Four of them happen whether you open the app or not."
    >
      <div className="grid items-start gap-8 lg:grid-cols-[280px_1fr]">
        {/* The rail — dates down the left, as a month reads. */}
        <ol className="relative space-y-1 before:absolute before:bottom-4 before:left-[27px] before:top-4 before:w-px before:bg-border">
          {TIMELINE.map((step, i) => (
            <li key={step.day} className="relative">
              <button
                type="button"
                onClick={() => setOpen(i)}
                className={cn(
                  'flex w-full items-center gap-4 rounded-lg p-2 text-left transition-colors',
                  open === i ? 'bg-primary/5' : 'hover:bg-accent/50'
                )}
              >
                <span
                  className={cn(
                    'relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold transition-colors',
                    open === i
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-card text-muted-foreground'
                  )}
                >
                  {step.day}
                </span>
                <span
                  className={cn(
                    'text-sm font-medium transition-colors',
                    open === i ? 'text-foreground' : 'text-muted-foreground'
                  )}
                >
                  {step.title}
                </span>
              </button>
            </li>
          ))}
        </ol>

        <Card className="min-h-[240px]">
          <CardContent className="p-6">
            <AnimatePresence mode="wait">
              <motion.div
                key={open}
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={{ duration: 0.28 }}
              >
                <span className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  {(() => {
                    const Icon = TIMELINE[open].icon
                    return <Icon className="size-5" />
                  })()}
                </span>
                <p className="mt-4 text-xs font-semibold uppercase tracking-[0.15em] text-primary">
                  {TIMELINE[open].day} of the month
                </p>
                <h3 className="mt-1 text-xl font-bold tracking-tight">{TIMELINE[open].title}</h3>
                <p className="mt-2 max-w-lg leading-relaxed text-muted-foreground">
                  {TIMELINE[open].body}
                </p>
              </motion.div>
            </AnimatePresence>

            <div className="mt-6 flex items-center gap-3">
              <div className="flex flex-1 gap-1.5">
                {TIMELINE.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={`Step ${i + 1}`}
                    onClick={() => setOpen(i)}
                    className={cn(
                      'h-1 flex-1 rounded-full transition-colors',
                      open === i ? 'bg-primary' : 'bg-muted hover:bg-muted-foreground/30'
                    )}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={() => setOpen((o) => (o + 1) % TIMELINE.length)}
                className="flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                Next <ArrowRight className="size-3.5" />
              </button>
            </div>
          </CardContent>
        </Card>
      </div>
    </Section>
  )
}
