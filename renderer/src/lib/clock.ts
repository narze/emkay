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

export type ClockSync = {
  /** Milliseconds to add to the device clock. 0 until there is an answer. */
  offset: () => number
  /** The offset is an answer of the host for the device clock as it is now. */
  synced: () => boolean
  /** Asks for the offset, unless there is an answer or a request in progress. */
  sync: () => Promise<void>
  /** Forgets that there is an answer, because the device clock can be different now. */
  invalidate: () => void
}

/**
 * Keeps the clock offset that `ask` gives. A request that fails changes
 * nothing, so the page can call `sync` again and again until one succeeds.
 * `onChange` runs when the offset becomes different, and `onSynced` when
 * `synced` does.
 */
export function clockSync(
  ask: () => Promise<number | null>,
  onChange: () => void,
  onSynced: (synced: boolean) => void = () => {},
): ClockSync {
  let offset = 0
  let synced = false
  let pending = false
  // Goes up when the page was away. An answer to a request from before that
  // compares two different device clocks, so it is dropped.
  let generation = 0

  return {
    offset: () => offset,
    synced: () => synced,

    async sync() {
      if (synced || pending) return

      const asked = generation
      pending = true
      const answer = await ask()
      if (asked !== generation) return

      pending = false
      if (answer === null) return

      synced = true
      onSynced(true)
      if (answer === offset) return

      offset = answer
      onChange()
    },

    invalidate() {
      generation += 1
      pending = false
      if (!synced) return

      synced = false
      onSynced(false)
    },
  }
}
