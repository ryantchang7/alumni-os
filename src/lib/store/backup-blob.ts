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

export interface BlobBackupResult {
  pathname: string
  sizeBytes: number
  savedAt: string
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

  await put(pathname, payload, {
    access: 'private',
    addRandomSuffix: false,
    contentType: 'application/octet-stream',
    // A backup that a CDN is still serving after it was pruned is not
    // pruned. These are read by hand, perhaps twice a year.
    cacheControlMaxAge: 0,
  })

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

  return { pathname, sizeBytes: payload.length, savedAt }
}
