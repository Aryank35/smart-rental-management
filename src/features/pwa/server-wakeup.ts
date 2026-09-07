import { create } from 'zustand'
import { api } from '@/lib/api-client'

type Phase = 'idle' | 'connecting' | 'ready' | 'failed'

interface WakeupState {
  phase: Phase
  /** What to tell the user right now, in plain words. */
  message: string
  attempt: number
}

/**
 * Whether the API is answering yet, and what to say while it is not.
 *
 * This lives in a store rather than a hook's state because the warm-up has to
 * outlive the screen that started it: a signed-out visitor is sent to the login
 * form straight away, and the server should carry on waking up while they type
 * rather than have its request aborted the moment the route unmounts.
 */
export const useWakeupStore = create<WakeupState>(() => ({
  phase: 'idle',
  message: 'Connecting to the server…',
  attempt: 0,
}))

const set = useWakeupStore.setState

/**
 * How long each attempt is given before it is considered stuck.
 *
 * The API runs on a free tier that suspends after a quiet spell, and a cold
 * start is tens of seconds — a request during one is held open, not refused, so
 * the timeout has to be generous or it would abandon a boot that was about to
 * succeed.
 */
const ATTEMPT_TIMEOUT_MS = 30_000
const MAX_ATTEMPTS = 2

/** Escalating honesty: silence is what makes a slow start feel broken. */
const MESSAGES: [delayMs: number, text: string][] = [
  [0, 'Connecting to the server…'],
  [4_000, 'Waking the server up. This can take a moment after a quiet spell.'],
  [15_000, 'Still waking — nearly there. Thanks for your patience.'],
]

let inFlight: Promise<boolean> | null = null
let timers: number[] = []

function clearTimers() {
  timers.forEach(clearTimeout)
  timers = []
}

async function ping() {
  const controller = new AbortController()
  const abort = window.setTimeout(() => controller.abort(), ATTEMPT_TIMEOUT_MS)
  try {
    await api.get('/health', { auth: false, signal: controller.signal })
    return true
  } catch {
    return false
  } finally {
    clearTimeout(abort)
  }
}

/**
 * Start waking the API, at most once per page load.
 *
 * Returns whether it answered. Safe to call from anywhere and to call again —
 * later callers join the attempt already running instead of piling on more
 * requests to a server that is, by definition, struggling to answer one.
 */
export function warmServer() {
  if (inFlight) return inFlight

  inFlight = (async () => {
    set({ phase: 'connecting', attempt: 1, message: MESSAGES[0][1] })
    timers = MESSAGES.slice(1).map(([delay, text]) =>
      window.setTimeout(() => set({ message: text }), delay)
    )

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      set({ attempt })
      // A request that fails at once means no network, not a slow server, so
      // the retry waits a beat rather than firing straight back out.
      if (attempt > 1) await new Promise((r) => setTimeout(r, 1_500))
      if (await ping()) {
        clearTimers()
        set({ phase: 'ready', message: '' })
        return true
      }
    }

    clearTimers()
    set({
      phase: 'failed',
      message: 'We cannot reach the server. Check your connection and try again.',
    })
    return false
  })()

  return inFlight
}

/** Throw away the previous verdict and wake the server again, on request. */
export function retryServer() {
  clearTimers()
  inFlight = null
  set({ phase: 'idle', attempt: 0 })
  return warmServer()
}
