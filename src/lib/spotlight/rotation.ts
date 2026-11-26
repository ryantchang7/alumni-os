/**
 * How long a spotlight stays "this week's".
 *
 * The page says "Every week we feature someone" and the card says "This
 * week's spotlight", but nothing ever expired one: the newest row in the
 * store was the current spotlight forever. One alum sat in that slot for
 * over three weeks, which reads to every member as a site nobody is
 * minding — the same failure the Scotland banner had before it went past
 * tense.
 *
 * So a spotlight runs for a fixed window and then retires into the past
 * list. It is never deleted: the write-up stays on /spotlight under "Past
 * spotlights", which is the point of having featured them.
 *
 * Ten days, not seven. A spotlight posted on a Tuesday and replaced the
 * following Monday should not blink out in between; the window has to
 * forgive a few days of slack or it creates the empty slot it is meant to
 * prevent. Past ten days it is not "this week" by any reading.
 */
export const SPOTLIGHT_RUN_DAYS = 10

const DAY_MS = 24 * 60 * 60 * 1000

/** Is this spotlight still inside its run? Unparseable dates stay current. */
export function spotlightIsCurrent(featuredAt: string, now = Date.now()): boolean {
  const t = Date.parse(featuredAt)
  // An unreadable timestamp is not a reason to hide something a captain
  // deliberately published. Fail toward showing it.
  if (Number.isNaN(t)) return true
  return now - t <= SPOTLIGHT_RUN_DAYS * DAY_MS
}

/** Days since it was featured, for "it has been N days" copy. Null if unreadable. */
export function spotlightAgeDays(featuredAt: string, now = Date.now()): number | null {
  const t = Date.parse(featuredAt)
  if (Number.isNaN(t)) return null
  return Math.max(0, Math.floor((now - t) / DAY_MS))
}

/**
 * Split a newest-first list into the one that is live and the rest.
 *
 * When the newest has aged out there is no current spotlight at all and it
 * joins the past list, rather than the next-newest being promoted — an
 * older write-up is not this week's story either.
 */
export function splitSpotlights<T extends { featuredAt: string }>(
  newestFirst: T[],
  now = Date.now(),
): { current: T | null; past: T[] } {
  const head = newestFirst[0]
  if (head && spotlightIsCurrent(head.featuredAt, now)) {
    return { current: head, past: newestFirst.slice(1) }
  }
  return { current: null, past: newestFirst }
}
