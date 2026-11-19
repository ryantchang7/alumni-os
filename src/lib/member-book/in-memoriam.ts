/**
 * Penn golfers who have died, remembered by the people who played with them.
 *
 * This exists because Jim O'Leary asked. He captained Penn in 1976-77, has
 * been sending the Clubhouse round to his old teammates, and wrote to ask
 * whether we would want to know about the ones who are gone. The answer a
 * record of a programme has to give is yes, and then it has to have
 * somewhere to put the answer. This is that place.
 *
 * Three rules, and they are the whole design:
 *
 *   1. A memorial NEVER replaces a card. It attaches to one. Donald P.
 *      DeAngelis is still a letter winner with two All-Ivy finishes and
 *      that page keeps working; this adds a chapter to it.
 *   2. Nobody is marked dead without a human approving it. A member can
 *      submit, and a submission sits pending until the founder says yes.
 *      Getting this wrong about a living person is the single worst thing
 *      this site could do, so the default is that nothing shows.
 *   3. Sources are rendered, not hidden. Every memorial carries where it
 *      came from, the same way a captaincy or an honour does.
 *
 * Two layers, strongest first — the same shape as team-captains.ts:
 *
 *   1. A runtime record (store): member submissions and founder approvals.
 *   2. This file: memorials written from a document, reviewed by hand.
 *
 * A committed memorial may be `status: 'draft'`, which means written but
 * not public. A draft renders for the founder only, with a banner, and a
 * store row approving it is what publishes it. That is deliberate: a
 * memorial is the one thing here that should need somebody to press a
 * button, not a deploy.
 */

import type { ProgramId } from '@/lib/teams/programs'
import { memberBookEntries } from './data'
import { getMemberProgram } from './helpers'

export type MemorialStatus = 'published' | 'draft'

/** Where a line came from. A memorial with no source does not ship. */
export interface MemorialSource {
  label: string
  url?: string
  /** Human date, as the source prints it. */
  published?: string
}

/** Something somebody who knew them said, with who said it. */
export interface MemorialMemory {
  text: string
  from: string
  /** Where it was said, when that is itself the attribution. */
  context?: string
}

export interface Memorial {
  /** Member Book card this belongs to. Never a memorial without one. */
  memberId: string
  program: ProgramId
  diedYear: number
  /** "18 January 2022", when the source gives a day. */
  diedOn?: string
  ageAtDeath?: number
  /** The life, in a few short paragraphs. */
  life: readonly string[]
  /** Golf, one line each, Penn first where Penn is known. */
  achievements?: readonly string[]
  memories?: readonly MemorialMemory[]
  /** Who told the Clubhouse. Credited by name, never by address. */
  contributedBy?: string
  photoUrl?: string
  sources: readonly MemorialSource[]
  /** What is NOT established, in plain words. Rendered, never hidden. */
  uncertain?: string
  status: MemorialStatus
}

// ── Committed memorials ────────────────────────────────────────────────

const COMMITTED: Memorial[] = [
  {
    memberId: 'donald-p-deangelis',
    program: 'mens',
    diedYear: 2022,
    diedOn: '18 January 2022',
    ageAtDeath: 70,
    life: [
      'Don DeAngelis grew up in the game. His father, Pete DeAngelis, was a PGA professional and the head professional at Plymouth Country Club, and Don started playing at eleven years old under him, spending his boyhood both practising at the club and working there.',
      'He won the Philadelphia Junior Championship in 1969 and came to Penn, where he won his first varsity letter in 1970-71 and his last in 1973-74, finishing tied for fifth at the Ivy League Championship in both of those seasons. He played the U.S. Amateur in 1972 and again in 1973, while he was still an undergraduate.',
      'He turned professional and was elected to PGA membership in 1978, the same year he played the U.S. Open at Cherry Hills. What followed was a career with almost no parallel for longevity: more than thirty Philadelphia PGA tournament wins, and at least one Section win in six consecutive decades. The last of them came in September 2021, four months before he died, when he won the Super Senior Division of the Philadelphia Senior PGA Professional Championship and shot his age, a 69.',
      'He spent years as vice president and tournament chairman of the Philadelphia PGA Section, and Philadelphia Magazine named him one of the top fifty teaching professionals in the country. Jim O’Leary, who shared the 1973-74 Penn team with him, remembers him as a terrific amateur golfer and an accomplished club professional and teacher.',
    ],
    achievements: [
      'Penn varsity letter winner, 1970-71 and 1973-74',
      'Tied for fifth at the Ivy League Championship in 1971 and again in 1974',
      'U.S. Amateur, 1972 and 1973',
      'Philadelphia Junior Champion, 1969',
      'Patterson Cup, 1975',
      'U.S. Open, 1978, at Cherry Hills Country Club',
      'Pennsylvania Open champion, 1985',
      'More than thirty Philadelphia PGA tournament wins',
      'A Philadelphia PGA Section win in six consecutive decades, the last in September 2021',
      'Named among the top fifty teaching professionals in the country by Philadelphia Magazine',
    ],
    memories: [
      {
        text: 'Don is an exceptional competitor, extremely humble, and a gentleman through and through. His consistency is remarkable. Don hits the ball so straight it’s almost boring to watch.',
        from: 'Jay Sigel',
        context: 'Philadelphia PGA Section, April 2021',
      },
      {
        text: 'Growing up together we were fortunate to compete with such a great group of talented players, to have formed the friendships we did, and to have role models that we looked up to and admired. The great memories that you and I have are too numerous to share.',
        from: 'Eric Stevenson, PGA',
        context: 'Philadelphia PGA Section, April 2021',
      },
    ],
    contributedBy: 'Jim O’Leary, Penn 1973-1977 and captain in 1976-77',
    sources: [
      {
        label: 'Philadelphia PGA Section, “Remembering Don DeAngelis, PGA”, by Matt Frey',
        url: 'http://philadelphia.pga.com/remembering-don-deangelis-pga/',
        published: '18 January 2022',
      },
      {
        label: 'Philadelphia PGA Section, “PGA Professional Spotlight: Don DeAngelis, a Golf Paragon”, by Matt Frey',
        url: 'http://philadelphia.pga.com/pga-professional-spotlight-don-deangelis-a-golf-paragon/',
        published: '30 April 2021',
      },
      {
        label: 'Penn Men’s Golf all-time letter winners, and Penn’s all-time individual honours list',
      },
    ],
    uncertain:
      'Identity established rather than assumed. Jim O’Leary named Don as a former teammate; Penn’s own letter record puts Donald P. DeAngelis and James M. O’Leary on the same 1973-74 team; and the Philadelphia PGA’s 2021 profile says independently that Don DeAngelis played for the University of Pennsylvania after winning the 1969 Philadelphia Junior Championship, with U.S. Amateur appearances in 1972 and 1973 that fall inside Penn’s recorded span. His class year is not published anywhere found, so none is shown. The two Section articles do not quite agree on his birth year: the 2022 notice gives his age as 70, while the 2021 profile has him starting golf at eleven in 1961. The age is printed as the Section printed it and no birth year is inferred from it.',
    // Draft on purpose. Ryan asked for a memorial that is verified before
    // it is published, and a memorial is the one page on this site that
    // should go live because a person pressed a button.
    status: 'draft',
  },
]

const COMMITTED_BY_MEMBER = new Map(COMMITTED.map(m => [m.memberId, m]))

// ── The runtime layer ──────────────────────────────────────────────────

/**
 * A memorial as the store holds it, declared here so the resolver below
 * never has to import the store into code a client component can reach.
 */
export interface MemorialOverride {
  /** 'approved' publishes, 'declined' suppresses, 'pending' shows nothing. */
  status: 'pending' | 'approved' | 'declined'
  diedYear?: number
  diedOn?: string
  ageAtDeath?: number
  life?: readonly string[]
  achievements?: readonly string[]
  memories?: readonly MemorialMemory[]
  contributedBy?: string
  photoUrl?: string
  sourceText?: string
  uncertain?: string
  setByEmail?: string
}

/**
 * The memorial to show for a card, or null.
 *
 * An approved store row publishes: either on its own, or by approving a
 * committed draft, in which case the committed text is the body and the
 * row only supplies what it actually carries. A declined row suppresses a
 * committed memorial entirely, which is the escape hatch for the case this
 * site must be able to recover from instantly: the wrong person.
 */
export function resolveMemorial(
  memberId: string,
  program: ProgramId,
  overrides?: Map<string, MemorialOverride> | null,
): Memorial | null {
  const base = COMMITTED_BY_MEMBER.get(memberId)
  const row = overrides?.get(memberId)

  if (row?.status === 'declined') return null
  if (row?.status === 'pending') return null

  if (row?.status === 'approved') {
    const sources = [...(base?.sources ?? [])]
    if (row.sourceText) sources.push({ label: row.sourceText })
    if (sources.length === 0 && row.contributedBy) {
      sources.push({ label: `Told to the Clubhouse by ${row.contributedBy}` })
    }
    return {
      memberId,
      program,
      diedYear: row.diedYear ?? base?.diedYear ?? 0,
      diedOn: row.diedOn ?? base?.diedOn,
      ageAtDeath: row.ageAtDeath ?? base?.ageAtDeath,
      life: row.life?.length ? row.life : (base?.life ?? []),
      achievements: row.achievements?.length ? row.achievements : base?.achievements,
      memories: row.memories?.length ? row.memories : base?.memories,
      contributedBy: row.contributedBy ?? base?.contributedBy,
      photoUrl: row.photoUrl ?? base?.photoUrl,
      sources,
      uncertain: row.uncertain ?? base?.uncertain,
      status: 'published',
    }
  }

  // No store row. A committed memorial shows only if it is published.
  if (base && base.status === 'published') return base
  return null
}

/**
 * A committed draft for this card, if there is one. Used by the page to
 * show the founder what is waiting, and by nobody else.
 */
export function draftMemorialFor(memberId: string): Memorial | null {
  const base = COMMITTED_BY_MEMBER.get(memberId)
  return base && base.status === 'draft' ? base : null
}

/**
 * Every memorial a signed-out reader can see, with no store read.
 *
 * The Member Book list has never read the store and is not going to start:
 * a store read per visit is what had the database suspended in August.
 * This is the committed, published layer only, which is why the list's
 * indicator and the page itself take their published set from here and the
 * store-approved ones are merged in by the page that already reads it.
 */
export function committedMemorials(program?: ProgramId): readonly Memorial[] {
  return COMMITTED.filter(
    m => m.status === 'published' && (!program || m.program === program),
  ).sort((a, b) => b.diedYear - a.diedYear)
}

/** Every committed memorial including drafts, for the founder's view and the tests. */
export function allCommittedMemorials(): readonly Memorial[] {
  return COMMITTED
}

/**
 * Does this card have a published memorial, with no store read? Drives the
 * quiet indicator in the Member Book list.
 */
export function isRememberedStatic(memberId: string): boolean {
  return COMMITTED_BY_MEMBER.get(memberId)?.status === 'published'
}

/** The card a memorial belongs to, or undefined if the id is wrong. */
export function memorialCardExists(memberId: string): boolean {
  return memberBookEntries.some(e => e.id === memberId)
}

/**
 * Program for a card id, for callers that have an id and not an entry.
 * Returns 'mens' for an unknown id, matching getMemberProgram's default.
 */
export function programForMemberId(memberId: string): ProgramId {
  const entry = memberBookEntries.find(e => e.id === memberId)
  return entry ? getMemberProgram(entry) : 'mens'
}

/** "Donald P. DeAngelis" from a card id, for lists that only have ids. */
export function displayNameForMemberId(memberId: string): string {
  return memberBookEntries.find(e => e.id === memberId)?.displayName ?? memberId
}
