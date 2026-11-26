/**
 * The off-Redis copy of the store.
 *
 * writeBackupSnapshot() keeps fourteen daily snapshots at
 * `alumni-os:store:v1:backup:*`, which is inside the same Upstash database
 * as the live key. That covers a bad write. It does not cover losing the
 * database, and this one has already been suspended once over bandwidth, so
 * the snapshots and the thing they protect share a single point of failure.
 *
 * Two reasons this is safe to put on Vercel Blob when local-store.ts says
 * never to:
 *
 *  1. That comment predates `access: 'private'`, which @vercel/blob gained
 *     in v2. A private blob is not readable from its URL.
 *  2. It is encrypted here anyway, with AES-256-GCM, before it leaves the
 *     process. A leaked BLOB_READ_WRITE_TOKEN should not be the same event
 *     as handing over every member's name, email, employer and hometown.
 *     Private access is the lock on the door; the encryption is why the
 *     contents are useless to anyone who gets through it.
 *
 * The key lives in BACKUP_ENCRYPTION_KEY, 32 bytes hex. Without it these
 * files are noise, so it belongs in a password manager and not only in
 * Vercel, where a sensitive variable cannot be read back out. Nothing here
 * throws if the key is missing: the Redis snapshot is still the primary and
 * a backup that breaks the nightly cron would be worse than no backup.
 *
 * To read one back: `npx tsx scripts/restore-backup.ts --list`.
 */

import { createCipheriv, createDecipheriv, randomBytes } from 'crypto'

const PREFIX = 'store-backups/'
const KEEP = 30
const ALGO = 'aes-256-gcm'
const IV_BYTES = 12
const TAG_BYTES = 16

/** Which lock the store actually supports. See writeBlobBackup. */
export type BlobAccess = 'private' | 'public'

export interface BlobBackupResult {
  pathname: string
  sizeBytes: number
  savedAt: string
  access: BlobAccess
}

function readKey(): Buffer | null {
  const raw = (process.env.BACKUP_ENCRYPTION_KEY ?? '').trim()
  if (!raw) return null
  const key = Buffer.from(raw, 'hex')
  if (key.length !== 32) return null
  return key
}

/**
 * Wire format: [12-byte IV][16-byte GCM tag][ciphertext].
 *
 * Fixed-width header so a restore can slice it without parsing anything,
 * and a fresh random IV per snapshot, which is what GCM requires: the same
 * key with a repeated IV loses the integrity guarantee entirely.
 */
export function encryptSnapshot(plaintext: string, key: Buffer): Buffer {
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv(ALGO, key, iv)
  const body = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), body])
}

/** Throws if the file was altered or the key is wrong. That is the point. */
export function decryptSnapshot(payload: Buffer, key: Buffer): string {
  if (payload.length <= IV_BYTES + TAG_BYTES) {
    throw new Error('Snapshot is too short to be valid')
  }
  const iv = payload.subarray(0, IV_BYTES)
  const tag = payload.subarray(IV_BYTES, IV_BYTES + TAG_BYTES)
  const body = payload.subarray(IV_BYTES + TAG_BYTES)
  const decipher = createDecipheriv(ALGO, key, iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(body), decipher.final()]).toString('utf8')
}

/**
 * Encrypt the store and put it on the blob store, then prune to KEEP.
 *
 * Returns null, rather than throwing, whenever it cannot run: no token, no
 * key, or nothing to copy. The caller is the nightly cron and the Redis
 * snapshot has already succeeded by then.
 */
export async function writeBlobBackup(
  storeJson: string,
): Promise<BlobBackupResult | null> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return null
  const key = readKey()
  if (!key) return null

  const { put, list, del } = await import('@vercel/blob')

  const savedAt = new Date().toISOString()
  // Colons are legal in a blob pathname but awkward everywhere else.
  const pathname = `${PREFIX}${savedAt.replace(/[:.]/g, '-')}.bin`
  const payload = encryptSnapshot(storeJson, key)

  /**
   * Private access if the store allows it, otherwise public with an
   * unguessable name.
   *
   * This project's Blob store was created public, and `put` with
   * access: 'private' is refused outright: "Cannot use private access on a
   * public store." For a week that error was caught, logged to a Vercel
   * log nobody reads, and reported as a null, so the nightly job looked
   * like it was working and zero snapshots existed.
   *
   * The fallback is safe because the bytes are AES-256-GCM ciphertext and
   * the key never goes near the blob store, which was always the real
   * protection; private access was the second lock, not the first. What it
   * cannot keep is a guessable path, so the fallback turns on
   * addRandomSuffix: a public store plus `store-backups/<timestamp>.bin`
   * would let anyone who knows the hostname pull the ciphertext down and
   * work on it offline. The hostname is public already: it is on every
   * photo in the Member Book.
   *
   * Making the store private in the Vercel dashboard removes the fallback
   * automatically, with no code change.
   */
  const common = {
    contentType: 'application/octet-stream',
    // A backup that a CDN is still serving after it was pruned is not
    // pruned. These are read by hand, perhaps twice a year.
    cacheControlMaxAge: 0,
  } as const

  let access: BlobAccess = 'private'
  let landedAt = pathname
  try {
    await put(pathname, payload, { ...common, access: 'private', addRandomSuffix: false })
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    if (!/private access on a public store/i.test(msg)) throw e
    access = 'public'
    const res = await put(pathname, payload, { ...common, access: 'public', addRandomSuffix: true })
    landedAt = res.pathname
  }

  // Prune oldest first. Pathnames sort chronologically because the
  // timestamp is ISO-8601 with fixed-width fields.
  try {
    const { blobs } = await list({ prefix: PREFIX })
    const sorted = blobs
      .map(b => ({ pathname: b.pathname, url: b.url }))
      .sort((a, b) => (a.pathname < b.pathname ? -1 : 1))
    const excess = sorted.length - KEEP
    for (let i = 0; i < excess; i++) await del(sorted[i].url)
  } catch {
    // A failed prune costs pennies of storage. It must not fail the backup
    // that already landed.
  }

  return { pathname: landedAt, sizeBytes: payload.length, savedAt, access }
}

export interface BackupHealth {
  configured: boolean
  /** Why it is not configured, when it is not. */
  reason?: string
  count: number
  /** 'public' means the store refused private access; the bytes are still
   *  AES-256-GCM and the path carries a random suffix. */
  access?: BlobAccess
  newest?: { pathname: string; sizeBytes: number; uploadedAt: string; ageHours: number }
  oldest?: { pathname: string; uploadedAt: string }
  /** Only when a verify was asked for: proof the newest one reads back. */
  verified?: {
    ok: boolean
    error?: string
    plaintextBytes?: number
    people?: number
    accounts?: number
    teamMemberships?: number
  }
}

/**
 * Is there a backup, and does it actually open?
 *
 * A backup nobody has ever read back is a rumour. The nightly cron writes
 * these and reports success, but success there only means `put` returned —
 * it says nothing about whether the bytes decrypt, which is the only
 * question that matters on the day it is needed. `verify` decrypts the
 * newest one and reports counts, never contents.
 *
 * Listing is cheap. Verifying downloads a snapshot, so it is opt-in.
 */
export async function inspectBlobBackups(verify = false): Promise<BackupHealth> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return { configured: false, reason: 'BLOB_READ_WRITE_TOKEN is not set', count: 0 }
  }
  const key = readKey()
  if (!key) {
    return {
      configured: false,
      reason: 'BACKUP_ENCRYPTION_KEY is missing or is not 32 bytes of hex',
      count: 0,
    }
  }

  const { list, get } = await import('@vercel/blob')
  const { blobs } = await list({ prefix: PREFIX })
  const sorted = [...blobs].sort((a, b) => (a.pathname < b.pathname ? 1 : -1))
  if (sorted.length === 0) {
    return { configured: true, count: 0, reason: 'No snapshots written yet' }
  }

  const newest = sorted[0]
  const health: BackupHealth = {
    configured: true,
    count: sorted.length,
    // Private writes land at exactly store-backups/<iso>.bin. The public
    // fallback adds a random suffix, so the name is the one honest record
    // of which lock the store allowed.
    access: /^store-backups\/[0-9TZ:.\-]+\.bin$/.test(newest.pathname) ? 'private' : 'public',
    newest: {
      pathname: newest.pathname,
      sizeBytes: newest.size,
      uploadedAt: newest.uploadedAt.toISOString(),
      ageHours: Math.round((Date.now() - newest.uploadedAt.getTime()) / 36e5),
    },
    oldest: {
      pathname: sorted[sorted.length - 1].pathname,
      uploadedAt: sorted[sorted.length - 1].uploadedAt.toISOString(),
    },
  }
  if (!verify) return health

  try {
    // Written private where the store allows it and public where it does
    // not, so a reader that assumes one mode fails on half the stores.
    // Note that `access` here is not an assertion: a private read of a
    // public blob succeeds, so which call answers says nothing about the
    // store. The pathname does, because our own writer only adds a random
    // suffix on the public fallback (see writeBlobBackup).
    const res =
      (await get(newest.pathname, { access: 'private' }).catch(() => null)) ??
      (await get(newest.pathname, { access: 'public' }))
    if (!res || res.statusCode !== 200) {
      throw new Error(`Blob read returned ${res?.statusCode ?? 'nothing'}`)
    }
    const sealed = Buffer.from(await new Response(res.stream).arrayBuffer())
    const json = decryptSnapshot(sealed, key)
    const parsed = JSON.parse(json) as Record<string, unknown[]>
    health.verified = {
      ok: true,
      plaintextBytes: Buffer.byteLength(json),
      people: parsed.people?.length ?? 0,
      accounts: parsed.accounts?.length ?? 0,
      teamMemberships: parsed.teamMemberships?.length ?? 0,
    }
  } catch (e) {
    health.verified = { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
  return health
}
