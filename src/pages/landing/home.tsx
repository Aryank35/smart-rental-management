import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  Building2,
  ChevronDown,
  FileText,
  Gauge,
  HandCoins,
  IndianRupee,
  ListTodo,
  MessageSquareWarning,
  PiggyBank,
  Quote,
  Receipt,
  ShieldCheck,
  Users,
  Wallet,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useLanding } from '@/features/platform/queries'
import type { FeatureGroupKey } from '@/features/platform/types'
import { useAuthStore, homePathForRole } from '@/stores/auth-store'
import { cn, formatCurrency } from '@/lib/utils'
import {
  CountUp,
  LandingFooter,
  LandingNav,
  Reveal,
  Section,
} from './components/landing-ui'
import {
  Aurora,
  Counter,
  Marquee,
  ScrollProgress,
  Stagger,
  StaggerItem,
  TiltCard,
} from './components/motion-parts'
import {
  ComparisonSection,
  ProblemSection,
  TimelineSection,
} from './components/story-sections'
import { PricingSection } from './components/pricing-section'
import { RoiCalculator } from './components/roi-calculator'
import { LeadForm } from './components/lead-form'

/** An icon for every catalog module, so the product reads visually. */
const FEATURE_ICON: Record<string, LucideIcon> = {
  PROPERTIES: Building2,
  TENANTS: Users,
  TENANT_PORTAL: ShieldCheck,
  DASHBOARD_ANALYTICS: Gauge,
  RENT_MANAGEMENT: Wallet,
  BILLING: Receipt,
  UTILITY_BILLING: Zap,
  ONLINE_PAYMENTS: IndianRupee,
  FINANCE: PiggyBank,
  COLLECTIONS: HandCoins,
  COMPLAINT_MANAGEMENT: MessageSquareWarning,
  NOTICES: Bell,
  TASKS: ListTodo,
  STAFF: Users,
  DOCUMENTS: FileText,
}

const STEPS = [
  {
    title: 'Your buildings go in',
    body: 'Add a property, add its units, set the rent. Ten minutes for a building, and it only ever happens once.',
    detail: [
      'Apartments, independent houses, PGs and commercial units',
      'Each unit carries its own rent, deposit and facilities',
      'Occupancy updates itself as tenants come and go',
    ],
  },
  {
    title: 'Tenants get their own app',
    body: 'Add a tenant and their login, first rent bill and unit assignment are created in the same step. You hand over the password once.',
    detail: [
      'They see what they owe and what they have paid',
      'They raise complaints instead of calling you at 9pm',
      'Agreements and receipts live where they can find them',
    ],
  },
  {
    title: 'Money runs on rails',
    body: 'Rent raises itself each month. Meter readings become electricity bills that add up. Payments land against the right tenant.',
    detail: [
      'Flat, slab or fully custom electricity rates',
      'Penalties and grace periods applied automatically',
      'Every correction recorded with who did it and why',
    ],
  },
  {
    title: 'You see the whole business',
    body: 'Collections, arrears, occupancy and a real ledger — not a spreadsheet you have to remember to update.',
    detail: [
      'Pots, debts and planned expenses in one place',
      'Month-on-month profit, not just money in',
      'Reports you can hand to an accountant',
    ],
  },
]

/**
 * The public front door.
 *
 * Its job is to answer four questions in order — what is this, how does it
 * work, what is it worth to me, and what does it cost — and then make the
 * enquiry easy. Everything on it is editable from the super-admin storefront.
 */
export function LandingPage() {
  const { data, isLoading } = useLanding()
  const user = useAuthStore((s) => s.user)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const [step, setStep] = useState(0)
  const [group, setGroup] = useState<FeatureGroupKey>('money')
  const [openFaq, setOpenFaq] = useState<number | null>(0)

  // Step through the "how it works" panel on its own until someone takes over.
  const [autoplay, setAutoplay] = useState(true)
  useEffect(() => {
    if (!autoplay) return
    const id = window.setInterval(() => setStep((s) => (s + 1) % STEPS.length), 6000)
    return () => window.clearInterval(id)
  }, [autoplay])

  if (isLoading || !data) {
    return (
      <div className="min-h-dvh bg-background px-4 py-16">
        <div className="mx-auto max-w-6xl space-y-6">
          <Skeleton className="h-12 w-64" />
          <Skeleton className="h-32 w-full max-w-2xl" />
          <Skeleton className="h-80 w-full" />
        </div>
      </div>
    )
  }

  const { settings, plans, catalog, liveStats } = data
  const { landing, product } = settings
  const groupFeatures = catalog.features.filter((f) => f.group === group)

  return (
    <div className="min-h-dvh bg-background">
      {landing.announcement && (
        <div className="bg-brand px-4 py-2 text-center text-sm font-medium text-primary-foreground">
          {landing.announcement}
        </div>
      )}

      <ScrollProgress />
      <LandingNav productName={product.name} ctaLabel={landing.primaryCta} />

      {/* ------------------------------- hero ------------------------------ */}
      <section className="relative overflow-hidden px-4 pb-16 pt-12 sm:px-6 sm:pb-24 sm:pt-20">
        {/* A slow, breathing wash behind the headline — enough to lift it off
            the page, far short of competing with the words. It stops moving
            entirely for anyone who asks for less motion. */}
        <Aurora className="h-[560px]" />

        <div className="mx-auto grid w-full max-w-6xl items-center gap-12 lg:grid-cols-2">
          <div>
            <Reveal>
              <Badge variant="secondary" className="mb-4">
                <ShieldCheck /> Built for Indian rental businesses
              </Badge>
            </Reveal>
            <Reveal delay={0.05}>
              <h1 className="text-balance text-[2rem] font-bold leading-[1.12] tracking-[-0.03em] sm:text-[2.75rem] lg:text-[3.25rem]">
                {landing.headline}
              </h1>
            </Reveal>
            <Reveal delay={0.1}>
              <p className="mt-5 max-w-xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">
                {landing.subheadline}
              </p>
            </Reveal>
            <Reveal delay={0.15}>
              {/* Full-width and stacked on a phone: a half-width CTA next to
                  a thumb is the one place this page can afford to be generous
                  with space. */}
              <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                <Button asChild size="lg" className="group w-full sm:w-auto">
                  <a href="#contact">
                    {landing.primaryCta}
                    <ArrowRight className="transition-transform group-hover:translate-x-0.5" />
                  </a>
                </Button>
                <Button asChild size="lg" variant="outline" className="w-full sm:w-auto">
                  <a href="#month">{landing.secondaryCta}</a>
                </Button>
              </div>
            </Reveal>

            {/* Three promises that answer the objections a landlord raises
                before they will read any further. */}
            <Reveal delay={0.18}>
              <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2">
                {[
                  'Set up with you, not left to you',
                  'Your tenants get their own app',
                  'Export everything, any time',
                ].map((promise) => (
                  <li
                    key={promise}
                    className="flex items-center gap-1.5 text-sm text-muted-foreground"
                  >
                    <CheckCircle2 className="size-4 shrink-0 text-success" />
                    {promise}
                  </li>
                ))}
              </ul>
            </Reveal>
            <Reveal delay={0.2}>
              <p className="mt-4 text-xs text-muted-foreground">
                {isAuthenticated && user ? (
                  <>
                    You are signed in.{' '}
                    <Link
                      to={homePathForRole(user.role)}
                      className="font-medium text-primary underline-offset-2 hover:underline"
                    >
                      Go to your dashboard
                    </Link>
                    .
                  </>
                ) : (
                  <>
                    Accounts are set up by our team, so your workspace arrives configured.{' '}
                    <Link
                      to="/login"
                      className="font-medium text-primary underline-offset-2 hover:underline"
                    >
                      Already have a login?
                    </Link>
                  </>
                )}
              </p>
            </Reveal>
          </div>

          <Reveal delay={0.12}>
            <TiltCard>
              <HeroPanel
                units={liveStats.units}
                tenants={liveStats.tenants}
                rentProcessed={liveStats.rentProcessed}
              />
            </TiltCard>
          </Reveal>
        </div>

        {landing.stats.length > 0 && (
          <Stagger className="mx-auto mt-16 grid w-full max-w-6xl gap-4 sm:grid-cols-3">
            {landing.stats.map((stat, i) => (
              <StaggerItem key={i}>
                <TiltCard>
                  <div className="rounded-xl border border-border bg-card p-5 text-center transition-colors hover:border-primary/40">
                    <p className="text-3xl font-bold tracking-tight text-primary">
                      <CountUp value={Number(stat.value) || 0} suffix={stat.suffix} />
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">{stat.label}</p>
                  </div>
                </TiltCard>
              </StaggerItem>
            ))}
          </Stagger>
        )}
      </section>

      {/* The modules, drifting past — proof of breadth before any detail. */}
      <div className="border-y border-border/60 py-5">
        <Marquee speed={45}>
          {catalog.features.map((feature) => (
            <span
              key={feature.key}
              className="flex items-center gap-2 whitespace-nowrap text-sm text-muted-foreground"
            >
              <span className="size-1.5 rounded-full bg-primary/60" />
              {feature.label}
            </span>
          ))}
        </Marquee>
      </div>

      <ProblemSection />
      <TimelineSection />

      {/* --------------------------- how it works -------------------------- */}
      <Section
        id="how"
        eyebrow="How it works"
        title="Four things happen, and then it runs"
        description="Setting up a rental business in TenantFlow is a morning's work. What it saves you is every month after that."
      >
        <div className="grid items-start gap-8 lg:grid-cols-[1fr_1.2fr]">
          <ol className="space-y-2">
            {STEPS.map((s, i) => (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => {
                    setStep(i)
                    setAutoplay(false)
                  }}
                  className={cn(
                    'w-full rounded-lg border p-4 text-left transition-colors',
                    step === i
                      ? 'border-primary/40 bg-primary/5'
                      : 'border-border hover:bg-accent/50'
                  )}
                >
                  <span className="flex items-center gap-3">
                    <span
                      className={cn(
                        'flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold',
                        step === i
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted text-muted-foreground'
                      )}
                    >
                      {i + 1}
                    </span>
                    <span className="font-semibold">{s.title}</span>
                  </span>
                  {step === i && (
                    <span className="mt-2 block pl-10 text-sm text-muted-foreground">
                      {s.body}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ol>

          <Card className="overflow-hidden">
            <CardContent className="p-6">
              <AnimatePresence mode="wait">
                <motion.div
                  key={step}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.3 }}
                >
                  <p className="text-xs font-semibold uppercase tracking-[0.15em] text-primary">
                    Step {step + 1} of {STEPS.length}
                  </p>
                  <h3 className="mt-2 text-xl font-bold tracking-tight">{STEPS[step].title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {STEPS[step].body}
                  </p>
                  <ul className="mt-5 space-y-2.5">
                    {STEPS[step].detail.map((d, i) => (
                      <li key={i} className="flex items-start gap-2.5 text-sm">
                        <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
                        {d}
                      </li>
                    ))}
                  </ul>
                </motion.div>
              </AnimatePresence>

              <div className="mt-6 flex gap-1.5">
                {STEPS.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={`Step ${i + 1}`}
                    onClick={() => {
                      setStep(i)
                      setAutoplay(false)
                    }}
                    className={cn(
                      'h-1 flex-1 rounded-full transition-colors',
                      step === i ? 'bg-primary' : 'bg-muted'
                    )}
                  />
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </Section>

      {/* ----------------------------- product ----------------------------- */}
      <Section
        id="product"
        eyebrow="What is inside"
        title="Every part of the job, in one place"
        description="Pick an area to see what it covers. Which of these you get depends on the plan — and we can switch any of them on individually."
        className="bg-muted/30"
      >
        <div className="mb-6 flex flex-wrap gap-2">
          {catalog.groups.map((g) => (
            <button
              key={g.key}
              type="button"
              onClick={() => setGroup(g.key)}
              className={cn(
                'rounded-full border px-4 py-1.5 text-sm font-medium transition-colors',
                group === g.key
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground'
              )}
            >
              {g.label}
            </button>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <AnimatePresence mode="popLayout">
            {groupFeatures.map((feature, i) => {
              const Icon = FEATURE_ICON[feature.key] ?? ShieldCheck
              return (
                <motion.div
                  key={feature.key}
                  layout
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.25, delay: i * 0.03 }}
                >
                  <Card className="group h-full transition-colors hover:border-primary/40">
                    <CardContent className="p-5">
                      <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary transition-transform group-hover:scale-110">
                        <Icon className="size-5" />
                      </span>
                      <h3 className="mt-3 font-semibold">{feature.label}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                        {feature.description}
                      </p>
                      {feature.always && (
                        <Badge variant="secondary" className="mt-3 text-[10px]">
                          In every plan
                        </Badge>
                      )}
                    </CardContent>
                  </Card>
                </motion.div>
              )
            })}
          </AnimatePresence>
        </div>
      </Section>

      <ComparisonSection />

      {/* ------------------------------- ROI ------------------------------- */}
      <Section
        id="roi"
        eyebrow="What it is worth"
        title="Work out what this saves you"
        description="Move the sliders to your portfolio. The numbers, and the plan that fits, follow."
      >
        <Reveal>
          <RoiCalculator plans={plans} />
        </Reveal>
      </Section>

      {/* ----------------------------- pricing ----------------------------- */}
      <Section
        id="pricing"
        eyebrow="Pricing"
        title="Priced to be obvious"
        description="Pick the plan that fits your portfolio. If none of them do, we will build one that does — that is normal here, not an exception."
        center
        className="bg-muted/30"
      >
        <PricingSection plans={plans} catalog={catalog} showPricing={landing.showPricing} />
      </Section>

      {/* ---------------------------- testimonials ------------------------- */}
      {landing.testimonials.length > 0 && (
        <Section
          eyebrow="In their words"
          title="Owners who stopped doing this by hand"
          center
        >
          <div className="grid gap-5 md:grid-cols-3">
            {landing.testimonials.map((t, i) => (
              <Reveal key={i} delay={i * 0.08}>
                <Card className="h-full">
                  <CardContent className="flex h-full flex-col p-6">
                    <Quote className="size-5 text-primary/40" />
                    <p className="mt-3 flex-1 text-sm leading-relaxed">{t.quote}</p>
                    <div className="mt-5 border-t border-border pt-4">
                      <p className="text-sm font-semibold">{t.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {t.role}
                        {t.location && ` · ${t.location}`}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </Reveal>
            ))}
          </div>
        </Section>
      )}

      {/* -------------------------------- FAQ ------------------------------ */}
      {landing.faqs.length > 0 && (
        <Section
          id="faq"
          eyebrow="Questions"
          title="The things people actually ask"
          className="bg-muted/30"
        >
          <div className="mx-auto max-w-3xl space-y-2">
            {landing.faqs.map((faq, i) => (
              <Reveal key={i} delay={i * 0.04}>
                <Card>
                  <button
                    type="button"
                    className="flex w-full items-start justify-between gap-4 p-5 text-left"
                    onClick={() => setOpenFaq(openFaq === i ? null : i)}
                    aria-expanded={openFaq === i}
                  >
                    <span className="font-medium">{faq.question}</span>
                    <ChevronDown
                      className={cn(
                        'mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform',
                        openFaq === i && 'rotate-180'
                      )}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {openFaq === i && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.25 }}
                        className="overflow-hidden"
                      >
                        <p className="px-5 pb-5 text-sm leading-relaxed text-muted-foreground">
                          {faq.answer}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </Card>
              </Reveal>
            ))}
          </div>
        </Section>
      )}

      {/* ------------------------------ contact ---------------------------- */}
      <Section
        id="contact"
        eyebrow="Get started"
        title="Tell us what you run"
        description="We will come back with a plan, a price and a workspace already set up for your portfolio."
        center
      >
        <Reveal>
          <LeadForm
            plans={plans}
            salesEmail={product.salesEmail}
            supportPhone={product.supportPhone}
          />
        </Reveal>
      </Section>

      <LandingFooter
        productName={product.name}
        supportEmail={product.supportEmail}
        salesEmail={product.salesEmail}
        supportPhone={product.supportPhone}
      />
    </div>
  )
}

/**
 * A stylised slice of the owner dashboard.
 *
 * Deliberately drawn rather than screenshotted: a screenshot ages the moment
 * the UI moves, and at this size the shape of the thing is what communicates,
 * not the pixels.
 */
function HeroPanel({
  units,
  tenants,
  rentProcessed,
}: {
  units: number
  tenants: number
  rentProcessed: number
}) {
  const bars = [42, 58, 51, 74, 66, 88]

  return (
    <div className="relative">
      <div
        aria-hidden
        className="absolute -inset-4 -z-10 rounded-3xl bg-gradient-to-br from-primary/10 to-transparent blur-2xl"
      />
      <Card className="overflow-hidden shadow-lg">
        <div className="flex items-center gap-2 border-b border-border bg-muted/50 px-4 py-2.5">
          <span className="size-2.5 rounded-full bg-destructive/60" />
          <span className="size-2.5 rounded-full bg-warning/60" />
          <span className="size-2.5 rounded-full bg-success/60" />
          <span className="ml-2 text-xs text-muted-foreground">Owner dashboard</span>
        </div>

        <CardContent className="space-y-4 p-5">
          <div className="grid grid-cols-3 gap-3">
            <MiniStat label="Collected" value={formatCurrency(486000)} tone="success" />
            <MiniStat label="Outstanding" value={formatCurrency(38500)} tone="warning" />
            <MiniStat label="Occupancy" value="94%" tone="info" />
          </div>

          <div>
            <p className="mb-2 text-xs text-muted-foreground">Collections — last 6 months</p>
            <div className="flex h-24 items-end gap-2">
              {bars.map((height, i) => (
                <motion.div
                  key={i}
                  className="flex-1 rounded-t bg-primary/80"
                  initial={{ height: 0 }}
                  animate={{ height: `${height}%` }}
                  transition={{ duration: 0.7, delay: 0.3 + i * 0.08, ease: [0.22, 1, 0.36, 1] }}
                />
              ))}
            </div>
          </div>

          <div className="space-y-2 border-t border-border pt-3">
            <Row icon={Zap} label="Electricity — August" value="14 bills raised" />
            <Row icon={Wallet} label="Rent — August" value="Generated for 28 tenants" />
            <Row icon={MessageSquareWarning} label="Complaints" value="2 open" />
          </div>
        </CardContent>
      </Card>

      <div className="mt-4 grid grid-cols-3 gap-3 text-center">
        <LiveStat value={units} label="units managed" />
        <LiveStat value={tenants} label="tenants served" />
        {/* Scaled to whatever the figure actually is. A fixed lakh divisor
            printed "₹0L" for any real amount under a lakh, which is a worse
            claim than the true number however small it is. */}
        <LiveStat {...compactRupees(rentProcessed)} label="rent processed" />
      </div>
    </div>
  )
}

function MiniStat({
  label,
  value,
  tone,
}: {
  label: string
  value: string
  tone: 'success' | 'warning' | 'info'
}) {
  const toneClass =
    tone === 'success'
      ? 'text-success'
      : tone === 'warning'
        ? 'text-warning'
        : 'text-info'
  return (
    <div className="rounded-md border border-border p-2.5">
      <p className={cn('text-sm font-bold tabular-nums', toneClass)}>{value}</p>
      <p className="text-[10px] text-muted-foreground">{label}</p>
    </div>
  )
}

function Row({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
        <Icon className="size-3.5" />
      </span>
      <span className="min-w-0 flex-1 truncate text-xs">{label}</span>
      <span className="shrink-0 text-xs text-muted-foreground">{value}</span>
    </div>
  )
}

/** Split an amount into a countable integer and the unit it is counted in. */
function compactRupees(amount: number): { value: number; prefix: string; suffix: string } {
  if (amount >= 10_000_000) return { value: Math.round(amount / 10_000_000), prefix: '₹', suffix: 'Cr' }
  if (amount >= 100_000) return { value: Math.round(amount / 100_000), prefix: '₹', suffix: 'L' }
  if (amount >= 1_000) return { value: Math.round(amount / 1_000), prefix: '₹', suffix: 'k' }
  return { value: Math.round(amount), prefix: '₹', suffix: '' }
}

function LiveStat({
  value,
  label,
  prefix,
  suffix,
}: {
  value: number
  label: string
  prefix?: string
  suffix?: string
}) {
  return (
    <div>
      <p className="text-lg font-bold tracking-tight tabular-nums">
        <Counter to={value} prefix={prefix} suffix={suffix} />
      </p>
      <p className="text-[11px] text-muted-foreground">{label}</p>
    </div>
  )
}
