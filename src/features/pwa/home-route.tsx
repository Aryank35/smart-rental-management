import { Navigate } from 'react-router-dom'
import { LandingPage } from '@/pages/landing/home'

/** True when the page is running as an installed app rather than in a tab. */
export function isInstalledApp() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    // iOS predates display-mode and reports it here instead.
    (window.navigator as { standalone?: boolean }).standalone === true
  )
}

/**
 * What "/" means depends on how it was opened.
 *
 * In a browser tab it is the marketing site — the front door for prospective
 * owners. Opened from a home-screen icon it is not: nobody installs an app to
 * read its sales pitch, so it defers to the launcher and lands on the
 * dashboard. This also rescues shortcuts installed before the manifest pointed
 * `start_url` at /launch, which would otherwise open on the marketing page
 * forever.
 */
export function HomeRoute() {
  if (isInstalledApp()) return <Navigate to="/launch" replace />
  return <LandingPage />
}
