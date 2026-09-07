import { useEffect } from 'react'
import { Navigate } from 'react-router-dom'
import { homePathForRole, useAuthStore } from '@/stores/auth-store'
import { BootScreen } from './boot-screen'
import { retryServer, useWakeupStore, warmServer } from './server-wakeup'

/**
 * Where the installed app opens: the manifest's `start_url`.
 *
 * Tapping the home-screen icon should land on the dashboard, not on the
 * marketing site and not on a login form the user signed into weeks ago. The
 * session is already in localStorage, so the destination is known on the first
 * render; what this screen buys is the wait for the API.
 *
 * A signed-out visitor is not made to wait — the login form is useful
 * immediately, and the server warms up in the background while they type. A
 * signed-in one waits behind the branded boot screen, because a dashboard full
 * of empty skeletons explains nothing, and it is a shorter wait than it looks:
 * every screen after this one finds the server already awake.
 */
export function LaunchPage() {
  const { user, isAuthenticated } = useAuthStore()
  const phase = useWakeupStore((s) => s.phase)
  const message = useWakeupStore((s) => s.message)

  useEffect(() => {
    void warmServer()
  }, [])

  const destination = !isAuthenticated || !user
    ? '/login'
    : user.profileComplete
      ? homePathForRole(user.role)
      : '/profile-setup'

  // Signed out: go now. Signed in: go as soon as the server answers. If it
  // never does, hold here with the reason and a retry — there is no offline
  // copy of the data, so letting the user through would only trade one clear
  // message for an error on every card of the dashboard.
  const waiting = isAuthenticated && !!user && phase !== 'ready'

  if (!waiting) return <Navigate to={destination} replace />

  return <BootScreen status={message} onRetry={phase === 'failed' ? retryServer : undefined} />
}
