/**
 * Which class somebody graduated with, and whether that is recent enough
 * for the reduced tier.
 *
 * Three fields can carry the year and they disagree in shape:
 * `classYearEstimate` is a string ("2004"), `classLabel` is how Penn writes
 * it ("C'04", "W'88", "EAS'86", "NUR'02"), and `rosterEndYear` is a number
 * that is the last season played rather than a graduation year, so it is
 * the last resort.
 *
 * A person can hold memberships in more than one program now that women's
 * golf is live, so every membership is considered and the most recent year
 * wins.
 */

import type { Store } from '@/lib/store/types'

/** How many years out still counts as a recent graduate. */
export const RECENT_YEARS = 5

/**
 * Two digits to a four-digit year.
 *
 * A plain "20xx if <= this year" pivot would read a current player's C'29
 * as 1929. The pivot sits five years ahead of today so the classes still on
 * the roster land in this century, while '32 still reads as 1932, which the
 * book really does contain.
 */
function expandTwoDigitYear(two: number, now: number): number {
  const pivot = (now + RECENT_YEARS) % 100
  return two <= pivot ? 2000 + two : 1900 + two
}

/** The graduation year on one membership, or null when none is readable. */
export function classYearFromFields(
  fields: {
    classYearEstimate?: string
    classLabel?: string
    rosterEndYear?: number
  },
  now = new Date().getFullYear(),
): number | null {
  const estimate = (fields.classYearEstimate ?? '').match(/\b(19|20)\d{2}\b/)
  if (estimate) return Number(estimate[0])

  // "C'04", "W'88", "EAS'86". The apostrophe may be straight or curly.
  const label = (fields.classLabel ?? '').match(/['‘’](\d{2})\b/)
  if (label) return expandTwoDigitYear(Number(label[1]), now)

  // A four-digit year written into the label without an apostrophe.
  const bare = (fields.classLabel ?? '').match(/\b(19|20)\d{2}\b/)
  if (bare) return Number(bare[0])

  if (typeof fields.rosterEndYear === 'number' && fields.rosterEndYear > 1900) {
    return fields.rosterEndYear
  }
  return null
}

/** The most recent class year across every program this person played for. */
export function classYearForPerson(
  store: Pick<Store, 'teamMemberships'>,
  personId: string,
  now = new Date().getFullYear(),
): number | null {
  let best: number | null = null
  for (const m of store.teamMemberships) {
    if (m.personId !== personId) continue
    const year = classYearFromFields(m, now)
    if (year !== null && (best === null || year > best)) best = year
  }
  return best
}

/**
 * Whether the reduced tier is theirs to buy.
 *
 * Deliberately open when no year can be read. Thin data in the book is the
 * Clubhouse's gap, not the alum's, and the cost of being wrong is that
 * somebody pays the lower price. Being wrong the other way means telling a
 * real recent graduate that they do not qualify for the tier built for
 * them, which is the worse failure.
 */
export function isRecentGradYear(
  classYear: number | null,
  now = new Date().getFullYear(),
): boolean {
  if (classYear === null) return true
  return classYear >= now - RECENT_YEARS
}
