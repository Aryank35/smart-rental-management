/**
 * The branded start-up screen, in React.
 *
 * Its markup and class names deliberately mirror the plain-HTML boot screen in
 * index.html and share its stylesheet, so the moment React takes over is
 * invisible: the same gradient, mark and progress bar stay on screen while the
 * app decides where to send the user. See `.boot-screen` in index.html.
 */
export function BootScreen({
  status,
  onRetry,
}: {
  /** What the app is waiting for, in plain words. */
  status?: string
  /** Offered only once waiting has clearly failed. */
  onRetry?: () => void
}) {
  return (
    <div className="boot-screen" role="status" aria-live="polite">
      <div className="mark">
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M9 22V13l7-5 7 5v9h-5v-6h-4v6H9z" fill="currentColor" />
        </svg>
      </div>
      <div className="word">TenantFlow</div>
      <div className="bar">
        <i />
      </div>
      {status ? <p className="status">{status}</p> : <p className="status" />}
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-full bg-white/15 px-4 py-2 text-sm font-medium text-white ring-1 ring-inset ring-white/25 transition-colors active:bg-white/25"
        >
          Try again
        </button>
      ) : null}
    </div>
  )
}
