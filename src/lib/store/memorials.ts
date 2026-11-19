/**
 * Store access for memorials and for alumni-supplied history.
 *
 * A separate module from local-store.ts, which is already 3,700 lines and
 * should not grow by another two hundred for a feature that touches two
 * arrays. It imports readStore/mutateStore from there, one direction only.
 *
 * Both arrays are optional on the Store, because every store written
 * before 2026-11-18 lacks them. Every read here tolerates undefined rather
 * than assuming a migration ran, which is the same rule the roster
 * corrections and captaincies follow.
 */

import { readStore, mutateStore } from './local-store'
import type { MemorialRecord, HistoryContribution } from './types'
import type { MemorialOverride } from '@/lib/member-book/in-memoriam'

/** Newest 400 contributions are kept. The store is one blob and it has
 *  been suspended once for bandwidth; an unbounded queue is how that
 *  happens again. */
const CONTRIBUTION_CAP = 400

// ── Memorials ──────────────────────────────────────────────────────────

/**
 * Every memorial row that affects rendering, keyed by Member Book id.
 *
 * Approved AND declined are both returned, because a declined row is not
 * a no-op: it suppresses a committed memorial, which is how a memorial
 * published for the wrong person comes down without a deploy.
 */
export async function getMemorialOverrides(
  teamId: string,
): Promise<Map<string, MemorialOverride>> {
  const store = await readStore()
  const out = new Map<string, MemorialOverride>()
  const rows = (store.memorials ?? [])
    .filter(m => m.teamId === teamId && m.status !== 'pending')
    .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
  for (const m of rows) out.set(m.memberId, toOverride(m))
  return out
}

function toOverride(m: MemorialRecord): MemorialOverride {
  return {
    status: m.status,
    diedYear: m.diedYear,
    diedOn: m.diedOn,
    ageAtDeath: m.ageAtDeath,
    life: m.life,
    achievements: m.achievements,
    memories: m.memories,
    contributedBy: m.contributedBy,
    photoUrl: m.photoUrl,
    sourceText: m.sourceText,
    uncertain: m.uncertain,
    setByEmail: m.setByEmail,
  }
}

/** Submissions waiting on a human, keyed by Member Book id. */
export async function getPendingMemorials(
  teamId: string,
): Promise<Map<string, MemorialRecord>> {
  const store = await readStore()
  const out = new Map<string, MemorialRecord>()
  for (const m of store.memorials ?? []) {
    if (m.teamId === teamId && m.status === 'pending') out.set(m.memberId, m)
  }
  return out
}

export async function listMemorials(teamId: string): Promise<MemorialRecord[]> {
  const store = await readStore()
  return (store.memorials ?? [])
    .filter(m => m.teamId === teamId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export interface MemorialInput {
  teamId: string
  memberId: string
  displayName: string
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
  setByEmail: string
  status: 'pending' | 'approved' | 'declined'
  requestedByAccountId?: string
  requestedByName?: string
}

/**
 * One upsert path, so a member submission and a founder entry cannot
 * diverge in shape. A second submission for the same card replaces the
 * first rather than queueing twice: two people remembering the same
 * teammate is a likely thing, and two pending rows for one person is a
 * reviewing problem, not a record.
 *
 * The one asymmetry: a member submission never overwrites an approved
 * row. Once a memorial is live, changing it is a founder action.
 */
export async function upsertMemorial(
  input: MemorialInput,
): Promise<{ row: MemorialRecord | null; conflict?: string }> {
  return mutateStore(store => {
    const rows = (store.memorials ??= [])
    const now = new Date().toISOString()
    const idx = rows.findIndex(
      m => m.teamId === input.teamId && m.memberId === input.memberId,
    )
    const isMemberSubmission = input.status === 'pending'

    if (idx !== -1 && isMemberSubmission && rows[idx].status === 'approved') {
      return {
        row: rows[idx],
        conflict: 'This memorial is already published. Send a correction instead.',
      }
    }

    const base: MemorialRecord =
      idx === -1
        ? {
            id: crypto.randomUUID(),
            teamId: input.teamId,
            memberId: input.memberId,
            displayName: input.displayName,
            status: input.status,
            setByEmail: input.setByEmail,
            createdAt: now,
            updatedAt: now,
          }
        : rows[idx]

    const next: MemorialRecord = {
      ...base,
      displayName: input.displayName,
      diedYear: input.diedYear ?? base.diedYear,
      diedOn: input.diedOn ?? base.diedOn,
      ageAtDeath: input.ageAtDeath ?? base.ageAtDeath,
      life: input.life?.length ? input.life : base.life,
      achievements: input.achievements?.length ? input.achievements : base.achievements,
      memories: input.memories?.length ? input.memories : base.memories,
      contributedBy: input.contributedBy ?? base.contributedBy,
      photoUrl: input.photoUrl ?? base.photoUrl,
      sourceText: input.sourceText ?? base.sourceText,
      uncertain: input.uncertain ?? base.uncertain,
      status: input.status,
      setByEmail: input.setByEmail,
      requestedByAccountId: input.requestedByAccountId ?? base.requestedByAccountId,
      requestedByName: input.requestedByName ?? base.requestedByName,
      reviewedByEmail:
        input.status === 'approved' ? input.setByEmail : base.reviewedByEmail,
      reviewedAt: input.status === 'approved' ? now : base.reviewedAt,
      updatedAt: now,
    }

    if (idx === -1) rows.push(next)
    else rows[idx] = next
    return { row: next }
  })
}

export async function reviewMemorial(input: {
  memorialId: string
  approve: boolean
  reviewedByEmail: string
  reviewNote?: string
}): Promise<MemorialRecord | null> {
  return mutateStore(store => {
    const rows = (store.memorials ??= [])
    const idx = rows.findIndex(m => m.id === input.memorialId)
    if (idx === -1) return null
    const now = new Date().toISOString()
    rows[idx] = {
      ...rows[idx],
      status: input.approve ? 'approved' : 'declined',
      reviewedByEmail: input.reviewedByEmail,
      reviewedAt: now,
      reviewNote: input.reviewNote ?? rows[idx].reviewNote,
      updatedAt: now,
    }
    return rows[idx]
  })
}

// ── Alumni history contributions ───────────────────────────────────────

export async function createHistoryContribution(input: {
  teamId: string
  kind: HistoryContribution['kind']
  program?: 'mens' | 'womens'
  period?: string
  message: string
  aboutMemberId?: string
  photoUrls?: string[]
  accountId?: string
  name: string
  email?: string
  mayPublish?: boolean
}): Promise<HistoryContribution> {
  return mutateStore(store => {
    const now = new Date().toISOString()
    const row: HistoryContribution = {
      id: crypto.randomUUID(),
      teamId: input.teamId,
      kind: input.kind,
      program: input.program,
      period: input.period,
      message: input.message,
      aboutMemberId: input.aboutMemberId,
      photoUrls: input.photoUrls?.length ? input.photoUrls : undefined,
      accountId: input.accountId,
      name: input.name,
      email: input.email,
      mayPublish: input.mayPublish,
      status: 'new',
      createdAt: now,
      updatedAt: now,
    }
    const rows = (store.historyContributions ??= [])
    rows.push(row)
    if (rows.length > CONTRIBUTION_CAP) {
      // Drop the oldest ARCHIVED rows first, so a full queue never loses
      // something nobody has read yet.
      const archived = rows
        .map((r, i) => ({ r, i }))
        .filter(x => x.r.status === 'archived' || x.r.status === 'applied')
        .sort((a, b) => a.r.createdAt.localeCompare(b.r.createdAt))
      let over = rows.length - CONTRIBUTION_CAP
      const drop = new Set<string>()
      for (const x of archived) {
        if (over-- <= 0) break
        drop.add(x.r.id)
      }
      if (drop.size) store.historyContributions = rows.filter(r => !drop.has(r.id))
    }
    return row
  })
}

export async function listHistoryContributions(
  teamId: string,
): Promise<HistoryContribution[]> {
  const store = await readStore()
  return (store.historyContributions ?? [])
    .filter(c => c.teamId === teamId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/** How many are waiting on a human. Drives the badge on the founder's nav. */
export async function countNewContributions(teamId: string): Promise<number> {
  const store = await readStore()
  return (store.historyContributions ?? []).filter(
    c => c.teamId === teamId && c.status === 'new',
  ).length
}

export async function reviewHistoryContribution(input: {
  contributionId: string
  status: HistoryContribution['status']
  reviewedByEmail: string
  reviewNote?: string
}): Promise<HistoryContribution | null> {
  return mutateStore(store => {
    const rows = (store.historyContributions ??= [])
    const idx = rows.findIndex(c => c.id === input.contributionId)
    if (idx === -1) return null
    const now = new Date().toISOString()
    rows[idx] = {
      ...rows[idx],
      status: input.status,
      reviewNote: input.reviewNote ?? rows[idx].reviewNote,
      reviewedByEmail: input.reviewedByEmail,
      reviewedAt: now,
      updatedAt: now,
    }
    return rows[idx]
  })
}
