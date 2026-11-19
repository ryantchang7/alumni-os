'use client'

/**
 * How a teammate tells the Clubhouse that somebody has died.
 *
 * Collapsed behind one quiet line, because the question "has this member
 * passed away?" should not be sitting open on 427 cards, most of whose
 * owners are alive and some of whom are reading their own.
 *
 * The form asks for the year and for how you know, and nothing else is
 * required. That pairing is the whole design: the year is what makes it a
 * record instead of a rumour, and "how you know" is what the founder
 * actually reads before agreeing. Everything after it is optional, because
 * the person most likely to fill this in is a seventy-year-old classmate
 * on a phone who found the card by accident, and a long form is how that
 * story never gets told.
 *
 * It promises, in the panel, that nothing appears until a human agrees.
 * That promise is kept by the route, not by this file: POST can only ever
 * write a pending row.
 */

import { useState } from 'react'

export default function MemorialTell({
  memberId,
  displayName,
  admin = false,
}: {
  memberId: string
  displayName: string
  admin?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [diedYear, setDiedYear] = useState('')
  const [diedOn, setDiedOn] = useState('')
  const [ageAtDeath, setAgeAtDeath] = useState('')
  const [sourceText, setSourceText] = useState('')
  const [life, setLife] = useState('')
  const [achievements, setAchievements] = useState('')
  const [memoryText, setMemoryText] = useState('')
  const [memoryFrom, setMemoryFrom] = useState('')
  const [uncertain, setUncertain] = useState('')

  const firstName = displayName.split(/\s+/)[0]

  async function submit() {
    setBusy(true)
    setError(null)
    try {
      const memories =
        memoryText.trim() && memoryFrom.trim()
          ? [{ text: memoryText.trim(), from: memoryFrom.trim() }]
          : undefined
      const res = await fetch('/api/player/memorial', {
        method: admin ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          memberId,
          diedYear: diedYear.trim(),
          diedOn: diedOn.trim() || undefined,
          ageAtDeath: ageAtDeath.trim() || undefined,
          sourceText: sourceText.trim() || undefined,
          life: life.trim() || undefined,
          achievements: achievements.trim() || undefined,
          memories,
          uncertain: uncertain.trim() || undefined,
        }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j?.error ?? `Could not send that (${res.status})`)
      setDone(true)
      if (admin) setTimeout(() => window.location.reload(), 900)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send that')
    } finally {
      setBusy(false)
    }
  }

  if (done) {
    return (
      <p className="text-[12.5px] text-[#2d6a4f] mt-3 leading-relaxed" data-testid="memorial-tell-done">
        {admin
          ? 'Published. Reloading the card…'
          : `Thank you for telling us. Nothing is public yet — Ryan will check it, and it will say you were the one who remembered ${firstName}.`}
      </p>
    )
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-3 text-[12px] text-ink-muted hover:text-[#990000] underline decoration-dotted underline-offset-2 transition-colors"
        data-testid="memorial-tell-open"
      >
        {admin ? `Write a memorial for ${firstName}` : `Has ${firstName} passed away?`}
      </button>
    )
  }

  const label = 'block text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted mb-1.5'
  const field =
    'w-full bg-white border border-[#0a1628]/15 rounded-lg px-3 py-2 text-[13.5px] text-[#0a1628] placeholder:text-[#0a1628]/35 focus:outline-none focus:border-[#c8a84b]'

  return (
    <div
      className="mt-4 bg-[#fdfcf9] border border-[#0a1628]/12 rounded-xl px-4 py-4"
      data-testid="memorial-tell"
    >
      <p className="text-[13.5px] text-[#0a1628] leading-relaxed">
        {admin
          ? `Writing a memorial for ${displayName}. This publishes when you save it.`
          : `If ${firstName} has died, tell us and we will remember them here properly. Nothing you write appears on the site until Ryan has checked it.`}
      </p>

      <div className="grid grid-cols-2 gap-3 mt-4">
        <div>
          <label className={label} htmlFor="mem-year">
            Year *
          </label>
          <input
            id="mem-year"
            className={field}
            inputMode="numeric"
            placeholder="2022"
            value={diedYear}
            onChange={e => setDiedYear(e.target.value)}
          />
        </div>
        <div>
          <label className={label} htmlFor="mem-age">
            Age, if you know
          </label>
          <input
            id="mem-age"
            className={field}
            inputMode="numeric"
            placeholder="70"
            value={ageAtDeath}
            onChange={e => setAgeAtDeath(e.target.value)}
          />
        </div>
      </div>

      <div className="mt-3">
        <label className={label} htmlFor="mem-on">
          The date, if you know it
        </label>
        <input
          id="mem-on"
          className={field}
          placeholder="18 January 2022"
          value={diedOn}
          onChange={e => setDiedOn(e.target.value)}
        />
      </div>

      <div className="mt-3">
        <label className={label} htmlFor="mem-source">
          How you know *
        </label>
        <textarea
          id="mem-source"
          className={field}
          rows={2}
          placeholder="An obituary, a note from the family, a classmate who told you. A link is perfect if you have one."
          value={sourceText}
          onChange={e => setSourceText(e.target.value)}
        />
      </div>

      <div className="mt-3">
        <label className={label} htmlFor="mem-life">
          About them
        </label>
        <textarea
          id="mem-life"
          className={field}
          rows={4}
          placeholder="Where they grew up, what they did after Penn, who they left behind. A blank line starts a new paragraph."
          value={life}
          onChange={e => setLife(e.target.value)}
        />
      </div>

      <div className="mt-3">
        <label className={label} htmlFor="mem-ach">
          Golf, one line each
        </label>
        <textarea
          id="mem-ach"
          className={field}
          rows={3}
          placeholder={'Club champion at Plymouth, 1981\nPlayed the U.S. Amateur'}
          value={achievements}
          onChange={e => setAchievements(e.target.value)}
        />
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3">
        <div>
          <label className={label} htmlFor="mem-memory">
            Something you remember
          </label>
          <textarea
            id="mem-memory"
            className={field}
            rows={3}
            placeholder="A round, a habit, something they always said."
            value={memoryText}
            onChange={e => setMemoryText(e.target.value)}
          />
        </div>
        {memoryText.trim().length > 0 && (
          <div>
            <label className={label} htmlFor="mem-from">
              Who should it be credited to? *
            </label>
            <input
              id="mem-from"
              className={field}
              placeholder={"Jim O\u2019Leary, Penn 1973-1977"}
              value={memoryFrom}
              onChange={e => setMemoryFrom(e.target.value)}
            />
            <p className="text-[11.5px] text-ink-muted mt-1.5">
              A memory with nobody behind it cannot go on the page.
            </p>
          </div>
        )}
      </div>

      <div className="mt-3">
        <label className={label} htmlFor="mem-uncertain">
          Anything you are not sure of
        </label>
        <textarea
          id="mem-uncertain"
          className={field}
          rows={2}
          placeholder="If you think it is the right person but cannot swear to it, say so here. It gets printed, not hidden."
          value={uncertain}
          onChange={e => setUncertain(e.target.value)}
        />
      </div>

      {error && <p className="text-[12.5px] text-[#990000] mt-3">{error}</p>}

      <div className="flex items-center gap-3 mt-4">
        <button
          type="button"
          onClick={submit}
          disabled={busy || !diedYear.trim() || (!sourceText.trim() && !life.trim())}
          className="bg-[#0a1628] hover:bg-[#112240] text-white text-[11.5px] font-semibold uppercase tracking-[0.14em] px-4 py-2 rounded-lg transition-colors disabled:opacity-40"
          data-testid="memorial-tell-submit"
        >
          {busy ? 'Sending…' : admin ? 'Publish memorial' : 'Send this to Ryan'}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          disabled={busy}
          className="text-[11.5px] text-ink-muted hover:text-[#0a1628] disabled:opacity-50"
        >
          Cancel
        </button>
      </div>
    </div>
  )
}
