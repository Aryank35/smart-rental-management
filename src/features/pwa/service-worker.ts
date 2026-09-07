import { create } from 'zustand'

interface SwState {
  /** A newer build is downloaded and waiting for the user's go-ahead. */
  updateReady: boolean
}

export const useSwStore = create<SwState>(() => ({ updateReady: false }))

let waiting: ServiceWorker | null = null
let reloading = false

/**
 * Register the service worker that makes the installed app open instantly.
 *
 * Skipped in development, where a cache sitting in front of the dev server
 * fights hot reload and produces bugs that only exist on the developer's
 * machine.
 */
export function registerServiceWorker() {
  if (import.meta.env.DEV) return
  if (!('serviceWorker' in navigator)) return

  // Captured before registering: on a very first install the worker claims the
  // page and fires controllerchange, which must not be mistaken for an update
  // and answered with a reload the user did not ask for.
  const hadController = Boolean(navigator.serviceWorker.controller)

  window.addEventListener('load', () => {
    navigator.serviceWorker
      // The query string is the version marker — see __BUILD_ID__ in
      // vite.config.ts. Scope comes from the path, so it stays '/'.
      .register(`/sw.js?v=${__BUILD_ID__}`)
      .then((registration) => {
        // Already waiting from a previous visit.
        if (registration.waiting && navigator.serviceWorker.controller) {
          waiting = registration.waiting
          useSwStore.setState({ updateReady: true })
        }

        registration.addEventListener('updatefound', () => {
          const installing = registration.installing
          if (!installing) return
          installing.addEventListener('statechange', () => {
            // No controller means this is the first install, not an update —
            // there is nothing for the user to decide about.
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              waiting = registration.waiting ?? installing
              useSwStore.setState({ updateReady: true })
            }
          })
        })
      })
      .catch(() => {
        // An unavailable service worker costs speed, never correctness: the app
        // simply loads from the network as it did before.
      })

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading) return
      reloading = true
      window.location.reload()
    })
  })
}

/** Swap in the waiting build. Called only from the user's own tap. */
export function applyUpdate() {
  if (!waiting) {
    window.location.reload()
    return
  }
  waiting.postMessage('SKIP_WAITING')
}
