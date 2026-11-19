/**
 * The form in front of the conversation that already works.
 *
 * POST   /api/player/history  — somebody tells us something about the past
 * GET                         — founder reads the queue
 * PATCH                       — founder triages a row
 *
 * Penn Athletics publishes no women's roster before 2004-05 and nothing at
 * all for the men's club decade, 1983 to 1992. Every one of those gaps has
 * closed the same way: somebody who was there said so. The five women's
 * seasons, the club-era names, Stacy Kress Politziner's account of being
 * the first recruit — all of it arrived as email to Ryan. This route is
 * that same route with structure around it, so it can be triaged instead
 * of searched for in an inbox.
 *
 * Nothing posted here is published by posting it. A contribution is a
 * message; a human decides what the record becomes. That is why there is
 * no 'approved' state: the states are new, in-progress, applied, archived,
 * and "applied" means a person typed the fact into the Member Book or a
 * roster correction afterwards.
 *
 * Sign-in is required and a claimed card is NOT. Requiring a claim would
 * turn away precisely the people this exists for: a 1987 club player has
 * no roster, therefore no Member Book card to claim, therefore no way to
 * tell us he existed. Sign-in alone is the floor because the store is one
 * Redis key that has been suspended for bandwidth once already, and an
 * open write endpoint is how that happens again.
 */

import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { requireFounder } from '@/lib/auth/guards'
import { checkRateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

/** The Member Book spans both programs; the store has one team behind it. */
const TEAM_SLUG = 'penn-mens-golf'

const KINDS = new Set([
  'roster',
  'photo',
  'result',
  'story',
  'memorial',
  'correction',
  'other',
])

const STATUSES = new Set(['new', 'in-progress', 'applied', 'archived'])

const str = (v: unknown, max: number): string | undefined => {
  if (typeof v !== 'string') return undefined
  const t = v.trim().slice(0, max)
  return t.length ? t : undefined
}

export async function POST(request: Request) {
  const session = await auth()
  if (!session?.accountId) {
    return NextResponse.json(
      { error: 'Sign in first, so we know who to thank and who to ask.' },
      { status: 401 },
    )
  }

  // Contributions are capped at 400 rows in the store, so a flood would
  // push real history out of the queue. Twelve an hour still lets an alum
  // sit down and send a whole season's worth of names.
  const { ok: underLimit } = await checkRateLimit(`history:${session.accountId}`, 12, 3600)
  if (!underLimit) {
    return NextResponse.json(
      { error: 'That is a lot at once. Send the rest in an hour and nothing is lost.' },
      { status: 429 },
    )
  }

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const message = str(body.message, 6000)
  if (!message || message.length < 12) {
    return NextResponse.json(
      { error: 'Tell us what you know, in as many or as few words as you like.' },
      { status: 400 },
    )
  }

  const rawKind = typeof body.kind === 'string' ? body.kind : 'other'
  const kind = (KINDS.has(rawKind) ? rawKind : 'other') as
    | 'roster'
    | 'photo'
    | 'result'
    | 'story'
    | 'memorial'
    | 'correction'
    | 'other'

  const program =
    body.program === 'mens' || body.program === 'womens' ? body.program : undefined

  // Photos arrive already hosted, from /api/upload/image. Anything else is
  // a URL somebody pasted, and a contribution is not a place to proxy one.
  let photoUrls: string[] | undefined
  if (Array.isArray(body.photoUrls)) {
    const urls = body.photoUrls
      .map(u => str(u, 600))
      .filter((u): u is string => !!u && /^https:\/\//i.test(u))
      .slice(0, 8)
    if (urls.length) photoUrls = urls
  }

  // A card id is optional and only accepted if it resolves. A contribution
  // about somebody with no card is the normal case here, not an error.
  let aboutMemberId: string | undefined
  const rawAbout = str(body.aboutMemberId, 200)
  if (rawAbout) {
    const { getMemberById } = await import('@/lib/member-book/data')
    const { isPublicMember } = await import('@/lib/member-book/helpers')
    const entry = getMemberById(rawAbout)
    if (entry && isPublicMember(entry)) aboutMemberId = entry.id
  }

  const { readStore, getTeamBySlug } = await import('@/lib/store/local-store')
  const { createHistoryContribution } = await import('@/lib/store/memorials')
  const team = await getTeamBySlug(TEAM_SLUG)
  if (!team) return NextResponse.json({ error: 'Team not found' }, { status: 404 })

  const store = await readStore()
  const account = store.accounts.find(a => a.id === session.accountId)
  const person = account?.linkedPersonId
    ? store.people.find(p => p.id === account.linkedPersonId)
    : undefined
  const name =
    str(body.name, 160) ??
    person?.canonicalName ??
    account?.name ??
    session.user?.name ??
    'A Penn golfer'

  const row = await createHistoryContribution({
    teamId: team.id,
    kind,
    program,
    period: str(body.period, 120),
    message,
    aboutMemberId,
    photoUrls,
    accountId: session.accountId,
    name,
    email: account?.email ?? session.user?.email ?? undefined,
    // Asking on the form is cheaper than asking in an email thread a week
    // later, which is what happened with the Princeton photograph.
    mayPublish: body.mayPublish === true ? true : body.mayPublish === false ? false : undefined,
  })

  try {
    const { notifyMany } = await import('@/lib/notifications/notify')
    const { FOUNDER_EMAILS } = await import('@/lib/badges')
    const founders = store.accounts.filter(
      a => a.manualCaptain || FOUNDER_EMAILS.has((a.email ?? '').toLowerCase().trim()),
    )
    if (founders.length > 0) {
      const what =
        kind === 'roster'
          ? 'names for a roster we do not have'
          : kind === 'photo'
            ? 'a photograph'
            : kind === 'result'
              ? 'a result'
              : kind === 'correction'
                ? 'a correction'
                : kind === 'memorial'
                  ? 'a memorial'
                  : 'something about the programme'
      await notifyMany(
        founders.map(a => a.id),
        {
          type: 'nearby_request',
          title: `${name} sent ${what}`,
          body: str(body.period, 120)
            ? `${str(body.period, 120)}. Read it and decide what the record becomes.`
            : 'Read it and decide what the record becomes.',
          href: '/internal/history',
        },
      )
    }
  } catch {
    /* a failed notification must not lose the contribution */
  }

  return NextResponse.json({ ok: true, contribution: row })
}

export async function GET() {
  const gate = await requireFounder()
  if (!gate.ok) return gate.response

  const { getTeamBySlug } = await import('@/lib/store/local-store')
  const { listHistoryContributions } = await import('@/lib/store/memorials')
  const team = await getTeamBySlug(TEAM_SLUG)
  if (!team) return NextResponse.json({ error: 'Team not found' }, { status: 404 })

  const rows = await listHistoryContributions(team.id)
  return NextResponse.json({
    ok: true,
    contributions: rows,
    newCount: rows.filter(c => c.status === 'new').length,
  })
}

export async function PATCH(request: Request) {
  const gate = await requireFounder()
  if (!gate.ok) return gate.response

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const contributionId = str(body.contributionId, 200)
  if (!contributionId) {
    return NextResponse.json({ error: 'contributionId required' }, { status: 400 })
  }
  const status = typeof body.status === 'string' ? body.status : ''
  if (!STATUSES.has(status)) {
    return NextResponse.json({ error: 'Unknown status' }, { status: 400 })
  }

  const { reviewHistoryContribution } = await import('@/lib/store/memorials')
  const row = await reviewHistoryContribution({
    contributionId,
    status: status as 'new' | 'in-progress' | 'applied' | 'archived',
    reviewedByEmail: gate.email,
    reviewNote: str(body.reviewNote, 1000),
  })
  if (!row) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json({ ok: true, contribution: row })
}
