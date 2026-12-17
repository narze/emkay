import { describe, expect, it, vi } from "vitest"

import { clockOffset, fetchClockOffset } from "./clock"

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
