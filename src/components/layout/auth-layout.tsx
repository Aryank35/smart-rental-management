import { Outlet } from 'react-router-dom'
import type { CSSProperties } from 'react'
import { AuthBlueprint } from './auth-blueprint'
import { Logo } from './logo'
import { ThemeToggleButton } from './theme-toggle'

/**
 * Single-column auth screen: one centred card floating over a floor plan that
 * draws itself. Same layout at every width — the plan simply shows less of
 * itself on a phone.
 */
export function AuthLayout() {
  return (
    <div className="relative flex min-h-dvh flex-col">
      <AuthBlueprint />

      <header className="relative z-10 flex items-center justify-between px-5 py-4 sm:px-8">
        <Logo ownBrand />
        <ThemeToggleButton />
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-4 pb-10 pt-2">
        {/*
          The frame is a 1px-padded box carrying a rotating conic gradient, so
          light appears to travel around the card. It brightens and quickens
          while any field inside has focus.
        */}
        <div
          className="auth-rise auth-frame w-full max-w-md rounded-[1.35rem] p-px shadow-2xl shadow-primary/10"
          style={{ '--delay': '.15s' } as CSSProperties}
        >
          {/*
            Lifted glass: the card has to read as sitting *above* the plan, so it
            is lighter than the page in dark mode and brighter than the tinted
            paper in light mode — same hue family, clearly different value.
          */}
          <div className="relative overflow-hidden rounded-[1.3rem] bg-card/95 p-6 shadow-[0_28px_80px_-20px_rgb(0_0_0/0.45)] backdrop-blur-2xl dark:bg-card/80 sm:p-8">
            {/* Light catching the top of the panel. */}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/70 via-transparent to-transparent dark:from-white/[0.09] dark:via-white/[0.02]" />
            <div className="pointer-events-none absolute inset-0 rounded-[1.3rem] ring-1 ring-inset ring-white/50 dark:ring-white/[0.07]" />

            {/* Beams running along the top and bottom edges, out of phase. */}
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px overflow-hidden">
              <div className="auth-edge-beam h-full w-1/2 bg-gradient-to-r from-transparent via-primary to-transparent" />
            </div>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px overflow-hidden">
              <div
                className="auth-edge-beam h-full w-1/2 bg-gradient-to-r from-transparent via-primary/70 to-transparent"
                style={{ animationDelay: '2.25s', animationDirection: 'reverse' }}
              />
            </div>

            <div className="relative">
              <Outlet />
            </div>
          </div>
        </div>
      </main>

      <footer className="relative z-10 px-5 pb-5 text-center text-xs text-muted-foreground sm:px-8">
        © {2026} TenantFlow. Property management, simplified.
      </footer>
    </div>
  )
}
