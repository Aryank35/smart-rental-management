import { useMemo, useState } from 'react'
import { Clock, TrendingUp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import type { Plan } from '@/features/platform/types'
import { formatCurrency } from '@/lib/utils'

/**
 * Assumptions behind the numbers below.
 *
 * They are deliberately conservative and stated on the page, because a
 * calculator that hides its arithmetic is a calculator nobody trusts — and an
 * owner who feels sold to stops reading.
 */
const ASSUMPTIONS = {
  /** Minutes per unit per month spent on bills, chasing and record-keeping. */
  minutesPerUnit: 22,
  /** Share of that work the software removes outright. */
  automatedShare: 0.7,
  /** Percentage points of rent typically lost to late or forgotten payments. */
  leakageRate: 0.04,
  /** Share of that leakage recovered by automatic dues and reminders. */
  recoveredShare: 0.6,
}

interface RoiCalculatorProps {
  plans: Plan[]
}

/**
 * What the product is worth to this particular owner.
 *
 * Three sliders, because those are the only facts an owner knows off the top of
 * their head. Everything else is derived, and the plan recommendation falls out
 * of the same numbers rather than being a separate sales step.
 */
export function RoiCalculator({ plans }: RoiCalculatorProps) {
  const [units, setUnits] = useState(24)
  const [rent, setRent] = useState(12000)
  const [hourlyValue, setHourlyValue] = useState(400)

  const result = useMemo(() => {
    const monthlyRentRoll = units * rent
    const hoursSaved = (units * ASSUMPTIONS.minutesPerUnit * ASSUMPTIONS.automatedShare) / 60
    const timeValue = hoursSaved * hourlyValue
    const recovered = monthlyRentRoll * ASSUMPTIONS.leakageRate * ASSUMPTIONS.recoveredShare

    // Recommend the cheapest active plan whose ceilings actually fit them.
    const fitting = plans
      .filter((p) => p.status === 'active' && p.isPublic)
      .filter((p) => {
        const unitCap = p.limits.units
        const tenantCap = p.limits.tenants
        return (unitCap < 0 || unitCap >= units) && (tenantCap < 0 || tenantCap >= units)
      })
      .sort((a, b) => a.monthlyPrice - b.monthlyPrice)

    const plan = fitting[0] ?? null
    const cost = plan
      ? plan.monthlyPrice + (plan.billingModel === 'flat' ? 0 : plan.unitPrice * units)
      : 0
    const benefit = timeValue + recovered

    return {
      monthlyRentRoll,
      hoursSaved,
      timeValue,
      recovered,
      benefit,
      plan,
      cost,
      net: benefit - cost,
      /** The plan price as a share of what it saves — the honest direction. */
      costShare: benefit > 0 ? (cost / benefit) * 100 : 100,
      multiple: cost > 0 ? benefit / cost : 0,
    }
  }, [units, rent, hourlyValue, plans])

  const worthIt = result.net > 0

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <Card>
        <CardContent className="space-y-6 p-6">
          <Slider
            label="Units you rent out"
            value={units}
            min={1}
            max={300}
            step={1}
            display={`${units} ${units === 1 ? 'unit' : 'units'}`}
            onChange={setUnits}
          />
          <Slider
            label="Average monthly rent per unit"
            value={rent}
            min={2000}
            max={80000}
            step={500}
            display={formatCurrency(rent)}
            onChange={setRent}
          />
          <Slider
            label="What an hour of your time is worth"
            value={hourlyValue}
            min={100}
            max={3000}
            step={50}
            display={`${formatCurrency(hourlyValue)} an hour`}
            onChange={setHourlyValue}
          />

          {/* The arithmetic, laid out to be read rather than buried in a
              paragraph — a calculator that shows its working is one people
              argue with, which is the point. */}
          <div className="rounded-lg border border-border p-4">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              What this assumes
            </p>
            <dl className="space-y-2.5">
              <Assumption
                figure={`${ASSUMPTIONS.minutesPerUnit} min`}
                text="per unit each month raising bills, reading meters, chasing payments and keeping records"
              />
              <Assumption
                figure={`${Math.round(ASSUMPTIONS.automatedShare * 100)}%`}
                text="of that work disappears once it runs itself"
              />
              <Assumption
                figure={`${Math.round(ASSUMPTIONS.leakageRate * 100)}%`}
                text="of rent typically lost to late or forgotten payments"
              />
              <Assumption
                figure={`${Math.round(ASSUMPTIONS.recoveredShare * 100)}%`}
                text="of that recovered by automatic dues and reminders"
              />
            </dl>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Outcome
            icon={Clock}
            tone="info"
            value={`${result.hoursSaved.toFixed(1)} hours`}
            label="Given back to you each month"
            hint={`Worth about ${formatCurrency(result.timeValue)} of your time`}
          />
          <Outcome
            icon={TrendingUp}
            tone="success"
            value={formatCurrency(result.recovered)}
            label="Rent recovered each month"
            hint={`On a ${formatCurrency(result.monthlyRentRoll)} rent roll`}
          />
        </div>

        <Card className={worthIt ? 'border-primary/30 bg-primary/5' : 'border-border'}>
          <CardContent className="p-6">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="text-3xl font-bold tracking-tight tabular-nums">
                {formatCurrency(Math.max(0, result.net))}
              </span>
              <span className="text-sm text-muted-foreground">better off, every month</span>
            </div>
            {worthIt && (
              <p className="mt-1 text-sm text-muted-foreground">
                About{' '}
                <span className="font-medium text-foreground">
                  {formatCurrency(result.net * 12)}
                </span>{' '}
                over a year.
              </p>
            )}

            {result.plan ? (
              <>
                <p className="mt-4 text-sm text-muted-foreground">
                  At {units} {units === 1 ? 'unit' : 'units'} you fit the{' '}
                  <span className="font-medium text-foreground">{result.plan.name}</span> plan at{' '}
                  <span className="font-medium text-foreground">
                    {formatCurrency(result.cost)}
                  </span>{' '}
                  a month
                  {/* Stated as the plan's share of the saving rather than as a
                      multiple. "80× your money" is arithmetically true when a
                      plan is cheap, and reads as a sales claim nobody believes;
                      "under 2% of what it saves" says the same thing and
                      survives scrutiny. */}
                  {worthIt && result.costShare < 50 && (
                    <>
                      {' '}
                      — under{' '}
                      <span className="font-medium text-foreground">
                        {result.costShare < 1 ? '1' : Math.ceil(result.costShare)}%
                      </span>{' '}
                      of what it saves you
                    </>
                  )}
                  .
                </p>

                {!worthIt && (
                  <p className="mt-2 text-sm text-muted-foreground">
                    At this size the plan costs about what it saves. It is worth a conversation
                    rather than a subscription — tell us what you run and we will say honestly
                    whether it is worth it yet.
                  </p>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  <Button asChild size="sm">
                    <a href="#contact">
                      {worthIt ? `Get ${result.plan.name} set up` : 'Talk it through'}
                    </a>
                  </Button>
                  <Button asChild size="sm" variant="outline">
                    <a href="#pricing">See what is included</a>
                  </Button>
                </div>
              </>
            ) : (
              <>
                <p className="mt-4 text-sm text-muted-foreground">
                  A portfolio this size is beyond our listed plans — we price those around what you
                  actually run.
                </p>
                <Button asChild size="sm" className="mt-4">
                  <a href="#contact">Get a quote</a>
                </Button>
              </>
            )}
          </CardContent>
        </Card>

        <p className="text-xs text-muted-foreground">
          An estimate, not a promise. The figure that matters is the one you measure after a month
          on the product — which is exactly what the trial is for.
        </p>
      </div>
    </div>
  )
}

function Assumption({ figure, text }: { figure: string; text: string }) {
  return (
    <div className="flex gap-3 text-xs">
      <dt className="w-14 shrink-0 font-semibold tabular-nums text-foreground">{figure}</dt>
      <dd className="text-muted-foreground">{text}</dd>
    </div>
  )
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  display: string
  onChange: (value: number) => void
}) {
  const id = `roi-${label.replace(/\s+/g, '-').toLowerCase()}`
  const pct = ((value - min) / (max - min)) * 100

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        <span className="text-sm font-semibold tabular-nums text-primary">{display}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        // Screen readers otherwise announce the raw number with no unit, which
        // is the one thing this control exists to communicate.
        aria-valuetext={display}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-2 w-full cursor-pointer appearance-none rounded-full bg-muted accent-primary outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        style={{
          background: `linear-gradient(to right, hsl(var(--primary)) ${pct}%, hsl(var(--muted)) ${pct}%)`,
        }}
      />
    </div>
  )
}

function Outcome({
  icon: Icon,
  tone,
  value,
  label,
  hint,
}: {
  icon: typeof Clock
  tone: 'info' | 'success'
  value: string
  label: string
  hint: string
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <span
          className={
            tone === 'success'
              ? 'flex size-9 items-center justify-center rounded-lg bg-success/10 text-success'
              : 'flex size-9 items-center justify-center rounded-lg bg-info/10 text-info'
          }
        >
          <Icon className="size-5" />
        </span>
        <p className="mt-3 text-xl font-bold tracking-tight tabular-nums">{value}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
        {/* Plain text, not a badge with a rupee icon — the figure inside
            already carries its own ₹, and the two together read as "₹ ₹6,263". */}
        <p className="mt-2 text-xs text-muted-foreground/80">{hint}</p>
      </CardContent>
    </Card>
  )
}
