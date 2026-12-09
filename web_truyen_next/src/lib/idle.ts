/**
 * Run a non-critical background task when the browser main thread is idle,
 * so initial story text paint and scrolling are never blocked.
 */
export function runWhenIdle(fn: () => void, timeoutMs = 1500): () => void {
  if (typeof window === 'undefined') return () => {};

  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };

  if (typeof win.requestIdleCallback === 'function') {
    const id = win.requestIdleCallback(fn, { timeout: timeoutMs });
    return () => win.cancelIdleCallback?.(id);
  }

  const timer = window.setTimeout(fn, Math.min(timeoutMs, 350));
  return () => window.clearTimeout(timer);
}
