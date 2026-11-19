'use client'

/**
 * Somebody says this member has died. Nothing is public until a human agrees.
 *
 * Sits on the card, like the captaincy review, and for a sharper version of
 * the same reason: the card holds the letter seasons, the class year and the
 * hometown, which is most of what you need to tell two men with the same
 * name apart. A reviewer working from a queue of names has none of it.
 *
 * Approve is deliberately the quieter button here. Everywhere else on this
 * site the primary action is the one the founder came to do; here the
 * primary action is to go and check.
 */

import { useState } from 'react'

/**
 * Two things can be waiting: a row a member submitted, which is reviewed by
 * id, and a memorial committed in the repository as a draft, which has no
 * row yet and is published by writing one. Same decision, same buttons,
 * two different writes — so the caller passes whichever it has.
 */
export default function MemorialReview({
  memorialId,
  memberId,
  displayName,
  requestedByName,
  diedYear,
  diedOn,
  sourceText,
  life,
}: {
  /** A pending submission. Reviewed in place. */
  memorialId?: string
  /** A committed draft. Publishing it writes an approved row for this card. */
  memberId?: string
  displayName: string
  requestedByName?: string
  diedYear?: number
  diedOn?: string
  sourceText?: string
  life?: readonly string[]
}) {
  const [busy, setBusy] = useState<'approve' | 'decline' | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)

  async function review(approve: boolean) {
    setBusy(approve ? 'approve' : 'decline')
    setError(null)
    try {
      // A committed draft has no row to review, so publishing it writes
      // one. The resolver then reads the repository text underneath it,
      // which is why the year is the only field sent.
      const res = await fetch('/api/player/memorial', {
        method: memorialId ? 'PATCH' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          memorialId
            ? { memorialId, approve }
            : { memberId, diedYear, decline: !approve },
        ),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j?.error ?? `Could not do that (${res.status})`)
      setDone(
        approve
          ? 'Published. Reloading the card…'
          : 'Declined. Nothing was published, and nothing will be.',
      )
      if (approve) setTimeout(() => window.location.reload(), 900)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not do that')
    } finally {
      setBusy(null)
    }
  }

  if (done) {
    return (
      <p className="text-[12.5px] text-[#2d6a4f] mt-3" data-testid="memorial-review-done">
        {done}
      </p>
    )
  }

  return (
    <div
      className="mt-4 bg-white border border-[#990000]/35 rounded-xl px-4 py-4"
      data-testid="memorial-review"
    >
      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#990000] mb-2">
        Check this before you agree
      </p>
      <p className="text-[13.5px] text-[#0a1628] leading-relaxed">
        {requestedByName ?? 'A member'} says {displayName} has died
        {diedOn ? ` on ${diedOn}` : diedYear ? ` in ${diedYear}` : ''}.
      </p>
      {sourceText && (
        <p className="text-[12.5px] text-[#3d4a5c] leading-relaxed mt-2">
          <span className="text-ink-muted">How they know: </span>
          {sourceText}
        </p>
      )}
      {life && life.length > 0 && (
        <div className="mt-2.5 space-y-2 max-h-[220px] overflow-y-auto">
          {life.map((p, i) => (
            <p key={i} className="text-[12.5px] text-[#3d4a5c] leading-relaxed">
              {p}
            </p>
          ))}
        </div>
      )}
      <p className="text-[12px] text-ink-muted mt-3 leading-relaxed">
        Approving puts a memorial on this card, where anyone including their
        family can read it. Find it in an obituary, a Section notice or a
        classmate first. If you ever need it gone, decline it and it comes
        straight back down.
      </p>
      {error && <p className="text-[12.5px] text-[#990000] mt-2.5">{error}</p>}
      <div className="flex items-center gap-3 mt-3.5">
        {confirming ? (
          <button
            type="button"
            onClick={() => review(true)}
            disabled={busy !== null}
            className="bg-[#990000] hover:bg-[#7a0000] text-white text-[11.5px] font-semibold uppercase tracking-[0.14em] px-4 py-2 rounded-lg transition-colors disabled:opacity-50"
            data-testid="memorial-review-confirm"
          >
            {busy === 'approve' ? 'Publishing…' : 'Yes, I checked. Publish it'}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            disabled={busy !== null}
            className="border border-[#0a1628]/25 hover:border-[#0a1628]/50 text-[#0a1628] text-[11.5px] font-semibold uppercase tracking-[0.14em] px-4 py-2 rounded-lg transition-colors disabled:opacity-50"
          >
            Approve
          </button>
        )}
        <button
          type="button"
          onClick={() => review(false)}
          disabled={busy !== null}
          className="text-[11.5px] text-ink-muted hover:text-[#990000] disabled:opacity-50"
        >
          {busy === 'decline' ? 'Declining…' : 'Decline'}
        </button>
      </div>
    </div>
  )
}
