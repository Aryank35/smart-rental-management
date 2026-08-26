import { useCallback, useRef } from 'react'

/**
 * The sign-in backdrop: an architect's floor plan that draws itself.
 *
 * Walls go down first, then doors and windows, then the dimension lines and
 * room labels — the order a plan is actually drawn in. A slow highlight passes
 * over it afterwards, like light moving across paper.
 *
 * Every line carries `pathLength={1}`, so a one-unit dash offset animates to
 * zero at the same speed whatever the line's real length — no measuring in JS.
 * Motion is stroke/opacity/transform only and stops entirely under
 * `prefers-reduced-motion` (see index.css).
 */

/** Stagger, in seconds. Walls, then openings, then annotation. */
const WALLS_AT = 0.35
const OPENINGS_AT = 1.5
const DIMS_AT = 2.1
const LABELS_AT = 2.5

interface Room {
  name: string
  detail: string
  /** Label anchor. */
  x: number
  y: number
}

const ROOMS: Room[] = [
  { name: 'A1', detail: '1 BHK · 620 sq ft', x: 275, y: 250 },
  { name: 'A2', detail: '1 BHK · 480 sq ft', x: 275, y: 500 },
  { name: 'A3', detail: '2 BHK · 910 sq ft', x: 615, y: 350 },
  { name: 'A4', detail: 'Studio · 340 sq ft', x: 940, y: 230 },
  { name: 'A5', detail: '1 BHK · 560 sq ft', x: 940, y: 480 },
]

/** Interior partitions, drawn after the shell. */
const PARTITIONS = [
  'M 450 100 V 380',
  'M 100 380 H 450',
  'M 780 100 V 600',
  'M 780 350 H 1100',
]

/** Door swings — a gap in the wall plus its quarter-circle arc. */
const DOORS = [
  { hinge: 'M 450 250 v 46', arc: 'M 450 296 a 46 46 0 0 0 46 -46' },
  { hinge: 'M 450 430 v 46', arc: 'M 450 476 a 46 46 0 0 0 46 -46' },
  { hinge: 'M 780 200 v 46', arc: 'M 780 246 a 46 46 0 0 1 -46 -46' },
  { hinge: 'M 780 470 v 46', arc: 'M 780 516 a 46 46 0 0 1 -46 -46' },
]

/** Window marks on the outer walls: a double line across the opening. */
const WINDOWS = [
  { outer: 'M 200 100 H 300', inner: 'M 200 108 H 300' },
  { outer: 'M 560 100 H 680', inner: 'M 560 108 H 680' },
  { outer: 'M 900 100 H 1010', inner: 'M 900 108 H 1010' },
  { outer: 'M 200 600 H 320', inner: 'M 200 592 H 320' },
  { outer: 'M 860 600 H 980', inner: 'M 860 592 H 980' },
]

export function AuthBlueprint() {
  const scene = useRef<HTMLDivElement>(null)
  const frame = useRef<number>()

  /** The plan shifts a few pixels towards the pointer. */
  const onPointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const node = scene.current
    if (!node) return
    const bounds = node.getBoundingClientRect()
    const x = (event.clientX - bounds.left) / bounds.width - 0.5
    const y = (event.clientY - bounds.top) / bounds.height - 0.5

    if (frame.current) cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      node.style.setProperty('--px', (x * 16).toFixed(2))
      node.style.setProperty('--py', (y * 12).toFixed(2))
    })
  }, [])

  const onPointerLeave = useCallback(() => {
    scene.current?.style.setProperty('--px', '0')
    scene.current?.style.setProperty('--py', '0')
  }, [])

  return (
    <div
      ref={scene}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      className="absolute inset-0 overflow-hidden bg-background"
      aria-hidden
    >
      {/* Light mode is otherwise white-on-white; a whisper of brand tint gives
          the page a paper colour for the card to sit on. */}
      <div className="absolute inset-0 bg-primary/[0.04] dark:bg-transparent" />

      {/* Paper: a faint grid, denser every fifth line. */}
      <div
        className="bp-fade absolute inset-0"
        style={{
          ['--to' as string]: 0.5,
          backgroundImage: `
            linear-gradient(to right, hsl(var(--primary) / 0.09) 1px, transparent 1px),
            linear-gradient(to bottom, hsl(var(--primary) / 0.09) 1px, transparent 1px),
            linear-gradient(to right, hsl(var(--primary) / 0.16) 1px, transparent 1px),
            linear-gradient(to bottom, hsl(var(--primary) / 0.16) 1px, transparent 1px)`,
          backgroundSize: '28px 28px, 28px 28px, 140px 140px, 140px 140px',
        }}
      />

      {/* A wash of brand light so the page is not flat. */}
      <div
        className="auth-aurora absolute left-1/2 top-1/2 size-[120vmax] -translate-x-1/2 -translate-y-1/2 opacity-[0.13] blur-3xl"
        style={{ background: 'radial-gradient(circle, hsl(var(--primary)) 0%, transparent 62%)' }}
      />

      {/* The plan. */}
      <div className="auth-parallax absolute inset-0" style={{ ['--depth' as string]: 1 }}>
        <svg
          viewBox="0 0 1200 700"
          preserveAspectRatio="xMidYMid slice"
          className="size-full text-primary"
          fill="none"
          stroke="currentColor"
          strokeLinecap="square"
        >
          {/* Shell */}
          <path
            className="bp-draw"
            pathLength={1}
            d="M 100 100 H 1100 V 600 H 100 Z"
            strokeWidth={4}
            opacity={0.55}
            style={{ ['--d' as string]: `${WALLS_AT}s`, animationDuration: '1.6s' }}
          />

          {PARTITIONS.map((d, i) => (
            <path
              key={d}
              className="bp-draw"
              pathLength={1}
              d={d}
              strokeWidth={3}
              opacity={0.42}
              style={{ ['--d' as string]: `${WALLS_AT + 0.5 + i * 0.16}s` }}
            />
          ))}

          {/* Openings */}
          {DOORS.map((door, i) => (
            <g key={door.hinge} opacity={0.4}>
              <path
                className="bp-draw"
                pathLength={1}
                d={door.hinge}
                strokeWidth={2.5}
                style={{ ['--d' as string]: `${OPENINGS_AT + i * 0.08}s`, animationDuration: '0.5s' }}
              />
              <path
                className="bp-draw"
                pathLength={1}
                d={door.arc}
                strokeWidth={1.5}
                strokeDasharray="1"
                style={{ ['--d' as string]: `${OPENINGS_AT + 0.15 + i * 0.08}s`, animationDuration: '0.7s' }}
              />
            </g>
          ))}

          {WINDOWS.map((w, i) => (
            <g key={w.outer} opacity={0.5}>
              <path
                className="bp-draw"
                pathLength={1}
                d={w.outer}
                strokeWidth={4}
                stroke="hsl(var(--background))"
                style={{ ['--d' as string]: `${OPENINGS_AT + i * 0.06}s`, animationDuration: '0.4s' }}
              />
              <path
                className="bp-draw"
                pathLength={1}
                d={w.inner}
                strokeWidth={1.5}
                style={{ ['--d' as string]: `${OPENINGS_AT + 0.1 + i * 0.06}s`, animationDuration: '0.5s' }}
              />
            </g>
          ))}

          {/* Dimensions */}
          <g opacity={0.4} strokeWidth={1}>
            <path
              className="bp-draw"
              pathLength={1}
              d="M 100 655 H 1100 M 100 645 v 20 M 1100 645 v 20"
              style={{ ['--d' as string]: `${DIMS_AT}s` }}
            />
            <path
              className="bp-draw"
              pathLength={1}
              d="M 55 100 V 600 M 45 100 h 20 M 45 600 h 20"
              style={{ ['--d' as string]: `${DIMS_AT + 0.2}s` }}
            />
          </g>
          <g
            className="bp-fade"
            fill="currentColor"
            stroke="none"
            style={{ ['--to' as string]: 0.4, ['--d' as string]: `${DIMS_AT + 0.5}s` }}
          >
            <text x={600} y={648} textAnchor="middle" fontSize={20} letterSpacing={2}>
              24.0 m
            </text>
            <text
              x={40}
              y={350}
              textAnchor="middle"
              fontSize={20}
              letterSpacing={2}
              transform="rotate(-90 40 350)"
            >
              12.0 m
            </text>
          </g>

          {/* Room labels */}
          <g
            className="bp-fade"
            fill="currentColor"
            stroke="none"
            style={{ ['--to' as string]: 0.42, ['--d' as string]: `${LABELS_AT}s` }}
          >
            {ROOMS.map((room) => (
              <g key={room.name}>
                <text
                  x={room.x}
                  y={room.y}
                  textAnchor="middle"
                  fontSize={34}
                  fontWeight={600}
                  letterSpacing={3}
                >
                  {room.name}
                </text>
                <text
                  x={room.x}
                  y={room.y + 26}
                  textAnchor="middle"
                  fontSize={16}
                  opacity={0.7}
                  letterSpacing={1}
                >
                  {room.detail}
                </text>
              </g>
            ))}
          </g>

          {/* Title block, bottom right — as on a real drawing. */}
          <g
            className="bp-fade"
            style={{ ['--to' as string]: 0.45, ['--d' as string]: `${LABELS_AT + 0.3}s` }}
          >
            <path d="M 830 630 H 1100 V 690 H 830 Z" strokeWidth={1.5} opacity={0.7} />
            <path d="M 830 660 H 1100" strokeWidth={1} opacity={0.5} />
            <text x={845} y={651} fill="currentColor" stroke="none" fontSize={17} letterSpacing={3}>
              TENANTFLOW · UNIT PLAN
            </text>
            <text x={845} y={680} fill="currentColor" stroke="none" fontSize={14} opacity={0.75}>
              SHEET 01 · REV 2026-08 · SCALE 1:100
            </text>
          </g>
        </svg>
      </div>

      {/* Light passing over the paper. */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="bp-scan absolute inset-y-0 w-1/3"
          style={{
            background:
              'linear-gradient(100deg, transparent, hsl(var(--primary) / 0.10), transparent)',
          }}
        />
      </div>

      {/*
        Two washes: a soft pool of shade centre-screen for the card to lift off,
        and a vignette so nothing at the edges pulls the eye.
      */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 34% 42% at 50% 52%, hsl(var(--background) / 0.55), transparent 70%)',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 75% 65% at 50% 50%, transparent 35%, hsl(var(--background) / 0.8) 100%)',
        }}
      />
    </div>
  )
}
