import { describe, expect, it, vi } from "vitest"

import { onResume } from "./resume"

function page(visibilityState: DocumentVisibilityState) {
  const doc = Object.assign(new EventTarget(), { visibilityState })
  const win = new EventTarget()
  const callback = vi.fn()
  const stop = onResume(callback, doc, win)
  const pageshow = (persisted: boolean) =>
    win.dispatchEvent(Object.assign(new Event("pageshow"), { persisted }))
  return { doc, win, callback, stop, pageshow }
}

describe("onResume", () => {
  it("runs when the page comes back on screen", () => {
    const { doc, callback } = page("hidden")

    doc.dispatchEvent(new Event("visibilitychange"))
    expect(callback).not.toHaveBeenCalled()

    doc.visibilityState = "visible"
    doc.dispatchEvent(new Event("visibilitychange"))
    expect(callback).toHaveBeenCalledTimes(1)
  })

  it("runs when the browser restores the page from its back/forward cache", () => {
    const { callback, pageshow } = page("visible")

    pageshow(true)
    expect(callback).toHaveBeenCalledTimes(1)
  })

  it("does not run for the first load of the page", () => {
    const { callback, pageshow } = page("visible")

    pageshow(false)
    expect(callback).not.toHaveBeenCalled()
  })

  it("stops when asked", () => {
    const { doc, callback, stop, pageshow } = page("visible")

    stop()
    doc.dispatchEvent(new Event("visibilitychange"))
    pageshow(true)
    expect(callback).not.toHaveBeenCalled()
  })
})
