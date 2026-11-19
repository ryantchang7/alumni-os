'use client'

/**
 * The form for everything Penn never published.
 *
 * Deliberately one box with a few labels around it rather than a schema.
 * What arrives through this will be a paragraph like "I played with Burt
 * in 86 and 87, Dave Posnick was there too, I think Rich captained one of
 * those years" — three facts, two spellings and a maybe, in one sentence.
 * Any form that tried to capture that as fields would reject it, and the
 * sentence is worth more than the fields.
 *
 * So the structure here is only what makes the queue triageable: what kind
 * of thing it is, roughly when, which program, and whether we may publish
 * it. The knowledge stays prose and a human reads it.
 */

import { useState } from 'react'

const KINDS: Array<{ id: string; label: string; hint: string }> = [
  { id: 'roster', label: 'Who was on a team', hint: 'Names from a season Penn never printed' },
  { id: 'story', label: 'Something that happened', hint: 'A season, a trip, a match' },
  { id: 'photo', label: 'A photograph', hint: 'Email it and we will add it' },
  { id: 'result', label: 'A result or a score', hint: 'A tournament, a match, a finish' },
  { id: 'memorial', label: 'Somebody who has died', hint: 'So we can remember them properly' },
  { id: 'correction', label: 'Something here is wrong', hint: 'Years, spelling, the wrong person' },
]

export default function HistoryContribute({
  signedIn,
  defaultKind,
  aboutMemberId,
  aboutName,
  defaultName,
}: {
  signedIn: boolean
  defaultKind?: string
  aboutMemberId?: string
  aboutName?: string
  defaultName?: string
}) {
  const [kind, setKind] = useState(
    defaultKind && KINDS.some(k => k.id === defaultKind) ? defaultKind : 'roster',
  )
  const [program, setProgram] = useState<'' | 'mens' | 'womens'>('')
  const [period, setPeriod] = useState('')
  const [message, setMessage] = useState('')
  const [name, setName] = useState(defaultName ?? '')
  const [mayPublish, setMayPublish] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit() {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/player/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind,
          program: program || undefined,
          period: period.trim() || undefined,
          message: message.trim(),
          aboutMemberId,
          name: name.trim() || undefined,
          mayPublish: mayPublish === null ? undefined : mayPublish,
        }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j?.error ?? `Could not send that (${res.status})`)
      setDone(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send that')
    } finally {
      setBusy(false)
    }
  }

  const label = 'block text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted mb-1.5'
  const field =
    'w-full bg-white border border-[#0a1628]/15 rounded-lg px-3.5 py-2.5 text-[14px] text-[#0a1628] placeholder:text-[#0a1628]/35 focus:outline-none focus:border-[#c8a84b]'

  if (done) {
    return (
      <div
        className="bg-[#fdfcf9] border border-[#2d6a4f]/30 rounded-xl px-5 py-6"
        data-testid="history-contribute-done"
      >
        <p className="text-[15px] text-[#0a1628] leading-relaxed font-medium">
          Thank you. That is now in front of a person, not a database.
        </p>
        <p className="text-[13.5px] text-[#3d4a5c] leading-relaxed mt-2">
          Ryan reads these himself. If what you sent fills a gap, it goes into
          the Member Book with your name on it as the source, and you will hear
          back either way.
        </p>
      </div>
    )
  }

  if (!signedIn) {
    return (
      <div className="bg-[#fdfcf9] border border-[#0a1628]/12 rounded-xl px-5 py-6">
        <p className="text-[14px] text-[#0a1628] leading-relaxed">
          Sign in first and this form opens. It takes a Google account and
          nothing else, and you do not need a card in the Member Book to use
          it, which is the point: if Penn never printed your season, there is
          no card to claim yet.
        </p>
        <a
          href="/login?next=%2Ftell-us"
          className="inline-block mt-4 bg-[#0a1628] hover:bg-[#112240] text-white text-[11.5px] font-semibold uppercase tracking-[0.14em] px-5 py-2.5 rounded-lg transition-colors"
        >
          Sign in to tell us
        </a>
      </div>
    )
  }

  return (
    <div data-testid="history-contribute">
      <div>
        <p className={label}>What have you got?</p>
        <div className="grid sm:grid-cols-2 gap-2">
          {KINDS.map(k => (
            <button
              key={k.id}
              type="button"
              onClick={() => setKind(k.id)}
              className={`text-left px-3.5 py-2.5 rounded-lg border transition-colors ${
                kind === k.id
                  ? 'border-[#c8a84b] bg-[#c8a84b]/8'
                  : 'border-[#0a1628]/12 bg-white hover:border-[#0a1628]/30'
              }`}
            >
              <span className="block text-[13.5px] text-[#0a1628] font-medium">
                {k.label}
              </span>
              <span className="block text-[11.5px] text-ink-muted mt-0.5">
                {k.hint}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-3 mt-5">
        <div>
          <label className={label} htmlFor="hc-period">
            Roughly when?
          </label>
          <input
            id="hc-period"
            className={field}
            placeholder="1987, or the mid-90s, or I am not sure"
            value={period}
            onChange={e => setPeriod(e.target.value)}
          />
        </div>
        <div>
          <p className={label}>Which program?</p>
          <div className="flex gap-2">
            {(
              [
                ['', 'Not sure'],
                ['mens', "Men's"],
                ['womens', "Women's"],
              ] as const
            ).map(([val, text]) => (
              <button
                key={val}
                type="button"
                onClick={() => setProgram(val)}
                className={`px-3.5 py-2.5 rounded-lg border text-[13px] transition-colors ${
                  program === val
                    ? 'border-[#c8a84b] bg-[#c8a84b]/8 text-[#0a1628]'
                    : 'border-[#0a1628]/12 bg-white text-[#3d4a5c] hover:border-[#0a1628]/30'
                }`}
              >
                {text}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-5">
        <label className={label} htmlFor="hc-message">
          Tell us {aboutName ? `about ${aboutName}` : 'what you know'}
        </label>
        <textarea
          id="hc-message"
          className={field}
          rows={8}
          placeholder={
            'In your own words. Half-remembered is fine — "Rich or Rick, I think he captained 87" is more than Penn has printed, and a name spelled two ways is still a name.'
          }
          value={message}
          onChange={e => setMessage(e.target.value)}
        />
      </div>

      <div className="mt-4">
        <label className={label} htmlFor="hc-name">
          Your name, as it should be credited
        </label>
        <input
          id="hc-name"
          className={field}
          placeholder="Stacy Kress Politziner, Penn 1999-2003"
          value={name}
          onChange={e => setName(e.target.value)}
        />
      </div>

      <div className="mt-5 bg-[#fdfcf9] border border-[#0a1628]/10 rounded-xl px-4 py-3.5">
        <p className="text-[13px] text-[#0a1628] leading-relaxed">
          May we publish what you have sent, with your name on it?
        </p>
        <div className="flex gap-2 mt-2.5">
          {(
            [
              [true, 'Yes, publish it'],
              [false, 'Ask me first'],
            ] as const
          ).map(([val, text]) => (
            <button
              key={String(val)}
              type="button"
              onClick={() => setMayPublish(val)}
              className={`px-3.5 py-2 rounded-lg border text-[12.5px] transition-colors ${
                mayPublish === val
                  ? 'border-[#c8a84b] bg-[#c8a84b]/8 text-[#0a1628]'
                  : 'border-[#0a1628]/12 bg-white text-[#3d4a5c] hover:border-[#0a1628]/30'
              }`}
            >
              {text}
            </button>
          ))}
        </div>
        <p className="text-[11.5px] text-ink-muted mt-2.5 leading-relaxed">
          Either answer is a good answer. &ldquo;Ask me first&rdquo; means it
          is read and used to check the record, and nothing of yours appears
          until you say so.
        </p>
      </div>

      {error && <p className="text-[13px] text-[#990000] mt-4">{error}</p>}

      <button
        type="button"
        onClick={submit}
        disabled={busy || message.trim().length < 12}
        className="mt-5 bg-[#0a1628] hover:bg-[#112240] text-white text-[12px] font-semibold uppercase tracking-[0.14em] px-6 py-3 rounded-lg transition-colors disabled:opacity-40"
        data-testid="history-contribute-submit"
      >
        {busy ? 'Sending…' : 'Send it to Ryan'}
      </button>
      <p className="text-[11.5px] text-ink-muted mt-2.5">
        Have a photograph? Say so here and Ryan will come back to you about
        getting it onto the page.
      </p>
    </div>
  )
}
