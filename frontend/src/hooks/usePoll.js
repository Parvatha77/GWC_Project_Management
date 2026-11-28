import { useEffect, useRef } from 'react'

/** Calls `fn` every `interval` ms while `enabled`. `fn` may return true to stop. Never blocks the UI. */
export function usePoll(fn, { interval = 5000, enabled = true } = {}) {
  const ref = useRef(fn)
  ref.current = fn
  useEffect(() => {
    if (!enabled) return undefined
    let stopped = false
    const id = setInterval(async () => {
      if (stopped) return
      try {
        if ((await ref.current()) === true) { stopped = true; clearInterval(id) }
      } catch { /* keep polling */ }
    }, interval)
    return () => { stopped = true; clearInterval(id) }
  }, [enabled, interval])
}
