/**
 * Run a deletion for somebody who asked by email.
 *
 * /privacy offers rtchang@upenn.edu as the way to request deletion, and
 * most people will use that rather than finding the page. A founder cannot
 * sign in as them, so without this the promise has no mechanism for the
 * route most people take.
 *
 *   GET  ?accountId=…            → the same preview the member would see
 *   GET  (no accountId)          → accounts to pick from
 *   POST { accountId, confirm }  → does it; confirm must be "DELETE"
 *
 * Identical rules to the self-serve path, because both call eraseMember.
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireFounder } from '@/lib/auth/guards'
import { mutateStore, readStore } from '@/lib/store/local-store'
import { eraseMember, planErasure } from '@/lib/privacy/member-data'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const gate = await requireFounder()
  if (!gate.ok) return gate.response

  const accountId = request.nextUrl.searchParams.get('accountId')?.trim() ?? ''
  const store = await readStore()

  if (!accountId) {
    return NextResponse.json({
      accounts: store.accounts
        .filter(a => !a.supersededByAccountId)
        .map(a => ({
          id: a.id,
          name: a.name ?? null,
          email: a.email,
          claimed: !!a.linkedPersonId,
          joinedAt: a.linkedAt ?? a.createdAt,
        }))
        .sort((x, y) => (x.name ?? x.email).localeCompare(y.name ?? y.email)),
    })
  }

  const plan = planErasure(store, accountId)
  if (!plan) return NextResponse.json({ error: 'No such account' }, { status: 404 })
  const account = store.accounts.find(a => a.id === accountId)
  return NextResponse.json({
    account: { id: account!.id, name: account!.name ?? null, email: account!.email },
    plan,
  })
}

export async function POST(request: Request) {
  const gate = await requireFounder()
  if (!gate.ok) return gate.response

  let body: Record<string, unknown> = {}
  try {
    body = await request.json()
  } catch {
    /* handled below */
  }
  const accountId = typeof body.accountId === 'string' ? body.accountId.trim() : ''
  if (!accountId) return NextResponse.json({ error: 'accountId required' }, { status: 400 })
  if (typeof body.confirm !== 'string' || body.confirm.trim().toUpperCase() !== 'DELETE') {
    return NextResponse.json({ error: 'confirm must be "DELETE".' }, { status: 400 })
  }
  // Erasing your own account from the founder tool would lock you out of
  // the founder tool. Use the member page, which signs you out properly.
  if (accountId === gate.session.accountId) {
    return NextResponse.json(
      { error: 'Use /account/privacy to delete your own account.' },
      { status: 400 },
    )
  }

  const applied = await mutateStore(store => eraseMember(store, accountId, false))
  if (!applied) return NextResponse.json({ error: 'No such account' }, { status: 404 })
  return NextResponse.json({ ok: true, applied })
}
