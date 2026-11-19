/**
 * Where what alumni send about the past waits for a person.
 *
 * Paired with the memorial queue, which is NOT here: a pending memorial is
 * reviewed on the card of the person it is about, because the card holds
 * the letter seasons and the class year that tell two men with the same
 * name apart. This page links to those cards instead of duplicating the
 * decision somewhere with less context.
 */

import Link from 'next/link'
import { requireFounderOr404 } from '@/lib/auth/founder-page-gate'
import { getTeamBySlug } from '@/lib/store/local-store'
import { listMemorials } from '@/lib/store/memorials'
import { allCommittedMemorials } from '@/lib/member-book/in-memoriam'
import HistoryQueue from './HistoryQueue'

export const dynamic = 'force-dynamic'

const TEAM_SLUG = 'penn-mens-golf'

export default async function InternalHistoryPage() {
  await requireFounderOr404()

  const team = await getTeamBySlug(TEAM_SLUG)
  const memorials = team ? await listMemorials(team.id) : []
  const pending = memorials.filter(m => m.status === 'pending')
  const published = memorials.filter(m => m.status === 'approved')
  const drafts = allCommittedMemorials().filter(m => m.status === 'draft')

  return (
    <div className="min-h-screen bg-[#fbf9f6]">
      <div className="bg-[#0a1628] px-8 pt-10 pb-14">
        <div className="max-w-[1320px] mx-auto">
          <Link
            href="/internal"
            className="text-xs text-gray-400 hover:text-gray-200 mb-3 inline-block"
          >
            &larr; Internal
          </Link>
          <p className="text-xs text-gray-400 uppercase tracking-widest mb-3">Captain</p>
          <h1 className="text-white text-2xl font-semibold tracking-tight">
            What alumni have told us
          </h1>
          <p className="text-gray-400 text-sm mt-2 max-w-2xl">
            Rosters Penn never printed, photographs, corrections, and memorials.
            Nothing here is published by being accepted. You read it, then you
            put it into the record yourself.
          </p>
        </div>
      </div>

      <div className="max-w-[1320px] mx-auto px-8">
        <div className="-mt-5 relative z-10 pb-16 space-y-6">
          {/* Memorials first. Everything on this page can wait a week; a
              memorial sitting unread is the one that cannot. */}
          {(pending.length > 0 || drafts.length > 0) && (
            <div
              className="bg-white border border-[#990000]/30 rounded-xl p-6"
              style={{ boxShadow: '0 1px 3px rgba(10,22,40,0.06), 0 4px 12px rgba(10,22,40,0.04)' }}
              data-testid="internal-memorial-waiting"
            >
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#990000] mb-3">
                Memorials waiting on you
              </p>
              <ul className="space-y-2.5">
                {pending.map(m => (
                  <li key={m.id} className="text-[13.5px] text-[#0a1628]">
                    <Link
                      href={`/member-book/${encodeURIComponent(m.memberId)}`}
                      className="underline decoration-[#c8a84b]/60"
                    >
                      {m.displayName}
                    </Link>
                    <span className="text-ink-muted">
                      {m.requestedByName ? ` · ${m.requestedByName} sent it` : ''}
                      {m.diedYear ? ` · ${m.diedYear}` : ''}
                    </span>
                  </li>
                ))}
                {drafts.map(m => (
                  <li key={m.memberId} className="text-[13.5px] text-[#0a1628]">
                    <Link
                      href={`/member-book/${encodeURIComponent(m.memberId)}`}
                      className="underline decoration-[#c8a84b]/60"
                    >
                      {m.memberId}
                    </Link>
                    <span className="text-ink-muted">
                      {` · written and sourced, not published · ${m.diedYear}`}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="text-[12px] text-ink-muted mt-3.5 leading-relaxed">
                Each one is decided on their own card, where the letter
                seasons and the class year are, because that is what tells
                two men with the same name apart.
              </p>
            </div>
          )}

          {published.length > 0 && (
            <div
              className="bg-white border border-[rgba(180,168,150,0.35)] rounded-xl p-6"
              style={{ boxShadow: '0 1px 3px rgba(10,22,40,0.06), 0 4px 12px rgba(10,22,40,0.04)' }}
            >
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-muted mb-3">
                Remembered on the site
              </p>
              <ul className="space-y-2">
                {published.map(m => (
                  <li key={m.id} className="text-[13.5px] text-[#0a1628]">
                    <Link
                      href={`/member-book/${encodeURIComponent(m.memberId)}`}
                      className="underline decoration-[#c8a84b]/60"
                    >
                      {m.displayName}
                    </Link>
                    <span className="text-ink-muted">
                      {m.diedYear ? ` · ${m.diedYear}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="text-[12px] text-ink-muted mt-3.5">
                If one of these is ever wrong, declining it on the card takes
                it down immediately.
              </p>
            </div>
          )}

          <div
            className="bg-white border border-[rgba(180,168,150,0.35)] rounded-xl p-6"
            style={{ boxShadow: '0 1px 3px rgba(10,22,40,0.06), 0 4px 12px rgba(10,22,40,0.04)' }}
          >
            <HistoryQueue />
          </div>
        </div>
      </div>
    </div>
  )
}
