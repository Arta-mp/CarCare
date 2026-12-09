/**
 * Page scroll is locked while any sheet is mounted. Sheets overlap during
 * hand-offs (one exits while the next enters), so the lock is counted: saving
 * and restoring the previous overflow per sheet would restore "hidden" when
 * the later sheet closes and leave the page stuck.
 */
let scrollLocks = 0
/** Locks page scroll; returns a release function that is safe to call twice */
export function lockScroll(): () => void {
  scrollLocks++
  document.body.style.overflow = 'hidden'
  let released = false
  return () => {
    if (released) return
    released = true
    scrollLocks = Math.max(0, scrollLocks - 1)
    if (scrollLocks === 0) document.body.style.overflow = ''
  }
}
