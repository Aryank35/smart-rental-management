import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

/**
 * Colour, picked rather than typed.
 *
 * The design tokens are stored as bare HSL triples ("221 83% 53%") because
 * that is what the CSS variables need — but nobody should have to author one
 * by hand, so the swatch is the real control and the triple is just shown.
 */

/** "#2563eb" → "221 83% 53%". Returns '' for anything unparseable. */
export function hexToHslTriple(hex: string): string {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!match) return ''
  const int = parseInt(match[1], 16)
  const r = ((int >> 16) & 255) / 255
  const g = ((int >> 8) & 255) / 255
  const b = (int & 255) / 255

  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  let h = 0
  let s = 0

  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6
    else if (max === g) h = ((b - r) / d + 2) / 6
    else h = ((r - g) / d + 4) / 6
  }

  return `${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`
}

/** "221 83% 53%" → "#2563eb". Falls back to a mid grey when unparseable. */
export function hslTripleToHex(triple: string): string {
  const match = /^\s*(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%\s*$/.exec(triple ?? '')
  if (!match) return '#64748b'

  const h = Number(match[1]) / 360
  const s = Number(match[2]) / 100
  const l = Number(match[3]) / 100

  if (s === 0) {
    const v = Math.round(l * 255)
    return `#${[v, v, v].map((x) => x.toString(16).padStart(2, '0')).join('')}`
  }

  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  const channel = (t: number) => {
    let x = t
    if (x < 0) x += 1
    if (x > 1) x -= 1
    if (x < 1 / 6) return p + (q - p) * 6 * x
    if (x < 1 / 2) return q
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6
    return p
  }

  const rgb = [channel(h + 1 / 3), channel(h), channel(h - 1 / 3)]
  return `#${rgb.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`
}

/** A handful of tokens that read well against both themes. */
const PRESETS = ['221 83% 53%', '160 84% 39%', '24 95% 53%', '271 81% 56%', '199 89% 48%', '346 77% 50%']

interface ColorFieldProps {
  label: string
  hint?: string
  /** HSL triple, e.g. "221 83% 53%". Empty means "not set". */
  value: string
  onChange: (triple: string) => void
}

export function ColorField({ label, hint, value, onChange }: ColorFieldProps) {
  const id = `color-${label.replace(/\s+/g, '-').toLowerCase()}`
  const hex = value ? hslTripleToHex(value) : '#64748b'

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-center gap-2">
        <div className="relative size-10 shrink-0 overflow-hidden rounded-md border border-input">
          <input
            id={id}
            type="color"
            value={hex}
            onChange={(e) => onChange(hexToHslTriple(e.target.value))}
            // Oversized so the native swatch fills the box with no chrome.
            className="absolute -left-2 -top-2 size-14 cursor-pointer border-0 bg-transparent p-0"
          />
        </div>

        <div className="flex flex-1 flex-wrap gap-1.5">
          {PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              title={preset}
              onClick={() => onChange(preset)}
              className={cn(
                'size-7 rounded-md border transition-transform hover:scale-110',
                value === preset ? 'border-foreground ring-2 ring-ring' : 'border-border'
              )}
              style={{ background: `hsl(${preset})` }}
            >
              <span className="sr-only">Use {preset}</span>
            </button>
          ))}
          {value && (
            <button
              type="button"
              onClick={() => onChange('')}
              className="rounded-md border border-border px-2 text-xs text-muted-foreground hover:bg-accent"
            >
              Clear
            </button>
          )}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        {value ? <span className="font-mono">{value}</span> : (hint ?? 'Using the default colour')}
      </p>
    </div>
  )
}
