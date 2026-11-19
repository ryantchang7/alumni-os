/**
 * The memorial itself, on the card of the person it remembers.
 *
 * Not a separate page. A memorial on its own page would be a list of the
 * dead, which is not what anybody comes here for; on the card it is the
 * last chapter of a record that already has his letter seasons and his
 * Ivy finishes in it, which is what it is.
 *
 * Three things are load-bearing in the layout. The sources are printed,
 * not linked out of sight, because a memorial that cannot be checked is
 * a rumour with a serif font. What is uncertain is printed in the same
 * type as everything else rather than greyed into a footnote, because the
 * one thing worse than not knowing is implying you do. And nothing here
 * is a form: the editing lives in sibling components so this file can be
 * read top to bottom as the page a family might find.
 */

import type { Memorial } from '@/lib/member-book/in-memoriam'

/** "Died 18 January 2022, aged 70." Whatever parts are known. */
export function memorialLine(m: Memorial): string {
  const when = m.diedOn ?? (m.diedYear ? String(m.diedYear) : '')
  const age = m.ageAtDeath ? `, aged ${m.ageAtDeath}` : ''
  return when ? `Died ${when}${age}.` : 'Died.'
}

export default function MemorialPanel({
  memorial,
  displayName,
}: {
  memorial: Memorial
  displayName: string
}) {
  const m = memorial
  const firstName = displayName.split(/\s+/)[0]

  return (
    <section
      className="border-t border-[#0a1628]/10 px-5 sm:px-8 py-7 bg-[#fdfcf9]"
      data-testid="member-memorial"
    >
      <div className="flex items-baseline justify-between gap-4 flex-wrap">
        <h2 className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#990000]">
          In memoriam
        </h2>
        <p className="text-[12.5px] text-[#3d4a5c]" data-testid="member-memorial-line">
          {memorialLine(m)}
        </p>
      </div>

      {m.photoUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={m.photoUrl}
          alt={displayName}
          className="mt-5 w-full max-w-[260px] rounded-xl border border-[#0a1628]/10 object-cover"
        />
      )}

      {m.life.length > 0 && (
        <div className="mt-5 space-y-3.5">
          {m.life.map((para, i) => (
            <p key={i} className="text-[14.5px] text-[#0a1628] leading-[1.75]">
              {para}
            </p>
          ))}
        </div>
      )}

      {m.achievements && m.achievements.length > 0 && (
        <div className="mt-6">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-muted mb-2.5">
            In the game
          </p>
          <ul className="space-y-1.5">
            {m.achievements.map((line, i) => (
              <li
                key={i}
                className="text-[13.5px] text-[#3d4a5c] leading-relaxed pl-3.5 relative"
              >
                <span className="absolute left-0 top-[0.55em] w-1.5 h-1.5 rounded-full bg-[#c8a84b]" />
                {line}
              </li>
            ))}
          </ul>
        </div>
      )}

      {m.memories && m.memories.length > 0 && (
        <div className="mt-6 space-y-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-muted">
            What people said
          </p>
          {m.memories.map((mem, i) => (
            <blockquote
              key={i}
              className="border-l-2 border-[#c8a84b] pl-4 py-0.5"
              data-testid="member-memorial-memory"
            >
              <p className="text-[14px] text-[#0a1628] leading-[1.7] italic">
                &ldquo;{mem.text}&rdquo;
              </p>
              <footer className="text-[12px] text-ink-muted mt-1.5">
                {mem.from}
                {mem.context ? ` · ${mem.context}` : ''}
              </footer>
            </blockquote>
          ))}
        </div>
      )}

      {m.uncertain && (
        <div className="mt-6 bg-white border border-[#0a1628]/10 rounded-xl px-4 py-3.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-muted mb-1.5">
            What is not settled
          </p>
          <p className="text-[13px] text-[#3d4a5c] leading-[1.7]">{m.uncertain}</p>
        </div>
      )}

      {m.contributedBy && (
        <p className="text-[12.5px] text-[#3d4a5c] mt-5">
          {firstName} is on this page because{' '}
          <span className="text-[#0a1628]">{m.contributedBy}</span> told the
          Clubhouse.
        </p>
      )}

      {m.sources.length > 0 && (
        <div className="mt-5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-muted mb-2">
            Sources
          </p>
          <ul className="space-y-1.5">
            {m.sources.map((s, i) => (
              <li key={i} className="text-[12px] text-[#3d4a5c] leading-relaxed">
                {s.url ? (
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline decoration-[#c8a84b]/60 hover:decoration-[#c8a84b]"
                  >
                    {s.label}
                  </a>
                ) : (
                  s.label
                )}
                {s.published ? ` · ${s.published}` : ''}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
