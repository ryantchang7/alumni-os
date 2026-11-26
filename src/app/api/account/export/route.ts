/**
 * GET /api/account/export — a member downloads everything held about them.
 *
 * /privacy promises this by email. A file they can take themselves is both
 * faster for them and safer than a founder assembling one by hand out of a
 * 39-collection store.
 *
 * Signed in is enough; a claimed card is not required. Somebody who signed
 * in, looked around and never claimed still has an account row with their
 * email in it, and that is exactly the data they are entitled to.
 */

import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { readStore } from '@/lib/store/local-store'
import { collectMemberData } from '@/lib/privacy/member-data'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await auth()
  if (!session?.accountId) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 })
  }

  const store = await readStore()
  const data = collectMemberData(store, session.accountId)
  if (!data) return NextResponse.json({ error: 'Account not found' }, { status: 404 })

  const stamp = new Date().toISOString().slice(0, 10)
  return new NextResponse(JSON.stringify(data, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="penn-golf-clubhouse-${stamp}.json"`,
      // This is the single most sensitive response the app produces.
      'Cache-Control': 'no-store, private',
    },
  })
}
