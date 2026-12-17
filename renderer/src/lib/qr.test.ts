import { afterEach, describe, expect, it } from "vitest"

import { buildQrValue, parseTimestamp, verhoeff } from "./qr"

// Samples captured from GetCustomerCard for card 1126082006025800 (tier_id 3).
const samples: [string, string][] = [
  ["20260902224627", "W|1126082006025800340|20261231|20260902224627"],
  ["20260902224630", "W|1126082006025800301|20261231|20260902224630"],
  ["20260902224832", "W|1126082006025800395|20261231|20260902224832"],
  ["20260902232410", "W|1126082006025800312|20261231|20260902232410"],
  ["20260902232415", "W|1126082006025800356|20261231|20260902232415"],
  ["20260902232419", "W|1126082006025800334|20261231|20260902232419"],
  ["20260902233206", "W|1126082006025800395|20261231|20260902233206"],
]

// The instant of a yyyyMMddHHmmss timestamp in Thailand time (UTC+7).
function toDate(ts: string): Date {
  const [y, mo, d, h, mi, s] = [
    ts.slice(0, 4),
    ts.slice(4, 6),
    ts.slice(6, 8),
    ts.slice(8, 10),
    ts.slice(10, 12),
    ts.slice(12, 14),
  ]
  return new Date(`${y}-${mo}-${d}T${h}:${mi}:${s}+07:00`)
}

// Node reads TZ again when it changes, so a test can stand in for a phone that
// is set to another time zone.
const deviceTimeZone = process.env.TZ
const timeZones = ["Asia/Bangkok", "UTC", "Asia/Tokyo", "America/Los_Angeles"]

afterEach(() => {
  if (deviceTimeZone === undefined) delete process.env.TZ
  else process.env.TZ = deviceTimeZone
})

describe("verhoeff", () => {
  it("computes the standard Verhoeff check digit", () => {
    expect(verhoeff("236")).toBe(3)
    expect(verhoeff("1126082006025800320260902232410")).toBe(1)
  })

  it("rejects non-digit input", () => {
    expect(() => verhoeff("12a")).toThrow()
  })
})

describe("buildQrValue", () => {
  it.each(samples)("matches the API value at %s", (ts, expected) => {
    const value = buildQrValue({
      cardNumber: "1126082006025800",
      tierId: 3,
      expireDate: "2026-12-31",
      at: toDate(ts),
    })
    expect(value).toBe(expected)
  })
})

describe("Thailand time", () => {
  it.each(timeZones)("encodes Thailand time on a device set to %s", (timeZone) => {
    process.env.TZ = timeZone
    const value = buildQrValue({
      cardNumber: "1126082006025800",
      tierId: 3,
      expireDate: "2026-12-31",
      at: new Date("2026-09-02T15:46:27Z"),
    })
    expect(value).toBe("W|1126082006025800340|20261231|20260902224627")
  })

  it.each(timeZones)("reads a timestamp as Thailand time on a device set to %s", (timeZone) => {
    process.env.TZ = timeZone
    expect(parseTimestamp("20260902224627").getTime()).toBe(Date.UTC(2026, 8, 2, 15, 46, 27))
  })
})
