'use client'

/**
 * The two things /privacy promises, as buttons instead of an email address.
 *
 * Deletion shows the real plan first, computed by the same code that
 * performs it, so nobody confirms against a description that might be out
 * of date. The word has to be typed, and afterwards the session is ended
 * rather than left pointing at a row that no longer exists.
 */

import { useState } from 'react'
import Link from 'next/link'
import { signOut } from 'next-auth/react'
import { ArrowLeft, Download, Loader2 } from 'lucide-react'

interface Erasure {
  removed: { label: string; count: number; why: string }[]
  anonymised: { label: string; count: number; why: string }[]
  kept: { label: string; why: string }[]
}

export default function PrivacyControlsClient() {
  const [plan, setPlan] = useState<Erasure | null>(null)
  const [loading, setLoading] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [typed, setTyped] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function loadPlan() {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/account/delete', { cache: 'no-store' })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error ?? 'Could not work out what would be deleted.')
        return
      }
      setPlan(data.plan as Erasure)
    } catch {
      setError('Could not reach the server.')
    } finally {
      setLoading(false)
    }
  }

  async function reallyDelete() {
    setDeleting(true)
    setError(null)
    try {
      const res = await fetch('/api/account/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: typed }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error ?? 'Deletion failed.')
        setDeleting(false)
        return
      }
      await signOut({ callbackUrl: '/?deleted=1' })
    } catch {
      setError('Deletion failed.')
      setDeleting(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#fbf9f6] px-6 sm:px-8 py-10">
      <div className="max-w-[760px] mx-auto">
        <Link
          href="/account/profile"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-[#0a1628] mb-6"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Your profile
        </Link>

        <h1 className="text-3xl font-medium font-heading text-[#0a1628] mb-2">Your data</h1>
        <p className="text-sm text-ink-muted leading-relaxed mb-10 max-w-xl">
          Everything the Clubhouse holds about you, and what happens to it if you
          want out. You can also just{' '}
          <Link href="/privacy" className="text-[#990000] hover:underline">
            read the privacy policy
          </Link>
          .
        </p>

        <section className="bg-white border border-[rgba(180,168,150,0.35)] rounded-xl p-6 mb-6">
          <h2 className="text-base font-semibold text-[#0a1628] mb-1.5">Download a copy</h2>
          <p className="text-sm text-[#3a4657] leading-relaxed mb-5">
            A single file with your account, your member card, your posts, comments,
            RSVPs, messages you sent, and everything else keyed to you. Opens or
            saves as JSON.
          </p>
          <a
            href="/api/account/export"
            className="inline-flex items-center gap-2 text-sm font-semibold bg-[#0a1628] text-white px-5 py-2.5 rounded-lg hover:bg-[#112240] transition-colors"
          >
            <Download className="w-4 h-4" /> Download my data
          </a>
        </section>

        <section className="bg-white border border-[#990000]/25 rounded-xl p-6">
          <h2 className="text-base font-semibold text-[#0a1628] mb-1.5">Delete your account</h2>
          <p className="text-sm text-[#3a4657] leading-relaxed mb-5">
            This cannot be undone. Have a look at exactly what happens first, which
            is worked out from your actual data rather than described in general.
          </p>

          {!plan && (
            <button
              type="button"
              onClick={loadPlan}
              disabled={loading}
              className="inline-flex items-center gap-2 text-sm font-semibold border border-[#990000] text-[#990000] px-5 py-2.5 rounded-lg hover:bg-[#990000] hover:text-white transition-colors disabled:opacity-50"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {loading ? 'Working it out…' : 'Show me what would happen'}
            </button>
          )}

          {plan && (
            <div className="space-y-6">
              <Group
                title="Deleted"
                rows={plan.removed.map(r => ({ head: `${r.label} (${r.count})`, body: r.why }))}
                empty="Nothing to delete."
              />
              <Group
                title="Kept, with your name taken off"
                rows={plan.anonymised.map(r => ({ head: `${r.label} (${r.count})`, body: r.why }))}
                empty="Nothing of yours is in anyone else's threads."
              />
              <Group
                title="Left alone"
                rows={plan.kept.map(r => ({ head: r.label, body: r.why }))}
                empty=""
              />

              <div className="pt-2 border-t border-[rgba(180,168,150,0.35)]">
                <label className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-muted mb-2 mt-5">
                  Type DELETE to confirm
                </label>
                <div className="flex flex-wrap gap-3">
                  <input
                    value={typed}
                    onChange={e => setTyped(e.target.value)}
                    placeholder="DELETE"
                    className="border border-[rgba(180,168,150,0.5)] rounded-lg px-3.5 py-2.5 text-sm bg-white w-40"
                  />
                  <button
                    type="button"
                    disabled={typed.trim().toUpperCase() !== 'DELETE' || deleting}
                    onClick={reallyDelete}
                    className="inline-flex items-center gap-2 text-sm font-semibold bg-[#990000] text-white px-5 py-2.5 rounded-lg disabled:opacity-40"
                  >
                    {deleting && <Loader2 className="w-4 h-4 animate-spin" />}
                    {deleting ? 'Deleting…' : 'Delete my account'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {error && <p className="text-sm text-[#990000] font-medium mt-4">{error}</p>}
        </section>

        <p className="text-xs text-ink-muted leading-relaxed mt-8">
          Would rather a person did it? Email{' '}
          <a href="mailto:rtchang@upenn.edu" className="text-[#990000] hover:underline">
            rtchang@upenn.edu
          </a>{' '}
          and Ryan will run exactly the same thing for you.
        </p>
      </div>
    </div>
  )
}

function Group({
  title,
  rows,
  empty,
}: {
  title: string
  rows: { head: string; body: string }[]
  empty: string
}) {
  if (rows.length === 0 && !empty) return null
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-ink-muted mb-3">
        {title}
      </p>
      {rows.length === 0 ? (
        <p className="text-sm text-ink-muted">{empty}</p>
      ) : (
        <ul className="space-y-2.5">
          {rows.map(r => (
            <li key={r.head} className="text-sm leading-snug">
              <span className="font-semibold text-[#0a1628]">{r.head}</span>
              <span className="block text-[12.5px] text-ink-muted mt-0.5">{r.body}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
