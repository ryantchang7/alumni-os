'use client'

/**
 * Write a note to the whole club and look at exactly who gets it before
 * anything leaves. Three buttons, in the order they should be pressed:
 * Preview (sends nothing), Send to me, Send to everyone.
 *
 * "Send to everyone" stays disabled until a preview has run, because the
 * API wants the recipient count handed back to it and a preview is the
 * only place that number comes from. That is deliberate: it makes reading
 * the list a step you cannot skip rather than advice in a comment.
 */

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Eye, Send, Users } from 'lucide-react'
import PhotoUpload from '@/components/PhotoUpload'

interface MomentPhoto {
  id: string
  photoUrl: string
  caption: string
  postedByName: string
  createdAt: string
}

interface Preview {
  recipientCount: number
  recipients: { name: string | null; email: string }[]
  subject: string
  html: string
}

/** Tomorrow's note, already written. Edit it or replace it entirely. */
const DEFAULT_SUBJECT = 'Happy Thanksgiving from the Penn Golf Clubhouse'
const DEFAULT_HEADING = 'Happy Thanksgiving.'
const DEFAULT_BODY = `This started as a list of names and a hunch that people would want to find each other again. There are 53 of us in the Clubhouse now, from the men who played in the sixties to this year's team, and a lot of you have sent me rosters, photographs and corrections I never would have found on my own. Thank you. Genuinely.

If you have a few minutes this weekend, post something. A photo from a round, something from your time at Penn, where you ended up. It does not have to be a story. The wall is quiet mostly because everyone is waiting for someone else to go first.

And if there is a teammate of yours who is not in here yet, send them the link. The Member Book goes back to 1930, so their name is almost certainly already in it waiting to be claimed.

Happy Thanksgiving to you and your families.`

export default function ClubNoteClient() {
  const [subject, setSubject] = useState(DEFAULT_SUBJECT)
  const [heading, setHeading] = useState(DEFAULT_HEADING)
  const [body, setBody] = useState(DEFAULT_BODY)
  const [imageUrl, setImageUrl] = useState('')
  const [imageAlt, setImageAlt] = useState('')
  const [ctaUrl, setCtaUrl] = useState('https://penngolfclubhouse.com/moments')
  const [ctaLabel, setCtaLabel] = useState('Post something')
  const [signoff, setSignoff] = useState('Ryan')

  const [moments, setMoments] = useState<MomentPhoto[]>([])
  const [preview, setPreview] = useState<Preview | null>(null)
  const [busy, setBusy] = useState<null | 'preview' | 'test' | 'send'>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [showList, setShowList] = useState(false)

  useEffect(() => {
    fetch('/api/internal/club-note', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (d?.moments) setMoments(d.moments as MomentPhoto[])
      })
      .catch(() => {})
  }, [])

  // A blank line starts a new paragraph. Nobody should have to write HTML.
  const paragraphs = body
    .split(/\n\s*\n/)
    .map(p => p.trim())
    .filter(Boolean)

  async function post(extra: Record<string, unknown>, mode: 'preview' | 'test' | 'send') {
    setBusy(mode)
    setError(null)
    setStatus(null)
    try {
      const res = await fetch('/api/internal/club-note', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject,
          heading,
          paragraphs,
          imageUrl: imageUrl || undefined,
          imageAlt: imageAlt || undefined,
          ctaUrl,
          ctaLabel,
          signoff,
          ...extra,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error ?? 'Something went wrong.')
        return
      }
      if (mode === 'preview') {
        setPreview(data as Preview)
        setStatus(`Nothing sent. This would reach ${data.recipientCount} members.`)
      } else if (mode === 'test') {
        setStatus(
          data.skipped
            ? 'No email provider configured here, so nothing actually left.'
            : `Test sent to ${data.to}. Check your inbox before sending to everyone.`,
        )
      } else {
        setStatus(
          `Sent to ${data.sent} members.` +
            (data.failed > 0 ? ` ${data.failed} failed: ${(data.errors ?? []).join('; ')}` : ''),
        )
        setPreview(null)
      }
    } catch {
      setError('Request failed.')
    } finally {
      setBusy(null)
    }
  }

  const canSendAll = preview !== null && preview.recipientCount > 0

  return (
    <div className="min-h-screen bg-[#fbf9f6] px-6 sm:px-8 py-10">
      <div className="max-w-[920px] mx-auto">
        <Link
          href="/internal"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-[#0a1628] mb-6"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Internal
        </Link>

        <h1 className="text-3xl font-medium font-heading text-[#0a1628] mb-2">A note to the club</h1>
        <p className="text-sm text-ink-muted leading-relaxed mb-8 max-w-2xl">
          Goes to every member who has claimed a card and has not muted community
          updates, across both programs. Preview first. The send button turns on
          once you have.
        </p>

        <div className="space-y-5">
          <Field label="Subject">
            <input
              value={subject}
              onChange={e => setSubject(e.target.value)}
              className="w-full border border-[rgba(180,168,150,0.5)] rounded-lg px-3.5 py-2.5 text-sm bg-white"
            />
          </Field>

          <Field label="Heading" hint="The big line at the top of the email.">
            <input
              value={heading}
              onChange={e => setHeading(e.target.value)}
              className="w-full border border-[rgba(180,168,150,0.5)] rounded-lg px-3.5 py-2.5 text-sm bg-white"
            />
          </Field>

          <Field
            label="The note"
            hint={`Leave a blank line between paragraphs. ${paragraphs.length} paragraph${
              paragraphs.length === 1 ? '' : 's'
            } right now.`}
          >
            <textarea
              value={body}
              onChange={e => setBody(e.target.value)}
              rows={14}
              className="w-full border border-[rgba(180,168,150,0.5)] rounded-lg px-3.5 py-2.5 text-sm bg-white leading-relaxed"
            />
          </Field>

          <Field
            label="Photo"
            hint="Optional. It sits at the top of the email itself, not as an attachment. Upload one from your phone or computer, reuse something already posted, or paste a URL."
          >
            <div className="space-y-4">
              {/* The same uploader the rest of the site uses: file picker,
                  camera on a phone, and the URL box as a fallback. No crop
                  step, because an emailed photo is usually already framed
                  and the template scales whatever shape it gets. */}
              <PhotoUpload
                value={imageUrl}
                onChange={setImageUrl}
                label=""
                shape="wide"
                skipCropper
              />
              {moments.length > 0 && (
                <div>
                  <p className="text-[11px] text-ink-muted mb-2">
                    Or reuse one already on the wall:
                  </p>
                  <div className="flex gap-2.5 overflow-x-auto pb-1">
                    {moments.map(m => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setImageUrl(m.photoUrl)
                          setImageAlt(m.caption.slice(0, 120))
                        }}
                        className={`flex-shrink-0 w-24 h-24 rounded-lg overflow-hidden border-2 transition-colors ${
                          imageUrl === m.photoUrl ? 'border-[#c8a84b]' : 'border-transparent'
                        }`}
                        title={m.caption || m.postedByName}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={m.photoUrl} alt="" className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {imageUrl && (
                <input
                  value={imageAlt}
                  onChange={e => setImageAlt(e.target.value)}
                  placeholder="What the photo shows, for anyone whose email blocks images"
                  className="w-full border border-[rgba(180,168,150,0.5)] rounded-lg px-3.5 py-2.5 text-sm bg-white"
                />
              )}
            </div>
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Button goes to">
              <input
                value={ctaUrl}
                onChange={e => setCtaUrl(e.target.value)}
                className="w-full border border-[rgba(180,168,150,0.5)] rounded-lg px-3.5 py-2.5 text-sm bg-white"
              />
            </Field>
            <Field label="Button says">
              <input
                value={ctaLabel}
                onChange={e => setCtaLabel(e.target.value)}
                className="w-full border border-[rgba(180,168,150,0.5)] rounded-lg px-3.5 py-2.5 text-sm bg-white"
              />
            </Field>
            <Field label="Signed">
              <input
                value={signoff}
                onChange={e => setSignoff(e.target.value)}
                className="w-full border border-[rgba(180,168,150,0.5)] rounded-lg px-3.5 py-2.5 text-sm bg-white"
              />
            </Field>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 mt-8">
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => post({}, 'preview')}
            className="inline-flex items-center gap-2 text-sm font-semibold bg-[#0a1628] text-white px-5 py-2.5 rounded-lg disabled:opacity-50"
          >
            <Eye className="w-4 h-4" /> {busy === 'preview' ? 'Checking…' : 'Preview, send nothing'}
          </button>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => post({ test: true }, 'test')}
            className="inline-flex items-center gap-2 text-sm font-semibold border border-[#0a1628] text-[#0a1628] px-5 py-2.5 rounded-lg disabled:opacity-50"
          >
            <Send className="w-4 h-4" /> {busy === 'test' ? 'Sending…' : 'Send to me only'}
          </button>
          <button
            type="button"
            disabled={busy !== null || !canSendAll}
            onClick={() => {
              if (!preview) return
              const ok = window.confirm(
                `Send "${subject}" to ${preview.recipientCount} members? This cannot be undone.`,
              )
              if (ok) post({ send: true, confirm: preview.recipientCount }, 'send')
            }}
            className="inline-flex items-center gap-2 text-sm font-semibold bg-[#990000] text-white px-5 py-2.5 rounded-lg disabled:opacity-40"
          >
            <Users className="w-4 h-4" />
            {busy === 'send'
              ? 'Sending…'
              : canSendAll
                ? `Send to all ${preview?.recipientCount}`
                : 'Send to everyone'}
          </button>
        </div>

        {!canSendAll && (
          <p className="text-xs text-ink-muted mt-3">Preview first to turn on the club-wide send.</p>
        )}
        {status && <p className="text-sm text-[#2d6a4f] font-medium mt-4">{status}</p>}
        {error && <p className="text-sm text-[#990000] font-medium mt-4">{error}</p>}

        {preview && (
          <div className="mt-8">
            <div className="flex items-center justify-between gap-3 mb-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-ink-muted">
                Exactly what sends
              </p>
              <button
                type="button"
                onClick={() => setShowList(v => !v)}
                className="text-xs font-semibold text-[#990000] hover:underline"
              >
                {showList ? 'Hide' : 'Show'} the {preview.recipientCount} recipients
              </button>
            </div>
            {showList && (
              <ul className="bg-white border border-[rgba(180,168,150,0.35)] rounded-lg p-4 mb-4 max-h-64 overflow-y-auto text-xs text-[#3a4657] space-y-1">
                {preview.recipients.map(r => (
                  <li key={r.email}>
                    {r.name ?? 'Unnamed'} <span className="text-ink-muted">{r.email}</span>
                  </li>
                ))}
              </ul>
            )}
            <iframe
              title="Email preview"
              srcDoc={preview.html}
              className="w-full h-[760px] bg-white border border-[rgba(180,168,150,0.35)] rounded-lg"
            />
          </div>
        )}
      </div>
    </div>
  )
}

function Field({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <div>
      <label className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-muted mb-1.5">
        {label}
      </label>
      {hint && <p className="text-xs text-ink-muted mb-2">{hint}</p>}
      {children}
    </div>
  )
}
