/**
 * Hands the start-up screen over from index.html to React.
 *
 * The HTML boot screen paints before the bundle arrives; React's <BootScreen />
 * looks identical. Once React has rendered, the HTML one fades out and is
 * removed — its own escalating-status timers cancelled first, or they would
 * keep rewriting a node nobody can see.
 */
export function dismissHtmlBoot() {
  const timers = (window as { __bootTimers?: number[] }).__bootTimers
  if (timers) timers.forEach(clearTimeout)

  const el = document.getElementById('boot')
  if (!el) return

  el.dataset.done = 'true'
  // Matches the 0.32s opacity transition on .boot-screen. Removed rather than
  // left hidden so it can never trap a tap.
  window.setTimeout(() => el.remove(), 400)
}
