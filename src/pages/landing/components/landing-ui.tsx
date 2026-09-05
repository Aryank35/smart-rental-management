import * as React from 'react'
import { Link } from 'react-router-dom'
import { motion, useInView, useReducedMotion } from 'framer-motion'
import { Logo } from '@/components/layout/logo'
import { ThemeToggleButton } from '@/components/layout/theme-toggle'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/* -------------------------------- reveal --------------------------------- */

/**
 * A block that rises into place the first time it is scrolled to.
 *
 * Once only, and never on a repeat scroll — movement that replays every time
 * the page is scrolled past stops meaning "this is new" and starts meaning
 * "this page is restless".
 */
export function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: React.ReactNode
  delay?: number
  className?: string
}) {
  const ref = React.useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once: true, margin: '-80px' })
  const reduced = useReducedMotion()

  return (
    <motion.div
      ref={ref}
      className={className}
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 24 }}
      animate={inView ? { opacity: 1, y: 0 } : undefined}
      transition={{ duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  )
}

/* ------------------------------- count up -------------------------------- */

/**
 * Counts from zero to `value` once the element is on screen.
 *
 * A number that arrives by counting is read as a measurement; the same number
 * printed statically is read as a claim. That difference is the entire reason
 * this exists.
 */
export function CountUp({
  value,
  suffix = '',
  prefix = '',
  duration = 1400,
  className,
}: {
  value: number
  suffix?: string
  prefix?: string
  duration?: number
  className?: string
}) {
  const ref = React.useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true, margin: '-40px' })
  const reduced = useReducedMotion()
  const [shown, setShown] = React.useState(0)

  React.useEffect(() => {
    if (!inView) return
    if (reduced) {
      setShown(value)
      return
    }
    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      // Ease out — fast at first, settling on the final figure.
      setShown(Math.round(value * (1 - Math.pow(1 - t, 3))))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [inView, value, duration, reduced])

  return (
    <span ref={ref} className={className}>
      {prefix}
      {shown.toLocaleString('en-IN')}
      {suffix}
    </span>
  )
}

/* -------------------------------- sections ------------------------------- */

export function Section({
  id,
  eyebrow,
  title,
  description,
  children,
  className,
  center,
}: {
  id?: string
  eyebrow?: string
  title?: string
  description?: string
  children: React.ReactNode
  className?: string
  center?: boolean
}) {
  return (
    <section id={id} className={cn('scroll-mt-20 px-4 py-16 sm:px-6 sm:py-24', className)}>
      <div className="mx-auto w-full max-w-6xl">
        {(eyebrow || title) && (
          <Reveal className={cn('mb-10 max-w-2xl', center && 'mx-auto text-center')}>
            {eyebrow && (
              <p className="mb-2.5 text-xs font-semibold uppercase tracking-[0.15em] text-primary">
                {eyebrow}
              </p>
            )}
            {title && (
              <h2 className="text-balance text-[1.625rem] font-bold leading-tight tracking-[-0.025em] sm:text-[2rem]">
                {title}
              </h2>
            )}
            {description && (
              <p className="mt-3 text-base leading-relaxed text-muted-foreground">{description}</p>
            )}
          </Reveal>
        )}
        {children}
      </div>
    </section>
  )
}

/* ---------------------------------- nav ---------------------------------- */

const NAV_LINKS = [
  { label: 'The problem', href: '#problem' },
  { label: 'A month', href: '#month' },
  { label: 'Product', href: '#product' },
  { label: 'What it saves', href: '#roi' },
  { label: 'Pricing', href: '#pricing' },
  { label: 'Questions', href: '#faq' },
]

export function LandingNav({ productName, ctaLabel }: { productName: string; ctaLabel: string }) {
  const [scrolled, setScrolled] = React.useState(false)
  const [open, setOpen] = React.useState(false)

  React.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header
      className={cn(
        'sticky top-0 z-40 border-b transition-colors',
        scrolled ? 'glass border-border/70 shadow-sm' : 'border-transparent bg-transparent'
      )}
    >
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-4 px-4 sm:px-6">
        <Link to="/" className="shrink-0">
          <Logo ownBrand />
          <span className="sr-only">{productName}</span>
        </Link>

        <nav className="ml-4 hidden flex-1 items-center gap-1 lg:flex">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <ThemeToggleButton />
          <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
            <Link to="/login">Sign in</Link>
          </Button>
          <Button asChild size="sm">
            <a href="#contact">{ctaLabel}</a>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setOpen((v) => !v)}
            aria-label="Menu"
          >
            <span className="flex flex-col gap-1">
              <span className="block h-0.5 w-4 bg-current" />
              <span className="block h-0.5 w-4 bg-current" />
              <span className="block h-0.5 w-4 bg-current" />
            </span>
          </Button>
        </div>
      </div>

      {open && (
        <nav className="border-t border-border bg-background px-4 py-3 lg:hidden">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              className="block rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              {link.label}
            </a>
          ))}
          <Link
            to="/login"
            className="block rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            Sign in
          </Link>
        </nav>
      )}
    </header>
  )
}

/* -------------------------------- footer --------------------------------- */

export function LandingFooter({
  productName,
  supportEmail,
  salesEmail,
  supportPhone,
}: {
  productName: string
  supportEmail: string
  salesEmail: string
  supportPhone: string
}) {
  return (
    <footer className="border-t border-border px-4 py-10 sm:px-6">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-xs">
          <Logo ownBrand />
          <p className="mt-3 text-sm text-muted-foreground">
            An operating system for rental businesses — rent, utilities, complaints and the ledger,
            in one place.
          </p>
        </div>

        <div className="flex flex-wrap gap-10 text-sm">
          <div>
            <p className="mb-2 font-semibold">Product</p>
            <ul className="space-y-1.5 text-muted-foreground">
              <li>
                <a href="#product" className="hover:text-foreground">
                  What it does
                </a>
              </li>
              <li>
                <a href="#pricing" className="hover:text-foreground">
                  Pricing
                </a>
              </li>
              <li>
                <a href="#faq" className="hover:text-foreground">
                  Questions
                </a>
              </li>
            </ul>
          </div>
          <div>
            <p className="mb-2 font-semibold">Talk to us</p>
            <ul className="space-y-1.5 text-muted-foreground">
              {salesEmail && (
                <li>
                  <a href={`mailto:${salesEmail}`} className="hover:text-foreground">
                    {salesEmail}
                  </a>
                </li>
              )}
              {supportEmail && (
                <li>
                  <a href={`mailto:${supportEmail}`} className="hover:text-foreground">
                    {supportEmail}
                  </a>
                </li>
              )}
              {supportPhone && <li>{supportPhone}</li>}
            </ul>
          </div>
          <div>
            <p className="mb-2 font-semibold">Access</p>
            <ul className="space-y-1.5 text-muted-foreground">
              <li>
                <Link to="/login" className="hover:text-foreground">
                  Owner sign in
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-foreground">
                  Tenant sign in
                </Link>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div className="mx-auto mt-8 w-full max-w-6xl border-t border-border pt-6 text-xs text-muted-foreground">
        © {new Date().getFullYear()} {productName}. Accounts are provisioned by our team.
      </div>
    </footer>
  )
}
