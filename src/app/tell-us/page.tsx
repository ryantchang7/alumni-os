/**
 * The page that exists because the record has holes in it.
 *
 * Penn Athletics publishes no women's roster before 2004-05 and nothing at
 * all for the men's club decade, 1983 to 1992. Everything the Clubhouse
 * knows about those years arrived in an email: Melissa Maurer wrote down
 * the women nobody had listed, Stacy Kress Politziner described being the
 * first recruit, club-era players sent their own teammates' names. None of
 * that is in any archive. It is in people.
 *
 * This page is addressed to those people and says so plainly, because the
 * usual version of this page ("contribute to our history!") gets nothing.
 * What gets a reply is naming the exact gap and admitting that the only
 * copy of it is their memory.
 */

import Link from 'next/link'
import { auth } from '@/auth'
import { getMemberById } from '@/lib/member-book/data'
import { isPublicMember } from '@/lib/member-book/helpers'
import { getAccountById } from '@/lib/store/local-store'
import HistoryContribute from '@/components/HistoryContribute'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Tell us what we are missing',
  description:
    'Penn published no women’s roster before 2004 and nothing for the men’s club years, 1983 to 1992. If you were there, you are the record.',
}

export default async function TellUsPage({
  searchParams,
}: {
  searchParams: Promise<{ about?: string; kind?: string }>
}) {
  const { about, kind } = await searchParams
  const session = await auth()

  const card = about ? getMemberById(decodeURIComponent(about)) : null
  const aboutName = card && isPublicMember(card) ? card.displayName : undefined
  const aboutMemberId = card && isPublicMember(card) ? card.id : undefined

  let defaultName: string | undefined
  if (session?.accountId) {
    const account = await getAccountById(session.accountId)
    defaultName = account?.name ?? session.user?.name ?? undefined
  }

  return (
    <main className="min-h-screen bg-[#fbf9f6]">
      <div className="max-w-2xl mx-auto px-6 sm:px-10 py-14 sm:py-20">
        <p className="text-[11px] font-semibold tracking-[0.22em] uppercase text-ink-muted mb-4">
          Penn Golf
        </p>
        <h1 className="text-[#0a1628] text-3xl sm:text-[42px] font-medium leading-[1.12] font-heading">
          {aboutName
            ? `Tell us about ${aboutName}.`
            : 'The parts nobody wrote down.'}
        </h1>

        {!aboutName && (
          <div className="mt-6 space-y-4 text-[15px] text-[#3d4a5c] leading-[1.75]">
            <p>
              Penn Athletics has published a women&rsquo;s golf roster every
              year since 2004-05. Before that, nothing. For the men there is a
              letter-winner list going back to 1899 and then a hole where the
              club years sit, 1983 to 1992, when the programme existed and
              played and Penn printed no team at all.
            </p>
            <p>
              Everything the Clubhouse knows about those seasons came from
              somebody who was there writing it down. That is not a
              shortcoming of the archive. For those years there is no archive,
              and you are it.
            </p>
            <p className="text-[#0a1628]">
              Half a memory is worth sending. A name you are not sure how to
              spell is worth sending. If you played, coached, or just watched,
              the thing you think is too small to mention is probably the only
              record of it.
            </p>
          </div>
        )}

        {aboutName && (
          <p className="mt-5 text-[15px] text-[#3d4a5c] leading-[1.75]">
            A memory, a photograph, a season they played that the record
            misses, or something on their card that is simply wrong. Ryan
            reads these himself.
          </p>
        )}

        <div className="mt-9">
          <HistoryContribute
            signedIn={!!session?.accountId}
            defaultKind={kind}
            aboutMemberId={aboutMemberId}
            aboutName={aboutName}
            defaultName={defaultName}
          />
        </div>

        <div className="mt-12 pt-8 border-t border-[#0a1628]/10">
          <p className="text-[12.5px] text-ink-muted leading-relaxed">
            Looking for somebody in particular? The{' '}
            <Link href="/member-book" className="text-[#990000] underline decoration-[#c8a84b]/60">
              Member Book
            </Link>{' '}
            has every Penn golfer the record names, and{' '}
            <Link href="/club-years" className="text-[#990000] underline decoration-[#c8a84b]/60">
              the club years
            </Link>{' '}
            is the decade we know least about.
          </p>
        </div>
      </div>
    </main>
  )
}
