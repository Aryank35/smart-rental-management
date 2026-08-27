import type { Variants } from 'framer-motion'

/**
 * The dashboard's shared motion vocabulary.
 *
 * One set of variants, used by every box, so the page settles as a single
 * movement rather than a dozen unrelated ones. The timings are deliberately
 * short — this is a page someone opens to check what they owe, and animation
 * that makes them wait is animation that has failed.
 *
 * Reduced motion is handled once, at the top of the dashboard, by wrapping it
 * in `<MotionConfig reducedMotion="user">`: Framer then drops the movement and
 * keeps the fades for anyone whose system asks for less motion.
 */

/** Easing that starts fast and settles — movement, not a slide. */
const settle = [0.22, 1, 0.36, 1] as const

/**
 * A group of boxes. Children animate one after another, so the eye is led
 * across the row instead of everything appearing at once.
 */
export const staggerGroup = (stagger = 0.06, delay = 0): Variants => ({
  hidden: {},
  show: { transition: { staggerChildren: stagger, delayChildren: delay } },
})

/** One box arriving: a short rise out of the page. */
export const riseIn: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring', stiffness: 320, damping: 28, mass: 0.7 },
  },
}

/** One row inside a box — smaller travel, because the box already moved. */
export const rowIn: Variants = {
  hidden: { opacity: 0, y: 6 },
  show: { opacity: 1, y: 0, transition: { duration: 0.28, ease: settle } },
}

/**
 * The accent stripe that names a box's category, drawn on from the left.
 *
 * This is the part that does the explaining: the colour arrives as a movement,
 * which is far harder to overlook than a colour that was simply always there.
 */
export const sweepIn: Variants = {
  hidden: { scaleX: 0 },
  show: { scaleX: 1, transition: { duration: 0.55, ease: settle, delay: 0.08 } },
}

/** The category icon popping into its chip, just after the box lands. */
export const popIn: Variants = {
  hidden: { opacity: 0, scale: 0.6 },
  show: {
    opacity: 1,
    scale: 1,
    transition: { type: 'spring', stiffness: 420, damping: 18, delay: 0.06 },
  },
}

/** Lift on hover, press down on tap. Shared by every clickable box. */
export const liftOnHover = {
  whileHover: { y: -3, transition: { type: 'spring', stiffness: 400, damping: 25 } },
  whileTap: { scale: 0.985 },
} as const
