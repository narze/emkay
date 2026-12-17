// The MK server makes the timestamp of a real code. emkay makes it on the
// phone, so a phone with an incorrect clock makes a code that the POS rejects
// as expired. The Date header of a response from the emkay host gives the
// correct time to compare with.

/**
 * Differences up to this are left alone. The Date header has a resolution of
 * one second, and a phone that sets its clock from the network is better.
 */
export const skewTolerance = 5_000

/**
 * Milliseconds to add to the device clock to get the server time: 0 for a
 * clock that is good enough, null when the header gives no answer.
 *
 * `sentAt` and `receivedAt` are device times in milliseconds. The server made
 * the header at some moment between them, so half of the response time is
 * added to the tolerance.
 */
export function clockOffset(
  dateHeader: string | null,
  sentAt: number,
  receivedAt: number,
): number | null {
  const headerTime = dateHeader ? Date.parse(dateHeader) : Number.NaN
  if (Number.isNaN(headerTime)) return null

  // The header drops the milliseconds, so the middle of that second is the
  // best estimate.
  const offset = headerTime + 500 - (sentAt + receivedAt) / 2
  const uncertainty = (receivedAt - sentAt) / 2

  return Math.abs(offset) > skewTolerance + uncertainty ? Math.round(offset) : 0
}

/** The clock offset from a fresh response of `url`, or null if there is none. */
export async function fetchClockOffset(
  url: string,
  fetchFn: typeof fetch = fetch,
  now: () => number = Date.now,
): Promise<number | null> {
  try {
    const sentAt = now()
    const response = await fetchFn(url, { method: "HEAD", cache: "no-store" })
    return clockOffset(response.headers.get("Date"), sentAt, now())
  } catch {
    return null
  }
}
