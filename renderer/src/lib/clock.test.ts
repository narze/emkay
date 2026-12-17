import { describe, expect, it, vi } from "vitest"

import { clockOffset, clockSync, fetchClockOffset } from "./clock"

const header = "Thu, 17 Dec 2026 15:04:22 GMT"
// The header drops the milliseconds, so the middle of that second is the best estimate.
const serverTime = Date.parse(header) + 500

describe("clockOffset", () => {
  it("leaves a correct device clock alone", () => {
    expect(clockOffset(header, serverTime - 100, serverTime + 100)).toBe(0)
  })

  it("ignores a difference that the one-second header can cause", () => {
    expect(clockOffset(header, serverTime + 900, serverTime + 1_100)).toBe(0)
  })

  it("corrects a device clock that is 10 minutes slow", () => {
    const device = serverTime - 600_000
    expect(clockOffset(header, device - 100, device + 100)).toBe(600_000)
  })

  it("corrects a device clock that is 2 hours fast", () => {
    const device = serverTime + 7_200_000
    expect(clockOffset(header, device - 100, device + 100)).toBe(-7_200_000)
  })

  it("does not trust a small difference from a slow response", () => {
    // 20 s for the response: the server time can be 10 s to each side.
    const device = serverTime - 8_000
    expect(clockOffset(header, device - 10_000, device + 10_000)).toBe(0)
  })

  it.each([null, "", "not a date"])("has no answer for the header %j", (value) => {
    expect(clockOffset(value, 0, 0)).toBeNull()
  })
})

describe("fetchClockOffset", () => {
  it("reads the Date header of a fresh response", async () => {
    const device = serverTime - 600_000
    const fetchFn = vi.fn(async () => new Response(null, { headers: { Date: header } }))

    expect(await fetchClockOffset("/", fetchFn, () => device)).toBe(600_000)
    expect(fetchFn).toHaveBeenCalledWith("/", { method: "HEAD", cache: "no-store" })
  })

  it("has no answer when the request fails", async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError("offline")
    })

    expect(await fetchClockOffset("/", fetchFn)).toBeNull()
  })
})

describe("clockSync", () => {
  // A time request that the test answers when it wants.
  function setup() {
    const answers: ((offset: number | null) => void)[] = []
    const ask = vi.fn(() => new Promise<number | null>((resolve) => answers.push(resolve)))
    const onChange = vi.fn()
    const onSynced = vi.fn()
    const clock = clockSync(ask, onChange, onSynced)
    const answer = async (offset: number | null) => {
      answers.shift()!(offset)
      await Promise.resolve()
    }
    return { ask, onChange, onSynced, clock, answer }
  }

  it("uses the device clock until there is an answer", () => {
    const { clock } = setup()

    void clock.sync()
    expect(clock.offset()).toBe(0)
  })

  it("applies the answer and tells the page", async () => {
    const { clock, onChange, answer } = setup()

    void clock.sync()
    await answer(600_000)
    expect(clock.offset()).toBe(600_000)
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it("asks again after a request that failed", async () => {
    const { ask, clock, onChange, answer } = setup()

    void clock.sync()
    await answer(null)
    expect(clock.offset()).toBe(0)
    expect(onChange).not.toHaveBeenCalled()

    void clock.sync()
    expect(ask).toHaveBeenCalledTimes(2)
    await answer(600_000)
    expect(clock.offset()).toBe(600_000)
  })

  it("does not ask again when it has an answer", async () => {
    const { ask, clock, answer } = setup()

    void clock.sync()
    await answer(0)
    void clock.sync()
    expect(ask).toHaveBeenCalledTimes(1)
  })

  it("sends one request at a time", () => {
    const { ask, clock } = setup()

    void clock.sync()
    void clock.sync()
    expect(ask).toHaveBeenCalledTimes(1)
  })

  it("does not tell the page when the answer is the same", async () => {
    const { clock, onChange, answer } = setup()

    void clock.sync()
    await answer(0)
    expect(onChange).not.toHaveBeenCalled()
  })

  it("asks again after the page was away, and keeps the offset until the answer", async () => {
    const { ask, clock, answer } = setup()

    void clock.sync()
    await answer(600_000)

    clock.invalidate()
    expect(clock.offset()).toBe(600_000)
    void clock.sync()
    expect(ask).toHaveBeenCalledTimes(2)
    await answer(0)
    expect(clock.offset()).toBe(0)
  })

  it("drops an answer to a request from before the page was away", async () => {
    const { ask, clock, onChange, answer } = setup()

    // The clock can change between the request and its answer, which makes
    // the answer wrong.
    void clock.sync()
    clock.invalidate()
    void clock.sync()
    expect(ask).toHaveBeenCalledTimes(2)

    await answer(-7_200_000)
    expect(clock.offset()).toBe(0)
    expect(onChange).not.toHaveBeenCalled()

    await answer(600_000)
    expect(clock.offset()).toBe(600_000)
  })

  it("says when the server time is loaded", async () => {
    const { clock, onSynced, answer } = setup()

    void clock.sync()
    expect(clock.synced()).toBe(false)

    // A correct device clock gives the offset 0, which is also an answer.
    await answer(0)
    expect(clock.synced()).toBe(true)
    expect(onSynced.mock.calls).toEqual([[true]])
  })

  it("does not say that the server time is loaded after a request that failed", async () => {
    const { clock, onSynced, answer } = setup()

    void clock.sync()
    await answer(null)
    expect(clock.synced()).toBe(false)
    expect(onSynced).not.toHaveBeenCalled()
  })

  it("says that the server time is not loaded after the page was away", async () => {
    const { clock, onSynced, answer } = setup()

    void clock.sync()
    await answer(600_000)
    clock.invalidate()
    expect(clock.synced()).toBe(false)

    void clock.sync()
    await answer(600_000)
    expect(clock.synced()).toBe(true)
    expect(onSynced.mock.calls).toEqual([[true], [false], [true]])
  })

  it("says nothing when the page was away before the first answer", () => {
    const { clock, onSynced } = setup()

    void clock.sync()
    clock.invalidate()
    expect(onSynced).not.toHaveBeenCalled()
  })
})
