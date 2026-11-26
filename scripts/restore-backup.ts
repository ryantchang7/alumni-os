/**
 * Read an encrypted off-Redis snapshot back.
 *
 * A backup nobody has ever restored is a rumour, so this is the other half
 * of src/lib/store/backup-blob.ts and it is meant to be run occasionally
 * even when nothing is wrong.
 *
 *   npx tsx scripts/restore-backup.ts --list
 *   npx tsx scripts/restore-backup.ts --latest
 *   npx tsx scripts/restore-backup.ts --latest --out data/restored.json
 *   npx tsx scripts/restore-backup.ts --pathname store-backups/2026-...-.bin
 *   npx tsx scripts/restore-backup.ts --self-test
 *
 * Needs BLOB_READ_WRITE_TOKEN and BACKUP_ENCRYPTION_KEY in .env.local.
 * Without --out it only reports what the snapshot contains, because writing
 * a restored store over the live one is a decision, not a side effect. It
 * never writes to Redis and never touches data/alumni-os.json unless you
 * name that path yourself.
 */

import { readFileSync, writeFileSync, existsSync } from 'fs'
import { randomBytes } from 'crypto'
import {
  decryptSnapshot,
  encryptSnapshot,
} from '../src/lib/store/backup-blob'

// .env.local is not loaded for a bare tsx script.
function loadEnvLocal(): void {
  if (!existsSync('.env.local')) return
  for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (!m) continue
    const value = m[2].replace(/^["']|["']$/g, '')
    if (!process.env[m[1]]) process.env[m[1]] = value
  }
}

function keyOrDie(): Buffer {
  const raw = (process.env.BACKUP_ENCRYPTION_KEY ?? '').trim()
  if (!raw) {
    console.error('BACKUP_ENCRYPTION_KEY is not set. It is in .env.local, or')
    console.error('in your password manager. Vercel will not give it back.')
    process.exit(1)
  }
  const key = Buffer.from(raw, 'hex')
  if (key.length !== 32) {
    console.error(`BACKUP_ENCRYPTION_KEY must be 32 bytes of hex, got ${key.length}.`)
    process.exit(1)
  }
  return key
}

/** Proves encrypt/decrypt round-trips and that tampering is caught. */
function selfTest(): void {
  const key = randomBytes(32)
  const sample = JSON.stringify({ people: [{ id: 'p1', canonicalName: 'A Name' }] })

  const sealed = encryptSnapshot(sample, key)
  const back = decryptSnapshot(sealed, key)
  console.log(back === sample ? '✓ round-trip returns the original' : '✗ round-trip FAILED')

  const twice = encryptSnapshot(sample, key)
  console.log(
    sealed.equals(twice) ? '✗ IV is being reused' : '✓ a fresh IV per snapshot',
  )

  const tampered = Buffer.from(sealed)
  tampered[tampered.length - 1] ^= 0xff
  try {
    decryptSnapshot(tampered, key)
    console.log('✗ tampering was NOT detected')
  } catch {
    console.log('✓ tampering is rejected')
  }

  try {
    decryptSnapshot(sealed, randomBytes(32))
    console.log('✗ the wrong key was accepted')
  } catch {
    console.log('✓ the wrong key is rejected')
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  const has = (f: string) => args.includes(f)
  const valueOf = (f: string) => {
    const i = args.indexOf(f)
    return i >= 0 ? args[i + 1] : undefined
  }

  if (has('--self-test')) return selfTest()

  loadEnvLocal()
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    console.error('BLOB_READ_WRITE_TOKEN is not set (it lives in .env.local).')
    process.exit(1)
  }

  const { list, get } = await import('@vercel/blob')
  const { blobs } = await list({ prefix: 'store-backups/' })
  const sorted = blobs.sort((a, b) => (a.pathname < b.pathname ? 1 : -1))

  if (sorted.length === 0) {
    console.log('No off-Redis snapshots yet. The nightly cron writes the first one.')
    console.log('To make one now: open /api/internal/export signed in as a founder.')
    return
  }

  if (has('--list') || args.length === 0) {
    console.log(`${sorted.length} snapshot(s), newest first:\n`)
    for (const b of sorted.slice(0, 40)) {
      const kb = (b.size / 1024).toFixed(0)
      console.log(`  ${b.pathname}  ${kb} KB  ${b.uploadedAt.toISOString()}`)
    }
    if (!has('--list')) console.log('\nPass --latest to decrypt the newest one.')
    return
  }

  const wanted = has('--latest')
    ? sorted[0]
    : sorted.find(b => b.pathname === valueOf('--pathname'))
  if (!wanted) {
    console.error('No snapshot matched. Run --list to see what exists.')
    process.exit(1)
  }

  const key = keyOrDie()
  // Required by @vercel/blob, and these snapshots are written private.
  const res = await get(wanted.pathname, { access: 'private' })
  if (!res || res.statusCode !== 200) {
    console.error(`Could not read ${wanted.pathname} (status ${res?.statusCode ?? 'none'}).`)
    process.exit(1)
  }
  const sealed = Buffer.from(await new Response(res.stream).arrayBuffer())
  const json = decryptSnapshot(sealed, key)
  const store = JSON.parse(json)

  console.log(`Decrypted ${wanted.pathname}`)
  console.log(`  uploaded     ${wanted.uploadedAt.toISOString()}`)
  console.log(`  plaintext    ${(Buffer.byteLength(json) / 1024).toFixed(0)} KB`)
  console.log(`  people       ${store.people?.length ?? 0}`)
  console.log(`  memberships  ${store.teamMemberships?.length ?? 0}`)
  console.log(`  accounts     ${store.accounts?.length ?? 0}`)
  console.log(`  teams        ${store.teams?.length ?? 0}`)

  const out = valueOf('--out')
  if (out) {
    writeFileSync(out, json)
    console.log(`\nWritten to ${out}. This is member PII: delete it when you are done.`)
  } else {
    console.log('\nPass --out <path> to write the JSON. Nothing was written.')
  }
}

main().catch(e => {
  console.error('Failed:', e instanceof Error ? e.message : e)
  process.exit(1)
})
