/**
 * Remembering a Penn golfer who has died.
 *
 * POST  /api/player/memorial  — a member submits one. Pending, always.
 * PUT                         — founder writes or edits one directly
 * PATCH                       — founder approves or declines a submission
 * GET                         — founder reads the queue
 *
 * The asymmetry here is deliberate and is the whole point of the route.
 * Everywhere else on this site a member is the best source about
 * themselves and is trusted accordingly. Here the member is speaking
 * about somebody else, and the claim is that that person is dead. Getting
 * that wrong about a living alumnus is the worst thing the Clubhouse
 * could do to anybody, and a signed-in stranger could do it in thirty
 * seconds. So a submission never renders. A human reads it, checks it,
 * and approves it, and only then does anything appear.
 *
 * `declined` is not a bin. It is a suppressor that overrides the
 * committed memorials in src/lib/member-book/in-memoriam.ts too, so if a
 * memorial ever goes live for the wrong person it comes down in one
 * press rather than one deploy.
 */

import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { checkRateLimit } from '@/lib/rate-limit'
import { requireFounder } from '@/lib/auth/guards'
import { getMemberById } from '@/lib/member-book/data'
import { isPublicMember } from '@/lib/member-book/helpers'

export const dynamic = 'force-dynamic'

/** The Member Book spans both programs; the store has one team behind it. */
const TEAM_SLUG = 'penn-mens-golf'
const EARLIEST = 1900

type Parsed = {
  diedYear?: number
  diedOn?: string
  ageAtDeath?: number
  life?: string[]
  achievements?: string[]
  memories?: Array<{ text: string; from: string; context?: string }>
  contributedBy?: string
  photoUrl?: string
  sourceText?: string
  uncertain?: string
}

const str = (v: unknown, max: number): string | undefined => {
  if (typeof v !== 'string') return undefined
  const t = v.trim().slice(0, max)
  return t.length ? t : undefined
}

/** A list of lines from either an array or a blank-line-separated blob. */
const lines = (v: unknown, max: number, cap: number): string[] | undefined => {
  let raw: string[]
  if (Array.isArray(v)) raw = v.map(x => String(x))
  else if (typeof v === 'string') raw = v.split(/\n\s*\n|\r\n\s*\r\n/)
  else return undefined
  const out = raw.map(s => s.trim().replace(/\s+/g, ' ')).filter(Boolean).slice(0, cap)
  return out.length ? out.map(s => s.slice(0, max)) : undefined
}

function parseBody(body: Record<string, unknown>): Parsed | { error: string } {
  const out: Parsed = {}

  if (body.diedYear !== undefined && body.diedYear !== null && body.diedYear !== '') {
    const y = Number(body.diedYear)
    const thisYear = new Date().getFullYear()
    if (!Number.isInteger(y)) return { error: 'That year of passing is not a year.' }
    if (y < EARLIEST) return { error: `${y} is too early.` }
    if (y > thisYear) return { error: `${y} is in the future.` }
    out.diedYear = y
  }
  if (body.ageAtDeath !== undefined && body.ageAtDeath !== null && body.ageAtDeath !== '') {
    const a = Number(body.ageAtDeath)
    if (!Number.isInteger(a) || a < 15 || a > 115) return { error: 'That age looks wrong.' }
    out.ageAtDeath = a
  }
  out.diedOn = str(body.diedOn, 60)
  out.life = lines(body.life, 1500, 8)
  out.achievements = lines(body.achievements, 200, 20)
  out.contributedBy = str(body.contributedBy, 160)
  out.sourceText = str(body.sourceText, 600)
  out.uncertain = str(body.uncertain, 800)

  const photo = str(body.photoUrl, 600)
  if (photo) {
    // Hosted images only. A memorial is not a place to proxy an arbitrary
    // URL somebody pasted, and http: would break the page anyway.
    if (!/^https:\/\//i.test(photo)) return { error: 'The photo link must start with https.' }
    out.photoUrl = photo
  }

  if (Array.isArray(body.memories)) {
    const mem: Array<{ text: string; from: string; context?: string }> = []
    for (const raw of body.memories.slice(0, 12)) {
      if (!raw || typeof raw !== 'object') continue
      const r = raw as Record<string, unknown>
      const text = str(r.text, 1200)
      const from = str(r.from, 160)
      // A quote with nobody behind it is not a memory, it is a rumour.
      if (!text || !from) continue
      mem.push({ text, from, context: str(r.context, 160) })
    }
    if (mem.length) out.memories = mem
  }

  return out
}

/** Resolve and sanity-check the card a memorial is about. */
function resolveCard(memberId: unknown): { id: string; displayName: string } | { error: string; status: number } {
  const id = typeof memberId === 'string' ? memberId.trim() : ''
  if (!id) return { error: 'Which member is this about?', status: 400 }
  const entry = getMemberById(id)
  if (!entry || !isPublicMember(entry)) {
    return { error: 'No Member Book card with that id.', status: 404 }
  }
  return { id: entry.id, displayName: entry.displayName }
}

export async function POST(request: Request) {
  const session = await auth()
  if (!session?.accountId || !session.linkedPersonId) {
    return NextResponse.json(
      { error: 'Claim your card first, so we know who is telling us.' },
      { status: 401 },
    )
  }

  // Each of these pages every founder. Three an hour is more than any
  // real member needs and it keeps one angry account from using the
  // founders' notifications as a megaphone. Keyed to the account, not the
  // IP: this side of the wall everyone is signed in.
  const { ok: underLimit } = await checkRateLimit(`memorial:${session.accountId}`, 3, 3600)
  if (!underLimit) {
    return NextResponse.json(
      { error: 'That is a few in a row. Give us an hour to read the first ones.' },
      { status: 429 },
    )
  }

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const card = resolveCard(body.memberId)
  if ('error' in card) return NextResponse.json({ error: card.error }, { status: card.status })

  const parsed = parseBody(body)
  if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 })

  // The one required fact. A memorial with no year is a rumour with a
  // layout, and the queue should not carry one.
  if (!parsed.diedYear) {
    return NextResponse.json(
      { error: 'The year is the one thing we need. Give the year they passed.' },
      { status: 400 },
    )
  }
  if (!parsed.sourceText && !parsed.life) {
    return NextResponse.json(
      { error: 'Tell us how you know, or write a few lines about them. Preferably both.' },
      { status: 400 },
    )
  }

  const { readStore, getTeamBySlug } = await import('@/lib/store/local-store')
  const { upsertMemorial } = await import('@/lib/store/memorials')
  const team = await getTeamBySlug(TEAM_SLUG)
  if (!team) return NextResponse.json({ error: 'Team not found' }, { status: 404 })

  const store = await readStore()
  const person = store.people.find(p => p.id === session.linkedPersonId)
  const who = person?.canonicalName ?? session.user?.name ?? 'A member'
  const result = await upsertMemorial({
    teamId: team.id,
    memberId: card.id,
    displayName: card.displayName,
    ...parsed,
    contributedBy: parsed.contributedBy ?? who,
    status: 'pending',
    setByEmail: session.user?.email ?? '',
    requestedByAccountId: session.accountId,
    requestedByName: who,
  })

  if (result.conflict) {
    return NextResponse.json({ error: result.conflict }, { status: 409 })
  }

  // Tell the founder. A memorial sitting unread in a queue is the one
  // kind of submission where the delay is itself the disrespect.
  try {
    const { notifyMany } = await import('@/lib/notifications/notify')
    const { FOUNDER_EMAILS } = await import('@/lib/badges')
    const founders = store.accounts.filter(
      a => a.manualCaptain || FOUNDER_EMAILS.has((a.email ?? '').toLowerCase().trim()),
    )
    if (founders.length > 0) {
      await notifyMany(
        founders.map(a => a.id),
        {
          type: 'nearby_request',
          title: `${who} says ${card.displayName} has died`,
          body: `${parsed.diedYear}. Nothing is public until you agree. Check it before you approve.`,
          href: `/member-book/${encodeURIComponent(card.id)}`,
        },
      )
    }
  } catch {
    /* a failed notification must not lose the submission */
  }

  return NextResponse.json({ ok: true, status: 'pending', memorial: result.row })
}

export async function PUT(request: Request) {
  const gate = await requireFounder()
  if (!gate.ok) return gate.response

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const card = resolveCard(body.memberId)
  if ('error' in card) return NextResponse.json({ error: card.error }, { status: card.status })

  const parsed = parseBody(body)
  if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 })

  // A founder may publish, or may take one down. 'declined' with no other
  // field is the undo, and it also suppresses a committed memorial.
  const decline = body.decline === true
  if (!decline && !parsed.diedYear) {
    return NextResponse.json({ error: 'Give the year they passed.' }, { status: 400 })
  }

  const { getTeamBySlug } = await import('@/lib/store/local-store')
  const { upsertMemorial } = await import('@/lib/store/memorials')
  const team = await getTeamBySlug(TEAM_SLUG)
  if (!team) return NextResponse.json({ error: 'Team not found' }, { status: 404 })

  const result = await upsertMemorial({
    teamId: team.id,
    memberId: card.id,
    displayName: card.displayName,
    ...parsed,
    status: decline ? 'declined' : 'approved',
    setByEmail: gate.email,
  })
  return NextResponse.json({ ok: true, memorial: result.row })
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

  const memorialId = typeof body.memorialId === 'string' ? body.memorialId : ''
  if (!memorialId) return NextResponse.json({ error: 'memorialId required' }, { status: 400 })

  const { reviewMemorial } = await import('@/lib/store/memorials')
  const row = await reviewMemorial({
    memorialId,
    approve: body.approve === true,
    reviewedByEmail: gate.email,
    reviewNote: typeof body.reviewNote === 'string' ? body.reviewNote.slice(0, 500) : undefined,
  })
  if (!row) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json({ ok: true, memorial: row })
}

export async function GET() {
  const gate = await requireFounder()
  if (!gate.ok) return gate.response

  const { getTeamBySlug } = await import('@/lib/store/local-store')
  const { listMemorials } = await import('@/lib/store/memorials')
  const { allCommittedMemorials } = await import('@/lib/member-book/in-memoriam')
  const team = await getTeamBySlug(TEAM_SLUG)
  if (!team) return NextResponse.json({ error: 'Team not found' }, { status: 404 })

  const rows = await listMemorials(team.id)
  return NextResponse.json({
    ok: true,
    pending: rows.filter(m => m.status === 'pending'),
    memorials: rows,
    // The code-level drafts, so the founder can see what is written and
    // waiting without reading the repository.
    committedDrafts: allCommittedMemorials()
      .filter(m => m.status === 'draft')
      .map(m => ({ memberId: m.memberId, diedYear: m.diedYear, sources: m.sources })),
  })
}
