import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CornerDownLeft, Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import type { NavSection } from '@/config/navigation'

/**
 * Navbar search: filters the current portal's pages as you type and navigates
 * on click or Enter. Replaces the previously non-functional search box.
 */
export function NavbarSearch({ sections }: { sections: NavSection[] }) {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)

  const items = useMemo(() => sections.flatMap((s) => s.items), [sections])
  const results = useMemo(() => {
    const t = q.trim().toLowerCase()
    if (!t) return []
    return items.filter((i) => i.label.toLowerCase().includes(t)).slice(0, 8)
  }, [items, q])

  const go = (to: string) => {
    navigate(to)
    setQ('')
    setOpen(false)
  }

  return (
    <div className="relative hidden max-w-md flex-1 md:block">
      <Input
        placeholder="Search pages…"
        leadingIcon={<Search />}
        className="h-9 border-transparent bg-muted/70 shadow-none focus-within:border-primary/50 focus-within:bg-card"
        value={q}
        onChange={(e) => {
          setQ(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && results[0]) go(results[0].to)
          if (e.key === 'Escape') {
            setQ('')
            setOpen(false)
          }
        }}
      />
      {open && q.trim().length > 0 && (
        <div className="absolute left-0 right-0 top-[calc(100%+0.375rem)] z-50 overflow-hidden rounded-lg border border-border bg-popover p-1.5 text-popover-foreground shadow-lg">
          {results.length === 0 ? (
            <p className="px-3 py-2 text-sm text-muted-foreground">No matching pages</p>
          ) : (
            results.map((item) => (
              <button
                key={item.to}
                // onMouseDown fires before the input's onBlur, so navigation isn't cancelled.
                onMouseDown={(e) => {
                  e.preventDefault()
                  go(item.to)
                }}
                className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left text-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground"
              >
                <item.icon className="size-4 shrink-0 text-muted-foreground" />
                <span className="flex-1">{item.label}</span>
                <CornerDownLeft className="size-3.5 text-muted-foreground/60" />
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}
