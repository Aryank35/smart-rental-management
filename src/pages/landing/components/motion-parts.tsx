import * as React from 'react'
import { motion, useInView, useReducedMotion, useScroll, useSpring } from 'framer-motion'
import { cn } from '@/lib/utils'

/**
 * The landing page's motion vocabulary.
 *
 * Every piece here obeys `prefers-reduced-motion` by dropping the movement and
 * keeping the fade. Motion on a marketing page is there to lead the eye down
 * the argument — not to prove the page can move — so nothing loops forever and
 * nothing blocks reading.
 */

/** A thin bar at the very top showing how far through the page you are. */
export function ScrollProgress() {
  const { scrollYProgress } = useScroll()
  const width = useSpring(scrollYProgress, { stiffness: 120, damping: 30, restDelta: 0.001 })

  return (
    <motion.div
      aria-hidden
      style={{ scaleX: width }}
      className="fixed inset-x-0 top-0 z-50 h-0.5 origin-left bg-primary"
    />
  )
}

/**
 * A group whose children arrive one after another.
 *
 * The stagger is what makes a row of cards read left-to-right instead of
 * landing as one undifferentiated block.
 */
export function Stagger({
  children,
  className,
  gap = 0.08,
}: {
  children: React.ReactNode
  className?: string
  gap?: number
}) {
  const ref = React.useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once: true, margin: '-60px' })

  return (
    <motion.div
      ref={ref}
      className={className}
      initial="hidden"
      animate={inView ? 'show' : 'hidden'}
      variants={{ hidden: {}, show: { transition: { staggerChildren: gap } } }}
    >
      {children}
    </motion.div>
  )
}

/** One child of a `Stagger`. */
export function StaggerItem({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  const reduced = useReducedMotion()
  return (
    <motion.div
      className={className}
      variants={{
        hidden: reduced ? { opacity: 0 } : { opacity: 0, y: 18 },
        show: {
          opacity: 1,
          y: 0,
          transition: { type: 'spring', stiffness: 300, damping: 30 },
        },
      }}
    >
      {children}
    </motion.div>
  )
}

/**
 * A card that leans very slightly toward the pointer.
 *
 * Kept to a few degrees: enough that the surface feels physical when you move
 * across it, far short of the novelty tilt that makes text hard to read.
 */
export function TiltCard({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  const ref = React.useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()
  const [tilt, setTilt] = React.useState({ x: 0, y: 0 })

  const onMove = (e: React.MouseEvent) => {
    if (reduced || !ref.current) return
    const rect = ref.current.getBoundingClientRect()
    const px = (e.clientX - rect.left) / rect.width - 0.5
    const py = (e.clientY - rect.top) / rect.height - 0.5
    setTilt({ x: py * -4, y: px * 4 })
  }

  return (
    <motion.div
      ref={ref}
      onMouseMove={onMove}
      onMouseLeave={() => setTilt({ x: 0, y: 0 })}
      animate={{ rotateX: tilt.x, rotateY: tilt.y }}
      transition={{ type: 'spring', stiffness: 220, damping: 22 }}
      style={{ transformPerspective: 900 }}
      className={cn('will-change-transform', className)}
    >
      {children}
    </motion.div>
  )
}

/**
 * The soft light behind a section heading.
 *
 * Purely decorative, so it is hidden from assistive technology and never
 * carries meaning that the words do not already carry.
 */
export function Aurora({ className }: { className?: string }) {
  const reduced = useReducedMotion()

  return (
    <div aria-hidden className={cn('pointer-events-none absolute inset-0 -z-10', className)}>
      <motion.div
        className="absolute left-1/2 top-0 size-[620px] -translate-x-1/2 rounded-full bg-primary/20 blur-[120px]"
        animate={reduced ? undefined : { scale: [1, 1.12, 1], opacity: [0.5, 0.75, 0.5] }}
        transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        className="absolute right-[12%] top-[26%] size-[380px] rounded-full bg-info/20 blur-[110px]"
        animate={reduced ? undefined : { scale: [1.08, 1, 1.08], opacity: [0.35, 0.6, 0.35] }}
        transition={{ duration: 15, repeat: Infinity, ease: 'easeInOut' }}
      />
    </div>
  )
}

/**
 * A number that counts up the first time it is seen, then stays put.
 *
 * A figure that arrives by counting reads as a measurement; the same figure
 * printed statically reads as a claim.
 */
export function Counter({
  to,
  duration = 1400,
  prefix = '',
  suffix = '',
  className,
}: {
  to: number
  duration?: number
  prefix?: string
  suffix?: string
  className?: string
}) {
  const ref = React.useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true, margin: '-40px' })
  const reduced = useReducedMotion()
  const [shown, setShown] = React.useState(0)

  React.useEffect(() => {
    if (!inView) return
    if (reduced) {
      setShown(to)
      return
    }
    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      setShown(Math.round(to * (1 - Math.pow(1 - t, 3))))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [inView, to, duration, reduced])

  return (
    <span ref={ref} className={className}>
      {prefix}
      {shown.toLocaleString('en-IN')}
      {suffix}
    </span>
  )
}

/**
 * A row of logos or words that drifts sideways forever.
 *
 * Duplicated once so the loop is seamless, and paused on hover so anyone
 * trying to read a specific item can.
 */
export function Marquee({
  children,
  speed = 40,
  className,
}: {
  children: React.ReactNode
  speed?: number
  className?: string
}) {
  const reduced = useReducedMotion()

  if (reduced) {
    return <div className={cn('flex flex-wrap justify-center gap-6', className)}>{children}</div>
  }

  return (
    <div
      className={cn(
        'group relative flex overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_12%,black_88%,transparent)]',
        className
      )}
    >
      {[0, 1].map((copy) => (
        <motion.div
          key={copy}
          aria-hidden={copy === 1}
          className="flex shrink-0 items-center gap-10 pr-10 group-hover:[animation-play-state:paused]"
          animate={{ x: ['0%', '-100%'] }}
          transition={{ duration: speed, repeat: Infinity, ease: 'linear' }}
        >
          {children}
        </motion.div>
      ))}
    </div>
  )
}
