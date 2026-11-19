/**
 * Guard rails for the Member Book, to be run before AND after any import.
 *
 * The registry is now four sources merged into one list: the men's book
 * (an all-time letter-winner PDF import), the women's book (built only
 * from rosters Penn Athletics publishes), historical-additions (people
 * Penn never published, from recollection) and coaching-staff. Melissa
 * Maurer is collecting the women's pre-2004 names, which means the next
 * change to this data comes from outside the repo.
 *
 * Everything asserted here is something that, if it broke, would break
 * quietly: a duplicate id silently shadowing a card, a URL that stops
 * resolving, somebody gaining a varsity letter they never won, a men's
 * entry altered by a women's import. None of it would fail a build.
 *
 *   npx tsx scripts/test-member-book-integrity.ts
 */

import { memberBookMens, memberBookWomens, memberBookEntries } from '../src/lib/member-book/data'
import { historicalAdditions, isHistoricalAddition } from '../src/lib/member-book/historical-additions'
import { coachingStaff } from '../src/lib/member-book/coaching-staff'
import {
  honorsForMember,
  unplacedHonors,
  ambiguousHonors,
  honoredCardCount,
} from '../src/lib/member-book/member-honors'
import { allCommittedMemorials, resolveMemorial } from '../src/lib/member-book/in-memoriam'
import { PENN_NAME_TO_CARD } from '../src/lib/member-book/penn-name-match'
import {
  getCaptaincies,
  getStaticCaptaincy,
  unmatchedCaptains,
  ambiguousCaptains,
  formatCaptainSeasons,
} from '../src/lib/member-book/team-captains'
import {
  PENN_CAPTAINS,
  PENN_CAPTAIN_NAMES,
  CAPTAIN_NAME_TO_CARD,
} from '../src/lib/member-book/penn-captains'
import {
  isPublicMember,
  getMemberProgram,
  getMemberStartYear,
  getMemberEndYear,
} from '../src/lib/member-book/helpers'

let failures = 0
const ok = (label: string, cond: boolean, detail = '') => {
  if (!cond) failures++
  console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${label}${detail ? '  ' + detail : ''}`)
}

console.log('\nSource counts')
ok(
  "men's book matches its own declared count",
  memberBookMens.members.length === memberBookMens.counts.membersTotal,
  `${memberBookMens.members.length} vs ${memberBookMens.counts.membersTotal}`,
)
ok(
  "women's book matches its own declared count",
  memberBookWomens.members.length === memberBookWomens.counts.membersTotal,
  `${memberBookWomens.members.length} vs ${memberBookWomens.counts.membersTotal}`,
)
ok(
  'merged list is the sum of its sources',
  memberBookEntries.length ===
    memberBookMens.members.length +
      memberBookWomens.members.length +
      historicalAdditions.length +
      coachingStaff.length,
  String(memberBookEntries.length),
)

console.log('\nIdentity')
const ids = memberBookEntries.map(e => e.id)
const dupes = ids.filter((id, i) => ids.indexOf(id) !== i)
ok('no duplicate ids across the four sources', dupes.length === 0, dupes.join(', '))
ok(
  'every entry has a usable id and name',
  memberBookEntries.every(e => !!e.id?.trim() && !!e.displayName?.trim()),
)
ok(
  'ids are url-safe, so every card link resolves',
  memberBookEntries.every(e => /^[a-z0-9-]+$/.test(e.id)),
  memberBookEntries.filter(e => !/^[a-z0-9-]+$/.test(e.id)).map(e => e.id).join(', '),
)

console.log('\nProgram separation')
ok(
  "every men's book entry still reads as men's",
  memberBookMens.members.every(e => getMemberProgram(e) === 'mens'),
)
ok(
  "every women's book entry still reads as women's",
  memberBookWomens.members.every(e => getMemberProgram(e) === 'womens'),
)
ok(
  'every entry resolves to exactly one known program',
  memberBookEntries.every(e => ['mens', 'womens'].includes(getMemberProgram(e))),
)

console.log('\nLetters are never invented')
ok(
  'no historical addition claims a varsity letter',
  historicalAdditions.every(e => !e.letterWinner.isLetterWinner && e.letterWinner.count === 0),
)
ok(
  'no coach claims a varsity letter',
  coachingStaff.every(e => !e.letterWinner.isLetterWinner && e.letterWinner.count === 0),
)
ok(
  'anyone marked a letter winner has at least one letter year',
  memberBookEntries.every(e => !e.letterWinner.isLetterWinner || e.letterWinner.years.length > 0),
)
ok(
  "no women's entry claims a letter, since Penn publishes no women's letter record",
  memberBookEntries
    .filter(e => getMemberProgram(e) === 'womens')
    .every(e => !e.letterWinner.isLetterWinner),
)

console.log('\nProvenance')
ok(
  'every recollection-sourced card says who remembered it',
  historicalAdditions.every(e => e.sources.primary.toLowerCase().includes('recollection')),
)
ok(
  'historical additions are flagged as such',
  historicalAdditions.every(isHistoricalAddition),
)
ok(
  'no card from outside the two books pretends to be a Penn roster record',
  [...historicalAdditions, ...coachingStaff].every(
    e => !e.review.hasVerifiedRosterArchiveRecord && !e.review.hasAllTimeLetterWinnerRecord,
  ),
)

console.log('\nSpans')
const inverted = memberBookEntries.filter(e => {
  const s = getMemberStartYear(e)
  const en = getMemberEndYear(e)
  return s != null && en != null && s > en
})
ok('no span ends before it starts', inverted.length === 0, inverted.map(e => e.id).join(', '))
const thisYear = new Date().getFullYear()
const future = memberBookEntries.filter(e => {
  const en = getMemberEndYear(e)
  return en != null && en > thisYear + 5
})
ok('no span runs implausibly into the future', future.length === 0, future.map(e => e.id).join(', '))

console.log('\nKnown people, so a reshuffle cannot go unnoticed')
const find = (id: string) => memberBookEntries.find(e => e.id === id)
const spanOf = (id: string) => {
  const e = find(id)
  return e ? `${getMemberStartYear(e)}-${getMemberEndYear(e)}` : 'MISSING'
}
ok('Richard G. Steingraber, 1972-1976', spanOf('richard-g-steingraber') === '1972-1976', spanOf('richard-g-steingraber'))
ok('Peyton Wallace, 1999-2003 (he told us)', spanOf('peyton-wallace') === '1999-2003', spanOf('peyton-wallace'))
ok('Melissa Aylor is in and is women’s', getMemberProgram(find('w-melissa-aylor')!) === 'womens')
ok('David Posnick has a card', !!find('club-david-posnick'))
ok('Mark Anderson is a public coach', find('w-mark-anderson')?.role === 'coach' && isPublicMember(find('w-mark-anderson')!))

console.log('\nTeam captaincies')
// Penn's published lists are transcribed verbatim and then matched to
// cards. Both halves can break silently: a transcription can gain a
// duplicate year, and a card-id rename can detach a captaincy from the
// person it belongs to. Neither would fail a build.
const capYears = PENN_CAPTAINS.map(s2 => `${s2.program}:${s2.year}`)
ok('no season appears twice in a Penn list', new Set(capYears).size === capYears.length)
ok(
  'Penn captain years are plausible seasons',
  PENN_CAPTAINS.every(s2 => s2.year >= 1900 && s2.year <= new Date().getFullYear() + 1),
)
const captaincies = getCaptaincies()
ok('Penn\u2019s lists match at least 120 cards', captaincies.length >= 120, String(captaincies.length))
ok(
  'every matched captaincy points at a card that exists',
  captaincies.every(c => !!find(c.memberId)),
  captaincies.filter(c => !find(c.memberId)).map(c => c.memberId).join(', '),
)
ok(
  'no captaincy sits on a card nobody can see',
  captaincies.every(c => isPublicMember(find(c.memberId)!)),
)
ok(
  'captaincy program matches the card',
  captaincies.every(c => getMemberProgram(find(c.memberId)!) === c.program),
  captaincies.filter(c => getMemberProgram(find(c.memberId)!) !== c.program).map(c => c.memberId).join(', '),
)
ok(
  'a captaincy with no year keeps its explanation',
  captaincies.every(c => c.years.length > 0 || !!c.uncertain),
)
ok('every captaincy says who stands behind it', captaincies.every(c => c.source.trim().length > 0))
// The matcher is allowed to fail to find somebody; it is never allowed to
// pick between two people. An ambiguous row would attach one member's
// history to another, which is the one mistake this book cannot make.
ok('the matcher never guessed between two cards', ambiguousCaptains().length === 0,
  ambiguousCaptains().map(a => `${a.cap.name} -> ${a.ids.join('|')}`).join('; '))
// Every explicit binding must still resolve. A card-id rename would
// otherwise drop a captaincy with no sign that it had gone.
const deadBindings = Object.entries(CAPTAIN_NAME_TO_CARD).filter(([, id]) => !find(id))
ok('every explicit name-to-card binding resolves', deadBindings.length === 0,
  deadBindings.map(([k, v]) => `${k} -> ${v}`).join(', '))
const boundButUnmatched = Object.keys(CAPTAIN_NAME_TO_CARD).filter(k =>
  unmatchedCaptains().some(u => `${u.program}:${u.name}` === k),
)
ok('no explicit binding is being ignored', boundButUnmatched.length === 0, boundButUnmatched.join(', '))
ok(
  'every printed captain is matched or reported, never dropped',
  PENN_CAPTAIN_NAMES.length ===
    unmatchedCaptains().length +
      captaincies.reduce((n, c) => n + (c.source.startsWith('Penn') ? c.years.length : 0), 0),
)
// Every woman Penn names has a card. That was true on 2026-11-15 and it is
// worth knowing the day it stops being true.
ok(
  'no women\u2019s captain is missing a card',
  unmatchedCaptains().filter(u => u.program === 'womens').length === 0,
  unmatchedCaptains().filter(u => u.program === 'womens').map(u => `${u.year} ${u.name}`).join(', '),
)
// Named people, so a reshuffle cannot go unnoticed. Melissa reconstructed
// her five from memory and Penn's document agrees with all five; Rick
// Steingraber's card name differs from Penn's printed name, so he only
// matches through an explicit binding.
ok(
  "Melissa Aylor captained 2003-04 and 2004-05",
  formatCaptainSeasons(getStaticCaptaincy('w-melissa-aylor')?.years ?? []) === '2003-04 and 2004-05',
)
ok(
  'Rick Steingraber co-captained 1975-76',
  formatCaptainSeasons(getStaticCaptaincy('richard-g-steingraber')?.years ?? []) === '1975-76' &&
    getStaticCaptaincy('richard-g-steingraber')?.shared === true,
)
ok(
  "James M. O\u2019Leary captained 1976-77",
  formatCaptainSeasons(getStaticCaptaincy('james-m-o-leary')?.years ?? []) === '1976-77',
)
ok(
  'Stacy Kress Politziner captained two seasons',
  (getStaticCaptaincy('w-stacy-kress-politziner')?.years ?? []).length === 2,
)

console.log('\nIndividual honours, joined to cards')
// Both record books are joined to cards by name, program and year. The
// join can break silently in two directions: a card-id rename drops an
// honour, and a loosened matcher attaches one man's award to another.
const honoredCards = honoredCardCount()
ok('both books reach at least 55 cards', honoredCards >= 55, String(honoredCards))
ok(
  'the matcher never guessed between two cards',
  ambiguousHonors().length === 0,
  ambiguousHonors().map(a => `${a.honor.name} ${a.honor.year} -> ${a.ids.join('|')}`).join('; '),
)
// Two honourees genuinely have no card: Julian Jordan, All-Ivy 1992 and
// captain 1992-93, and Bob Heintz, Ivy Coach of the Year 2015, a former
// head coach the book has no card for. If this number grows, a join broke.
ok('at most two honours are unplaced', unplacedHonors().length <= 2,
  unplacedHonors().map(u => `${u.year} ${u.name}`).join(', '))
ok(
  'every explicit name-to-card binding resolves',
  Object.values(PENN_NAME_TO_CARD).every(id => !!find(id)),
  Object.entries(PENN_NAME_TO_CARD).filter(([, id]) => !find(id)).map(([k, v]) => `${k} -> ${v}`).join(', '),
)
// Named people. Ryan Chang had to point out his own award; Tom Wecal's
// three straight All-America honourable mentions are the longest such run
// Penn records; Burt McHugh only reaches his through an explicit binding
// because his club-era card has no years at all.
ok('Ryan Chang carries his 2026 All-America Scholar award',
  honorsForMember('ryan-chang').some(h => h.year === 2026 && /All-America Scholar/.test(h.honor)))
ok('Tom Wecal carries six honours including three All-America',
  honorsForMember('thomas-e-wecal').length === 6 &&
    honorsForMember('thomas-e-wecal').filter(h => /All-America/.test(h.honor)).length === 3)
ok('Burt McHugh carries the two All-Ivy seasons Penn prints',
  honorsForMember('club-burt-mchugh').length === 2)
ok('Melissa Aylor carries her 2005 All-Ivy',
  honorsForMember('w-melissa-aylor').some(h => h.year === 2005))
ok('a card with no honours returns an empty list',
  honorsForMember('club-david-posnick').length === 0)


console.log('\nIn memoriam')
// A memorial is the one page here that can hurt somebody if it is wrong,
// and the two ways it goes wrong are both silent: it attaches to the wrong
// card, or it cannot be taken down. Everything below is one of those.
const memorials = allCommittedMemorials()
ok(
  'every memorial belongs to a card in the book',
  memorials.every(m => !!find(m.memberId)),
  memorials.filter(m => !find(m.memberId)).map(m => m.memberId).join(', '),
)
ok(
  'every memorial belongs to a card the public can see',
  memorials.every(m => {
    const card = find(m.memberId)
    return !!card && isPublicMember(card)
  }),
)
ok(
  'no card carries two memorials',
  new Set(memorials.map(m => m.memberId)).size === memorials.length,
)
ok(
  'every memorial says where it came from',
  memorials.every(m => m.sources.length > 0),
  memorials.filter(m => m.sources.length === 0).map(m => m.memberId).join(', '),
)
ok(
  'every memorial has a year, and it is a year that has happened',
  memorials.every(
    m => m.diedYear >= 1900 && m.diedYear <= new Date().getFullYear(),
  ),
  memorials.filter(m => !(m.diedYear >= 1900 && m.diedYear <= new Date().getFullYear()))
    .map(m => `${m.memberId} ${m.diedYear}`).join(', '),
)
ok(
  'nobody died before they played',
  memorials.every(m => {
    const card = find(m.memberId)
    const start = card ? getMemberStartYear(card) : null
    return start === null || m.diedYear >= start
  }),
  memorials.filter(m => {
    const card = find(m.memberId)
    const start = card ? getMemberStartYear(card) : null
    return start !== null && m.diedYear < start
  }).map(m => m.memberId).join(', '),
)
ok(
  'every memorial carries the program of its own card',
  memorials.every(m => {
    const card = find(m.memberId)
    return !!card && getMemberProgram(card) === m.program
  }),
)
ok(
  'the memorial Penn golf has so far is a draft, not a published page',
  memorials.every(m => m.status === 'draft'),
  memorials.filter(m => m.status === 'published').map(m => m.memberId).join(', '),
)
ok(
  'Don DeAngelis is remembered, with the identity question on the page',
  (() => {
    const don = memorials.find(m => m.memberId === 'donald-p-deangelis')
    return (
      !!don &&
      don.diedYear === 2022 &&
      don.life.length >= 3 &&
      (don.achievements?.length ?? 0) >= 8 &&
      (don.memories?.length ?? 0) === 2 &&
      !!don.uncertain &&
      don.sources.length === 3
    )
  })(),
)

// The resolver is the whole safety mechanism. A draft must not publish
// itself; a submission must not publish itself; and a memorial that is
// live for the wrong person must come down in one press.
const DON = 'donald-p-deangelis'
ok(
  'a draft publishes nothing on its own',
  resolveMemorial(DON, 'mens', null) === null,
)
ok(
  'a pending submission publishes nothing',
  resolveMemorial(DON, 'mens', new Map([[DON, { status: 'pending' as const }]])) === null,
)
ok(
  'approving a draft publishes the written text, not an empty page',
  (() => {
    const out = resolveMemorial(
      DON,
      'mens',
      new Map([[DON, { status: 'approved' as const, setByEmail: 'founder@example.com' }]]),
    )
    return (
      !!out &&
      out.status === 'published' &&
      out.diedYear === 2022 &&
      out.life.length >= 3 &&
      out.sources.length === 3
    )
  })(),
)
ok(
  'declining takes a memorial down, whatever the code says',
  resolveMemorial(DON, 'mens', new Map([[DON, { status: 'declined' as const }]])) === null,
)
ok(
  'an approved memorial for a card with no committed text still credits a source',
  (() => {
    const card = memberBookEntries.find(
      e => isPublicMember(e) && e.id !== DON && getMemberProgram(e) === 'mens',
    )
    if (!card) return false
    const out = resolveMemorial(
      card.id,
      'mens',
      new Map([
        [
          card.id,
          {
            status: 'approved' as const,
            diedYear: 2019,
            life: ['A few lines somebody who knew him wrote.'],
            contributedBy: 'A teammate',
          },
        ],
      ]),
    )
    return !!out && out.sources.length === 1 && /A teammate/.test(out.sources[0].label)
  })(),
)
console.log(
  failures ? `\n${failures} FAILED\n` : `\nAll integrity checks passed (${memberBookEntries.length} cards)\n`,
)
process.exit(failures ? 1 : 0)
