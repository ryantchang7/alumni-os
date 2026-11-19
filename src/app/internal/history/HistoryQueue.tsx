'use client'

/**
 * The queue for everything alumni have sent about the past.
 *
 * Four states and no "approve": nothing here publishes by being accepted,
 * because a contribution is prose and the record is structured. "Applied"
 * means a person read it and then typed the fact into the Member Book, a
 * roster correction or a memorial. The row is the receipt, not the record.
 *
 * Shows the email, because a contribution you cannot reply to is a dead
 * end, and half of these need one question answered before they are worth
 * anything. That is also why the email never leaves this page.
 */

import { useEffect, useState } from 'react'
import type { HistoryContribution } from '@/lib/store/types'

const KIND_LABEL: Record<string, string> = {
  roster: 'Roster',
  photo: 'Photograph',
  result: 'Result',
  story: 'Story',
  memorial: 'Memorial',
  correction: 'Correction',
  other: 'Other',
}

const STATUS_LABEL: Record<string, string> = {
  new: 'Unread',
  'in-progress': 'Working on it',
  applied: 'In the record',
  archived: 'Archived',
}

export default function HistoryQueue() {
  const [rows, setRows] = useState<HistoryContribution[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [filter, setFilter] = useState<'open' | 'all'>('open')

  async function load() {
    try {
      const res = await fetch('/api/player/history')
      const j = await res.json()
      if (!res.ok) throw new Error(j?.error ?? 'Could not load the queue')
      setRows(j.contributions ?? [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the queue')
    }
  }

  useEffect(() => {
    void load()
  }, [])

  async function setStatus(id: string, status: string) {
    setBusyId(id)
    try {
      const res = await fetch('/api/player/history', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contributionId: id, status }),
      })
      const j = await res.json()
      if (!res.ok) throw new Error(j?.error ?? 'Could not update that')
      setRows(prev => (prev ?? []).map(r => (r.id === id ? j.contribution : r)))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update that')
    } finally {
      setBusyId(null)
    }
  }

  if (error) return <p className="text-[13.5px] text-[#990000]">{error}</p>
  if (!rows) return <p className="text-[13.5px] text-ink-muted">Loading&hellip;</p>

  const shown =
    filter === 'open'
      ? rows.filter(r => r.status === 'new' || r.status === 'in-progress')
      : rows
  const newCount = rows.filter(r => r.status === 'new').length

  if (rows.length === 0) {
    return (
      <div data-testid="history-queue-empty">
        <p className="text-[14px] text-[#0a1628]">Nothing has come in yet.</p>
        <p className="text-[13px] text-ink-muted mt-2 leading-relaxed">
          The form is at <span className="font-mono text-[12px]">/tell-us</span>.
          It gets used when somebody is asked directly, which so far has meant
          a reply to the weekly note rather than a link on the site.
        </p>
      </div>
    )
  }

  return (
    <div data-testid="history-queue">
      <div className="flex items-center justify-between gap-4 mb-5">
        <p className="text-[13px] text-[#3d4a5c]">
          {newCount > 0 ? (
            <span className="text-[#990000] font-medium">
              {newCount} unread
            </span>
          ) : (
            'Nothing unread'
          )}
          <span className="text-ink-muted">{` · ${rows.length} in all`}</span>
        </p>
        <button
          type="button"
          onClick={() => setFilter(filter === 'open' ? 'all' : 'open')}
          className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-ink-muted hover:text-[#0a1628]"
        >
          {filter === 'open' ? 'Show everything' : 'Show only open'}
        </button>
      </div>

      <div className="space-y-4">
        {shown.map(row => (
          <article
            key={row.id}
            className="border border-[#0a1628]/12 rounded-xl px-4 py-4 bg-white"
            data-testid="history-queue-row"
          >
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div>
                <p className="text-[14px] text-[#0a1628] font-medium">
                  {row.name}
                  {row.email && (
                    <a
                      href={`mailto:${row.email}`}
                      className="ml-2 text-[12px] text-ink-muted hover:text-[#990000] font-normal"
                    >
                      {row.email}
                    </a>
                  )}
                </p>
                <p className="text-[11.5px] text-ink-muted mt-0.5">
                  {KIND_LABEL[row.kind] ?? row.kind}
                  {row.program ? ` · ${row.program === 'mens' ? "Men's" : "Women's"}` : ''}
                  {row.period ? ` · ${row.period}` : ''}
                  {' · '}
                  {new Date(row.createdAt).toLocaleDateString()}
                </p>
              </div>
              <span
                className={`text-[10px] font-semibold uppercase tracking-[0.14em] px-2.5 py-1 rounded-full whitespace-nowrap ${
                  row.status === 'new'
                    ? 'text-[#990000] bg-[#990000]/8 border border-[#990000]/25'
                    : row.status === 'applied'
                      ? 'text-[#2d6a4f] bg-[#2d6a4f]/8 border border-[#2d6a4f]/25'
                      : 'text-ink-muted bg-[#0a1628]/5 border border-[#0a1628]/12'
                }`}
              >
                {STATUS_LABEL[row.status] ?? row.status}
              </span>
            </div>

            <p className="text-[13.5px] text-[#0a1628] leading-[1.7] mt-3 whitespace-pre-wrap">
              {row.message}
            </p>

            {row.aboutMemberId && (
              <a
                href={`/member-book/${encodeURIComponent(row.aboutMemberId)}`}
                className="inline-block text-[12px] text-[#990000] underline decoration-[#c8a84b]/60 mt-2.5"
              >
                Their card &rarr;
              </a>
            )}

            {row.mayPublish === false && (
              <p className="text-[12px] text-[#990000] mt-2.5">
                Ask before publishing anything of theirs.
              </p>
            )}
            {row.mayPublish === true && (
              <p className="text-[12px] text-[#2d6a4f] mt-2.5">
                Cleared to publish with their name on it.
              </p>
            )}

            <div className="flex items-center gap-3 mt-4 flex-wrap">
              {row.status !== 'in-progress' && row.status !== 'applied' && (
                <button
                  type="button"
                  disabled={busyId === row.id}
                  onClick={() => setStatus(row.id, 'in-progress')}
                  className="text-[11px] font-semibold uppercase tracking-[0.14em] border border-[#0a1628]/25 hover:border-[#0a1628]/50 px-3 py-1.5 rounded-lg disabled:opacity-50"
                >
                  Working on it
                </button>
              )}
              {row.status !== 'applied' && (
                <button
                  type="button"
                  disabled={busyId === row.id}
                  onClick={() => setStatus(row.id, 'applied')}
                  className="text-[11px] font-semibold uppercase tracking-[0.14em] bg-[#0a1628] hover:bg-[#112240] text-white px-3 py-1.5 rounded-lg disabled:opacity-50"
                >
                  In the record
                </button>
              )}
              {row.status !== 'archived' && (
                <button
                  type="button"
                  disabled={busyId === row.id}
                  onClick={() => setStatus(row.id, 'archived')}
                  className="text-[11px] text-ink-muted hover:text-[#990000] disabled:opacity-50"
                >
                  Archive
                </button>
              )}
            </div>
          </article>
        ))}
      </div>

      {shown.length === 0 && (
        <p className="text-[13.5px] text-ink-muted">
          Nothing open. Everything that came in has been dealt with.
        </p>
      )}
    </div>
  )
}
