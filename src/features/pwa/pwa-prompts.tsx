import { useEffect, useState } from 'react'
import { Download, RefreshCw, Share, X } from 'lucide-react'
import { applyUpdate, useSwStore } from './service-worker'

/** The event Chromium fires when a site is installable. Not in lib.dom yet. */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const DISMISSED_KEY = 'tenantflow-install-dismissed'
/** A declined invitation is not asked again for a month. */
const SNOOZE_MS = 30 * 24 * 60 * 60 * 1000

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  // iOS predates display-mode and reports it here instead.
  (window.navigator as { standalone?: boolean }).standalone === true

const isIos = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  // iPadOS 13+ claims to be a Mac; the touch points give it away.
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

function snoozed() {
  try {
    const at = Number(localStorage.getItem(DISMISSED_KEY))
    return Boolean(at) && Date.now() - at < SNOOZE_MS
  } catch {
    return false
  }
}

function snooze() {
  try {
    localStorage.setItem(DISMISSED_KEY, String(Date.now()))
  } catch {
    // Private browsing. The prompt reappears next visit, which is acceptable.
  }
}

/**
 * A newer build is downloaded and ready.
 *
 * Offered rather than applied: reloading out from under someone halfway through
 * logging a complaint would lose their work to fix a problem they never had.
 */
function UpdateBanner() {
  const updateReady = useSwStore((s) => s.updateReady)
  const [hidden, setHidden] = useState(false)

  if (!updateReady || hidden) return null

  return (
    <div className="safe-top pointer-events-none fixed inset-x-0 top-0 z-[60] flex justify-center px-3 pt-3">
      <div className="glass pointer-events-auto flex items-center gap-3 rounded-full border border-border/70 py-1.5 pl-4 pr-1.5 shadow-lg">
        <span className="text-sm font-medium">A new version is ready</span>
        <button
          type="button"
          onClick={applyUpdate}
          className="bg-brand inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-primary-foreground"
        >
          <RefreshCw className="size-3.5" />
          Reload
        </button>
        <button
          type="button"
          onClick={() => setHidden(true)}
          aria-label="Dismiss"
          className="rounded-full p-1.5 text-muted-foreground transition-colors active:text-foreground"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  )
}

/**
 * The invitation to install, shown only where it can actually be accepted.
 *
 * Installing is what turns this from a website into the app the user asked
 * for — standalone window, home-screen icon, no address bar — so it is worth a
 * prompt. It is worth exactly one prompt, which is why declining snoozes it for
 * a month and installing removes it for good.
 */
function InstallPrompt() {
  const [event, setEvent] = useState<InstallPromptEvent | null>(null)
  const [iosHint, setIosHint] = useState(false)

  useEffect(() => {
    if (isStandalone() || snoozed()) return

    const onPrompt = (e: Event) => {
      // Keep the browser's own mini-infobar out of the way; this card replaces
      // it and can be placed where it does not cover the navigation.
      e.preventDefault()
      setEvent(e as InstallPromptEvent)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)

    // Safari never fires that event, so iOS gets the manual recipe instead —
    // after a delay, so it is never the first thing a new visitor sees.
    const timer = isIos() ? window.setTimeout(() => setIosHint(true), 8_000) : undefined

    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      if (timer) clearTimeout(timer)
    }
  }, [])

  const dismiss = () => {
    snooze()
    setEvent(null)
    setIosHint(false)
  }

  const install = async () => {
    if (!event) return
    await event.prompt()
    const { outcome } = await event.userChoice
    if (outcome === 'dismissed') snooze()
    setEvent(null)
  }

  if (!event && !iosHint) return null

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-50 flex justify-center px-3 lg:justify-end lg:px-6"
      // Clears the mobile tab bar where there is one, and sits at the foot of
      // the screen where there is not — so it never covers the navigation and
      // never floats in the middle of the login card.
      style={{ paddingBottom: 'calc(var(--bottom-dock, 0rem) + 1rem + env(safe-area-inset-bottom))' }}
    >
      <div className="glass-card flex w-full max-w-sm items-start gap-3 rounded-2xl p-4 shadow-xl">
        <div className="bg-brand flex size-10 shrink-0 items-center justify-center rounded-xl text-primary-foreground">
          <svg viewBox="0 0 32 32" className="size-5" aria-hidden="true">
            <path d="M9 22V13l7-5 7 5v9h-5v-6h-4v6H9z" fill="currentColor" />
          </svg>
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Install TenantFlow</p>
          {event ? (
            <>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Add it to your home screen — it opens straight to your dashboard, full screen.
              </p>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={install}
                  className="bg-brand inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-primary-foreground"
                >
                  <Download className="size-3.5" />
                  Install
                </button>
                <button
                  type="button"
                  onClick={dismiss}
                  className="rounded-lg px-3 py-2 text-xs font-medium text-muted-foreground transition-colors active:text-foreground"
                >
                  Not now
                </button>
              </div>
            </>
          ) : (
            <p className="mt-0.5 text-xs text-muted-foreground">
              Tap <Share className="inline size-3.5 align-[-2px]" /> Share, then{' '}
              <span className="font-medium text-foreground">Add to Home Screen</span>.
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss"
          className="-mr-1 -mt-1 rounded-full p-1.5 text-muted-foreground transition-colors active:text-foreground"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  )
}

/** Both installed-app prompts, mounted once at the root. */
export function PwaPrompts() {
  return (
    <>
      <UpdateBanner />
      <InstallPrompt />
    </>
  )
}
