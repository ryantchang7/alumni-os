/**
 * A note from Ryan to the whole club.
 *
 * GET  /api/internal/club-note — who would receive it, and the Moments
 *      available to use as the photo.
 * POST /api/internal/club-note — render it. Sends nothing unless asked.
 *
 * Two things email every member today: a posted gathering, and the Sunday
 * digest. Neither can carry a sentence somebody wrote. The digest in
 * particular is assembled entirely from the store and its real send is
 * gated on CRON_SECRET, so it cannot be composed, retimed or hand-edited —
 * there was no way to say "happy Thanksgiving" to the club at all.
 *
 * Founder only, and dry run by default, like /api/internal/claim-nudge:
 * an email cannot be recalled, so the default has to be the harmless one.
 *   { }                     → render + recipient list, sends nothing
 *   { test: true }          → sends to the founder alone
 *   { send: true, confirm } → sends to everyone, confirm must equal the
 *                             recipient count the dry run reported
 *
 * `confirm` is the whole safety story for the real send: it is impossible
 * to fire the club-wide send without having read a dry run first, because
 * the number only comes from one.
 */

import { NextResponse } from 'next/server'
import { requireFounder } from '@/lib/auth/guards'
import { renderClubNote } from '@/lib/email/templates'
import { sendEmail, sendEmailBatch } from '@/lib/email/send'

export const dynamic = 'force-dynamic'

const MAX_PARAGRAPHS = 12
const MAX_PARAGRAPH_CHARS = 1200
const MAX_SUBJECT_CHARS = 140

interface Recipient {
  accountId: string
  name: string | null
  email: string
}

function clubhouseUrl(): string {
  return process.env.NEXT_PUBLIC_BASE_URL ?? 'https://penngolfclubhouse.com'
}

/**
 * Every member of the club, across programs.
 *
 * Not `getAllLinkedAccountsForTeam`: that is per-team and the digest runs
 * it for the men's program only, which would leave the women's members off
 * a note addressed to the whole club. Muted accounts are dropped the same
 * way the digest drops them, and a superseded duplicate is skipped so
 * nobody who signed in twice gets the note twice.
 */
async function collectRecipients(): Promise<Recipient[]> {
  const { readStore } = await import('@/lib/store/local-store')
  const store = await readStore()
  const seen = new Set<string>()
  const out: Recipient[] = []
  for (const a of store.accounts) {
    if (!a.linkedPersonId) continue
    if (!a.email) continue
    if (a.supersededByAccountId) continue
    if (a.mutedCommunityNotifications === true) continue
    const key = a.email.toLowerCase().trim()
    if (seen.has(key)) continue
    seen.add(key)
    const person = store.people.find(p => p.id === a.linkedPersonId)
    out.push({ accountId: a.id, name: person?.canonicalName ?? a.name ?? null, email: a.email })
  }
  return out.sort((x, y) => (x.name ?? '').localeCompare(y.name ?? ''))
}

/** Published photo Moments, newest first — the photo picker for the note. */
async function recentMomentPhotos(limit = 12) {
  const { readStore } = await import('@/lib/store/local-store')
  const store = await readStore()
  return store.moments
    .filter(m => m.status === 'published' && m.photoUrl && (m.mediaType ?? 'image') === 'image')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit)
    .map(m => ({
      id: m.id,
      photoUrl: m.photoUrl,
      caption: m.caption ?? '',
      postedByName: m.postedByName,
      createdAt: m.createdAt,
    }))
}

export async function GET() {
  const gate = await requireFounder()
  if (!gate.ok) return gate.response

  const [recipients, moments] = await Promise.all([collectRecipients(), recentMomentPhotos()])
  return NextResponse.json({
    recipientCount: recipients.length,
    recipients: recipients.map(r => ({ name: r.name, email: r.email })),
    moments,
    founderEmail: gate.email,
  })
}

export async function POST(request: Request) {
  const gate = await requireFounder()
  if (!gate.ok) return gate.response

  let body: Record<string, unknown> = {}
  try {
    body = await request.json()
  } catch {
    /* an empty body is a dry run */
  }

  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
  const subject = str(body.subject)
  const heading = str(body.heading)
  const imageUrl = str(body.imageUrl)
  const imageAlt = str(body.imageAlt)
  const ctaUrl = str(body.ctaUrl) || clubhouseUrl()
  const ctaLabel = str(body.ctaLabel)
  const signoff = str(body.signoff) || 'Ryan'
  const paragraphs = Array.isArray(body.paragraphs)
    ? body.paragraphs.map(str).filter(Boolean)
    : []

  if (!subject) return NextResponse.json({ error: 'A subject is required.' }, { status: 400 })
  if (subject.length > MAX_SUBJECT_CHARS) {
    return NextResponse.json({ error: `Subject too long (${MAX_SUBJECT_CHARS} max).` }, { status: 400 })
  }
  if (!heading) return NextResponse.json({ error: 'A heading is required.' }, { status: 400 })
  if (paragraphs.length === 0) {
    return NextResponse.json({ error: 'Write at least one paragraph.' }, { status: 400 })
  }
  if (paragraphs.length > MAX_PARAGRAPHS) {
    return NextResponse.json({ error: `Too many paragraphs (${MAX_PARAGRAPHS} max).` }, { status: 400 })
  }
  if (paragraphs.some(p => p.length > MAX_PARAGRAPH_CHARS)) {
    return NextResponse.json({ error: `A paragraph is too long (${MAX_PARAGRAPH_CHARS} max).` }, { status: 400 })
  }
  // The photo goes into an <img src>. Anything that is not a plain https URL
  // has no business there.
  if (imageUrl && !/^https:\/\//i.test(imageUrl)) {
    return NextResponse.json({ error: 'The photo must be an https URL.' }, { status: 400 })
  }
  if (!/^https:\/\//i.test(ctaUrl)) {
    return NextResponse.json({ error: 'The button link must be an https URL.' }, { status: 400 })
  }

  const rendered = renderClubNote({
    subject,
    heading,
    paragraphs,
    imageUrl: imageUrl || undefined,
    imageAlt: imageAlt || undefined,
    ctaUrl,
    ctaLabel: ctaLabel || undefined,
    signoff,
    clubhouseUrl: clubhouseUrl(),
  })

  const recipients = await collectRecipients()
  const test = body.test === true
  const send = body.send === true

  // Dry run: the default, and the only way to learn the number that the
  // real send demands back.
  if (!test && !send) {
    return NextResponse.json({
      mode: 'dryRun',
      sent: 0,
      recipientCount: recipients.length,
      recipients: recipients.map(r => ({ name: r.name, email: r.email })),
      subject: rendered.subject,
      html: rendered.html,
    })
  }

  if (test) {
    const res = await sendEmail({ to: gate.email, subject: rendered.subject, html: rendered.html })
    return NextResponse.json({
      mode: 'test',
      to: gate.email,
      ok: res.ok,
      skipped: res.skipped === true,
      error: res.error ?? null,
      recipientCount: recipients.length,
    })
  }

  if (body.confirm !== recipients.length) {
    return NextResponse.json(
      {
        error:
          `Pass confirm: ${recipients.length} to send to everyone. ` +
          'Run it without send first and read who it reaches.',
        recipientCount: recipients.length,
      },
      { status: 400 },
    )
  }

  const results = await sendEmailBatch(
    recipients.map(r => ({ to: r.email, subject: rendered.subject, html: rendered.html })),
  )
  const failures = results
    .map((res, i) => (res.ok ? null : `${recipients[i].email}: ${res.error ?? 'unknown'}`))
    .filter((x): x is string => x !== null)

  return NextResponse.json({
    mode: 'send',
    sent: results.filter(r => r.ok).length,
    skipped: results.filter(r => r.skipped).length,
    failed: failures.length,
    errors: failures,
  })
}
