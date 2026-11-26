/**
 * GET  /api/account/delete — exactly what deleting would do, touching nothing.
 * POST /api/account/delete — does it, once, with the word typed back.
 *
 * Self-serve rather than "email the founder and wait", which is what
 * /privacy used to be the only route for. The preview and the real run read
 * the same rule set in @/lib/privacy/member-data, so the member cannot be
 * shown one thing and have another happen.
 *
 * There is no undo. The encrypted nightly backups hold the previous copy
 * for thirty days, which is the only recovery path and is already what the
 * privacy policy says.
 */

import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { mutateStore, readStore } from '@/lib/store/local-store'
import { eraseMember, planErasure } from '@/lib/privacy/member-data'
import { notifyMany } from '@/lib/notifications/notify'
import { FOUNDER_EMAILS } from '@/lib/badges'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await auth()
  if (!session?.accountId) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 })
  }
  const store = await readStore()
  const plan = planErasure(store, session.accountId)
  if (!plan) return NextResponse.json({ error: 'Account not found' }, { status: 404 })
  return NextResponse.json({ plan }, { headers: { 'Cache-Control': 'no-store, private' } })
}

export async function POST(request: Request) {
  const session = await auth()
  if (!session?.accountId) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 })
  }

  let body: Record<string, unknown> = {}
  try {
    body = await request.json()
  } catch {
    /* handled by the confirm check */
  }
  // Typing the word is the whole guard. A button alone is one misclick.
  if (typeof body.confirm !== 'string' || body.confirm.trim().toUpperCase() !== 'DELETE') {
    return NextResponse.json({ error: 'Type DELETE to confirm.' }, { status: 400 })
  }

  const accountId = session.accountId

  // Who to tell, read before the row disappears.
  const before = await readStore()
  const me = before.accounts.find(a => a.id === accountId)
  const founderIds = before.accounts
    .filter(a => FOUNDER_EMAILS.has(a.email.toLowerCase().trim()) && a.id !== accountId)
    .map(a => a.id)
  const label = me?.name || me?.email || 'A member'

  const applied = await mutateStore(store => eraseMember(store, accountId, false))
  if (!applied) return NextResponse.json({ error: 'Account not found' }, { status: 404 })

  // A deletion the founder never hears about is one nobody can answer
  // questions about later. No email address in the notification, since the
  // point of the exercise was to stop holding it.
  try {
    if (founderIds.length > 0) {
      await notifyMany(founderIds, {
        type: 'request',
        title: 'A member deleted their account',
        body: `${label} erased their data. Their Member Book card is unclaimed again.`,
        href: '/internal/activity',
      })
    }
  } catch (err) {
    console.warn('[account/delete] founder notify failed (non-fatal):', err)
  }

  return NextResponse.json({ ok: true, applied })
}
