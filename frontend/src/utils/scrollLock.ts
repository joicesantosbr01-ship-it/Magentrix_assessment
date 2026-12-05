/**
 * Stops the page behind a modal from scrolling. Modals stack (a confirm dialog opened from the ticket
 * panel), so the lock is counted: the page scrolls again only when the last modal lets go.
 */
let holders = 0
let previous = ''

/** Locks page scrolling; call the returned function once to let go. */
export function lockScroll(): () => void {
  if (holders === 0) {
    previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
  }
  holders++
  let released = false
  return () => {
    if (released) return
    released = true
    holders--
    if (holders === 0) document.body.style.overflow = previous
  }
}
