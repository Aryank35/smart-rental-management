import { useEffect } from 'react'
import { RouterProvider } from 'react-router-dom'
import { AppProviders } from '@/providers/app-providers'
import { PwaPrompts } from '@/features/pwa/pwa-prompts'
import { dismissHtmlBoot } from '@/features/pwa/html-boot'
import { registerServiceWorker } from '@/features/pwa/service-worker'
import { router } from '@/router'

// Outside the component: registering once per page load, not once per mount.
registerServiceWorker()

export default function App() {
  // The plain-HTML boot screen has been holding the frame since before this
  // bundle existed. Now that React has painted, hand it over.
  useEffect(dismissHtmlBoot, [])

  return (
    <AppProviders>
      <RouterProvider router={router} />
      <PwaPrompts />
    </AppProviders>
  )
}
