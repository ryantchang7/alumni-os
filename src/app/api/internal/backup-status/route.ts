/**
 * GET /api/internal/backup-status[?verify=1] — is the off-Redis backup real?
 *
 * The nightly cron reports that it wrote one, which only means the upload
 * call returned. Whether the file decrypts is a different question and was
 * unanswerable without BLOB_READ_WRITE_TOKEN and BACKUP_ENCRYPTION_KEY on
 * a laptop, so in practice nobody ever asked it.
 *
 * `?verify=1` downloads the newest snapshot and decrypts it, reporting row
 * counts and nothing else. Founder only, and never returns store contents.
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireFounder } from '@/lib/auth/guards'
import { inspectBlobBackups } from '@/lib/store/backup-blob'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET(request: NextRequest) {
  const gate = await requireFounder()
  if (!gate.ok) return gate.response

  const verify = request.nextUrl.searchParams.get('verify') === '1'
  const health = await inspectBlobBackups(verify)

  // One sentence a human can act on, rather than a shape to interpret.
  let summary: string
  if (!health.configured) summary = `Backups are off: ${health.reason}.`
  else if (health.count === 0) summary = 'Configured, but nothing has been written yet.'
  else if (health.verified?.ok === false) summary = `The newest snapshot did NOT open: ${health.verified.error}`
  else if (health.verified?.ok) {
    summary =
      `Verified. ${health.count} snapshots on a ${health.access} store, newest ` +
      `${health.newest!.ageHours}h old, decrypts to ${health.verified.people} people ` +
      `and ${health.verified.accounts} accounts.` +
      (health.access === 'public'
        ? ' The store refuses private access, so these are encrypted bytes at an unguessable public path.'
        : '')
  } else {
    summary = `${health.count} snapshots, newest ${health.newest!.ageHours}h old. Add ?verify=1 to prove it opens.`
  }

  return NextResponse.json({ summary, ...health })
}
