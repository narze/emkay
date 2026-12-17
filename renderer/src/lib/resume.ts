// A phone stops the timers of a page that is in the background or behind the
// lock screen. When the page comes back, it shows what it had before, until
// the next tick of a timer. This tells the page at the moment it comes back.

type Visibility = Pick<Document, "visibilityState"> & EventTarget

/**
 * Calls `callback` each time the page comes back on screen. Returns a
 * function that stops it.
 */
export function onResume(
  callback: () => void,
  doc: Visibility = document,
  win: EventTarget = window,
): () => void {
  const shown = () => {
    if (doc.visibilityState === "visible") callback()
  }
  // The first load of a page also sends pageshow. Only a page that the
  // browser kept and restored is a resume.
  const restored = (event: Event) => {
    if ((event as PageTransitionEvent).persisted) callback()
  }

  doc.addEventListener("visibilitychange", shown)
  win.addEventListener("pageshow", restored)

  return () => {
    doc.removeEventListener("visibilitychange", shown)
    win.removeEventListener("pageshow", restored)
  }
}
