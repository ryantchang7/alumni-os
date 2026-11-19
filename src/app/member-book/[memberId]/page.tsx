import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { auth } from '@/auth'
import { getMemberById } from '@/lib/member-book/data'
import {
  isPublicMember,
  getMemberPennGolfYears,
  getMemberStartYear,
  getMemberEndYear,
  getMemberHometownLabel,
  getMemberProgram,
  isActiveMember,
} from '@/lib/member-book/helpers'
import { PROGRAMS } from '@/lib/teams/programs'
import { findTeamStorePersonForBookEntry } from '@/lib/member-book/bridge'
import {
  readStore,
  getTeamBySlug,
  getApprovedRosterCorrections,
  getTeamCaptaincies,
  getPendingCaptaincyRequests,
} from '@/lib/store/local-store'
import {
  resolveCaptaincy,
  captainLabel,
  captainSentence,
} from '@/lib/member-book/team-captains'
import {
  honorsForMember,
  honorSeason,
} from '@/lib/member-book/member-honors'
import { resolveMemorial, draftMemorialFor } from '@/lib/member-book/in-memoriam'
import { getMemorialOverrides, getPendingMemorials } from '@/lib/store/memorials'
import RosterYearsFix from '@/components/RosterYearsFix'
import TeamCaptainFix from '@/components/TeamCaptainFix'
import TeamCaptainReview from '@/components/TeamCaptainReview'
import MemorialPanel, { memorialLine } from '@/components/MemorialPanel'
import MemorialReview from '@/components/MemorialReview'
import MemorialTell from '@/components/MemorialTell'
import type { TeamMembership, PersonEnrichment } from '@/lib/store/types'
import { getBadgesForAccount, FOUNDER_EMAILS, type BadgeId } from '@/lib/badges'
import MemberBadges from '@/components/MemberBadges'
import MessageMemberButton from '@/components/MessageMemberButton'
import WhatThisIs from '@/components/WhatThisIs'
import InviteMemberButton from '@/components/InviteMemberButton'

// Detail pages render on demand so we don't ship 337 prebuilt HTML payloads
// in the deploy artifact (caused vercel CLI Upload aborted at ~29 MB).
export const dynamic = 'force-dynamic'

const TEAM_SLUG = 'penn-mens-golf'

interface StoreMatch {
  personId: string
  membership: TeamMembership | undefined
  enrichment: PersonEnrichment | undefined
  accountImage: string | undefined
  accountId: string | undefined
  badges: BadgeId[]
}

async function lookupStoreMatch(displayName: string): Promise<StoreMatch | null> {
  const team = await getTeamBySlug(TEAM_SLUG)
  if (!team) return null
  const store = await readStore()
  const match = findTeamStorePersonForBookEntry(
    { displayName } as Parameters<typeof findTeamStorePersonForBookEntry>[0],
    store.people,
  )
  if (!match) return null
  const membership = store.teamMemberships.find(
    (m) => m.teamId === team.id && m.personId === match.id,
  )
  const enrichment = store.personEnrichments.find(
    (e) => e.teamId === team.id && e.personId === match.id,
  )
  // The account that claimed this person (if any) carries their Google avatar.
  const account = store.accounts.find(
    (a) => a.teamId === team.id && a.linkedPersonId === match.id,
  )
  return {
    personId: match.id,
    membership,
    enrichment,
    accountImage: account?.image,
    accountId: account?.id,
    badges: getBadgesForAccount(account),
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ memberId: string }>
}) {
  const { memberId } = await params
  const member = getMemberById(decodeURIComponent(memberId))
  if (!member) return { title: 'Member Book' }
  // An approved correction has to win here too, not just in the card body.
  // Melissa Aylor's card read "Penn Golf 2001–05" the moment her request was
  // approved, while this description still said 2004–2005, so the one thing
  // that travels when she shares her own card carried the years she had just
  // told us were wrong.
  const metaTeam = await getTeamBySlug(TEAM_SLUG)
  const metaCorrection = metaTeam
    ? (await getApprovedRosterCorrections(metaTeam.id)).get(member.id)
    : undefined
  const startYear = metaCorrection?.startYear ?? member.career.startYear
  const finishYear = metaCorrection?.endYear ?? member.career.finishYear
  const years =
    startYear && finishYear
      ? startYear === finishYear
        ? ` · Penn Golf ${startYear}`
        : ` · Penn Golf ${startYear}–${finishYear}`
      : ''
  return {
    title: member.displayName,
    description: `${member.displayName}${years}, in the Penn Golf Clubhouse Member Book.`,
    // Individual cards are kept out of search. These are 340 real people who
    // were added from public roster records, not signups, so their names
    // shouldn't become permanently Google-searchable against this site before
    // they've joined and seen it. The Member Book index itself stays indexed.
    robots: { index: false, follow: true },
  }
}

export default async function MemberDetailPage({
  params,
}: {
  params: Promise<{ memberId: string }>
}) {
  const { memberId } = await params
  const decoded = decodeURIComponent(memberId)
  const member = getMemberById(decoded)

  if (!member || !isPublicMember(member)) {
    notFound()
  }

  const [storeMatch, session] = await Promise.all([
    lookupStoreMatch(member.displayName),
    auth(),
  ])
  const isFounder = FOUNDER_EMAILS.has(
    (session?.user?.email ?? '').toLowerCase().trim(),
  )
  const isOwner =
    !!session?.linkedPersonId &&
    !!storeMatch?.personId &&
    session.linkedPersonId === storeMatch.personId

  // An approved correction wins over both books. Peyton Wallace had four
  // letter seasons against two roster pages Penn still publishes, and the
  // only way to tell us was an email. The books are never edited, so a
  // correction is read on top of them here.
  const correctionTeam = await getTeamBySlug(TEAM_SLUG)
  const correction = correctionTeam
    ? (await getApprovedRosterCorrections(correctionTeam.id)).get(member.id)
    : undefined
  const years = correction
    ? correction.startYear === correction.endYear
      ? `Penn Golf ${correction.startYear}`
      : `Penn Golf ${correction.startYear}\u2013${String(correction.endYear).slice(-2)}`
    : getMemberPennGolfYears(member)
  // Captain of the team, which the Clubhouse had no word for until now:
  // `src/lib/captains.ts` only knows who may approve a claim. The committed
  // list is read first and a runtime entry wins over it, exactly like the
  // correction above, and off the same store read.
  const captaincy = correctionTeam
    ? resolveCaptaincy(
        member.id,
        getMemberProgram(member),
        await getTeamCaptaincies(correctionTeam.id),
      )
    : resolveCaptaincy(member.id, getMemberProgram(member))
  // A request the member filed about their own card, waiting on a yes. Only
  // the founder is shown it; the member already knows they sent it.
  // This member's own honours, joined from both record books by the same
  // strict matcher the captaincies use. All 116 men's honours render on
  // /hall-of-fame grouped by season, which is the right shape for reading
  // the programme's history and the wrong one for the question a member
  // asks about themselves.
  const honors = honorsForMember(member.id)
  const pendingCaptaincy =
    isFounder && correctionTeam
      ? (await getPendingCaptaincyRequests(correctionTeam.id)).get(member.id)
      : undefined
  // Whether this member has died, which the rest of the page has to know:
  // a card that offers to send a dead man a coffee chat is the single
  // worst thing this layout can do. An approved store row publishes, a
  // declined one suppresses even a committed memorial, and nothing a
  // member submitted renders until one of those two things has happened.
  const memorial = correctionTeam
    ? resolveMemorial(
        member.id,
        getMemberProgram(member),
        await getMemorialOverrides(correctionTeam.id),
      )
    : resolveMemorial(member.id, getMemberProgram(member))
  const pendingMemorial =
    isFounder && correctionTeam
      ? (await getPendingMemorials(correctionTeam.id)).get(member.id)
      : undefined
  // Written, checked, and waiting on one press. Only the founder sees it.
  const memorialDraft = isFounder && !memorial ? draftMemorialFor(member.id) : null
  const hometown =
    storeMatch?.membership?.hometown ?? getMemberHometownLabel(member)
  const classYear = member.profile.classYearEstimate
  const isCurrent =
    isActiveMember(member) ||
    storeMatch?.membership?.memberRole === 'current_player'
  const totalLetters = member.letterWinner.years.length
  const totalSeasons =
    member.career.verifiedRosterSeasonCount > 0
      ? member.career.verifiedRosterSeasonCount
      : member.career.inferredLetterSeasons.length

  // Bridged enrichment (team-store) takes precedence over book profile fields.
  // Member-ENTERED details are approved-members-only (the privacy policy
  // promises "member content is restricted to approved members"); logged-out
  // visitors see only the pre-claim book record.
  const isApprovedViewer = isOwner || !!session?.linkedPersonId
  // The reader's own name, so an invite they send from here says who it is
  // from. The session's Google display name rather than the canonical roster
  // name: this page does not otherwise read the store, and it is not worth a
  // whole store read to prefer "Robert" over "Rob".
  const viewerName = session?.linkedPersonId ? (session.user?.name ?? null) : null
  const enr = isApprovedViewer ? storeMatch?.enrichment : undefined
  const detailsGated = !isApprovedViewer && !!storeMatch?.enrichment
  const role = enr?.currentRole ?? member.profile.currentRole ?? null
  const company = enr?.currentCompany ?? member.profile.currentCompany ?? null
  const industry = enr?.industry ?? null
  const city = enr?.city ?? member.profile.city ?? null
  const state = enr?.state ?? null
  const additionalLocations = enr?.additionalLocations ?? []
  const bio = enr?.alumniBio ?? null
  const helpTopics = enr?.helpTopics ?? []
  const homeCourse = enr?.homeCourse ?? null
  const favoriteCourses = enr?.favoriteCourses ?? null
  const favoritePennGolfMemory = enr?.favoritePennGolfMemory ?? null
  const interests = enr?.interests ?? null
  const highSchool = member.profile.highSchool ?? null
  // Contact info is APPROVED-MEMBERS-ONLY. Anyone can create a Google
  // account, so `!!session` would let a stranger harvest every members
  // email + phone; the gate must be the same one that guards the rest of
  // the member-entered details.
  const showContact = isApprovedViewer
  const contactEmail = showContact ? enr?.email ?? null : null
  const contactPhone = showContact ? enr?.phone ?? null : null
  const linkedinUrl = showContact ? enr?.linkedinUrl ?? null : null
  // Photo: prefer the alum's manually-set URL, fall back to their Google
  // avatar (stored on their Account at sign-in).
  const photoUrl = enr?.photoUrl ?? storeMatch?.accountImage ?? null

  const hasProfileDetails =
    role || company || industry || city || additionalLocations.length > 0 || bio || interests
  const hasGolfDetails = homeCourse || favoriteCourses || favoritePennGolfMemory
  const hasContact = contactEmail || contactPhone || linkedinUrl

  // Claim CTA destination depends on whether a store record exists. Unclaimed
  // cards route through /account/setup so every claim is approved by hand.
  // Carry the card through sign-in so they don't have to find themselves
  // twice. /account/setup redirects anon to login itself, but passing next=
  // keeps the bookId across the OAuth round-trip.
  // This pair is only ever rendered in the branch where the viewer is neither
  // the owner nor a signed-in member, so it always routes through sign-in.
  // It used to read `storeMatch ? 'Update Profile'`, which offered a stranger
  // the edit screen for somebody else's card.
  const claimHref = `/login?next=${encodeURIComponent(`/account/setup?bookId=${member.id}`)}`
  const claimLabel = 'Claim your card'
  // A card with an account behind it has an owner. Asking a visitor whether
  // it is them reads as a site that does not know its own members.
  const claimedBySomeoneElse = !!storeMatch?.accountId && !isOwner

  return (
    <div className="min-h-screen bg-[#fbf9f6]">
      {/* Header strip */}
      <div className="bg-[#0a1628] px-5 sm:px-8 py-5">
        <div className="max-w-[820px] mx-auto flex items-center justify-between">
          <Link
            href="/member-book"
            className="inline-flex items-center gap-1.5 text-[12px] text-white/70 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to the Member Book</span>
          </Link>
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-white/70">
            {PROGRAMS[getMemberProgram(member)].label}
          </p>
        </div>
      </div>

      {/* Main card */}
      <div className="max-w-[820px] mx-auto px-5 sm:px-8 py-12 sm:py-16">
        <div
          className="bg-white border border-[rgba(180,168,150,0.4)] rounded-2xl overflow-hidden"
          style={{
            boxShadow:
              '0 1px 3px rgba(10,22,40,0.05), 0 8px 24px rgba(10,22,40,0.06)',
          }}
        >
          {/* Identity */}
          <div className="px-7 sm:px-10 pt-10 pb-8 border-b border-[rgba(180,168,150,0.3)] relative">
            <span className="block w-12 h-[2px] bg-[#990000] mb-6" />
            <div className="flex items-start gap-5">
              {photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={photoUrl}
                  alt={member.displayName}
                  width={80}
                  height={80}
                  loading="lazy"
                  decoding="async"
                  className="w-20 h-20 rounded-full object-cover border border-[rgba(180,168,150,0.4)] flex-shrink-0"
                />
              ) : (
                <div
                  className="w-20 h-20 rounded-full bg-[#0a1628] text-white flex items-center justify-center flex-shrink-0 border border-[rgba(180,168,150,0.4)]"
                  aria-hidden
                >
                  <span
                    className="text-[26px] font-medium font-heading"
                  >
                    {member.displayName
                      .split(' ')
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((p) => p[0]?.toUpperCase() ?? '')
                      .join('')}
                  </span>
                </div>
              )}
              <div className="min-w-0 flex-1">
                <h1
                  className="text-[#0a1628] text-3xl sm:text-4xl font-medium leading-tight font-heading"
                  data-testid="member-detail-name"
                >
                  {member.displayName}
                </h1>
                {storeMatch?.badges && storeMatch.badges.length > 0 && (
                  <div className="mt-3">
                    <MemberBadges badges={storeMatch.badges} size="md" />
                  </div>
                )}
            {years && (
              <p className="text-[15px] text-[#3d4a5c] mt-3" data-testid="member-detail-years">
                {years}
              </p>
            )}
            {/* Said once, at the top, where it belongs. A reader who learns
                halfway down the card that the person is dead has been let
                down by the page. */}
            {memorial && (
              <p
                className="text-[13px] text-[#990000] mt-2"
                data-testid="member-detail-died"
              >
                {memorialLine(memorial)}
              </p>
            )}
            {/* The person who played them can ask for a correction, and the
                only place they will notice the mistake is here. A captain
                looking at the same card can just set them. */}
            {(isOwner || isFounder) && (
              <RosterYearsFix
                admin={isFounder}
                memberId={member.id}
                currentStart={correction?.startYear ?? getMemberStartYear(member)}
                currentEnd={correction?.endYear ?? getMemberEndYear(member)}
              />
            )}
            {/* Not the member's to enter: a captaincy is a claim about
                standing in front of teammates, and a card that said it
                because its owner typed it would be worth nothing. */}
            {(isFounder || (isOwner && !captaincy)) && (
              <TeamCaptainFix
                admin={isFounder}
                memberId={member.id}
                currentYears={captaincy?.years ?? []}
                currentShared={captaincy?.shared}
                currentNote={captaincy?.uncertain}
              />
            )}
            {pendingCaptaincy && (
              <TeamCaptainReview
                captaincyId={pendingCaptaincy.id}
                requestedByName={pendingCaptaincy.requestedByName ?? member.displayName}
                years={pendingCaptaincy.years}
                shared={pendingCaptaincy.shared}
                note={pendingCaptaincy.note}
              />
            )}
            {/* Only an approved member may say this, and never about their
                own card. The owner of a card is alive. */}
            {!memorial && !pendingMemorial && !isOwner && (isFounder || isApprovedViewer) && (
              <MemorialTell
                memberId={member.id}
                displayName={member.displayName}
                admin={isFounder}
              />
            )}
            {pendingMemorial && (
              <MemorialReview
                memorialId={pendingMemorial.id}
                displayName={member.displayName}
                requestedByName={pendingMemorial.requestedByName}
                diedYear={pendingMemorial.diedYear}
                diedOn={pendingMemorial.diedOn}
                sourceText={pendingMemorial.sourceText}
                life={pendingMemorial.life}
              />
            )}
            {/* A memorial written in the repository, verified, and waiting
                on a person rather than a deploy. */}
            {memorialDraft && (
              <div className="mt-4 bg-[#fdfcf9] border border-[#c8a84b]/50 rounded-xl px-4 py-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#990000] mb-2">
                  Written and waiting on you
                </p>
                <p className="text-[13px] text-[#3d4a5c] leading-relaxed">
                  A memorial for {member.displayName} is written and sourced,
                  and nothing is public. Approving it publishes that text as
                  it stands.
                </p>
                <MemorialReview
                  memberId={member.id}
                  displayName={member.displayName}
                  diedYear={memorialDraft.diedYear}
                  diedOn={memorialDraft.diedOn}
                  sourceText={memorialDraft.sources.map(s => s.label).join('; ')}
                  life={memorialDraft.life}
                />
              </div>
            )}
            <dl className="text-[13.5px] text-[#3d4a5c] mt-3 space-y-0.5">
              {classYear && (
                <div className="flex gap-2">
                  <dt className="text-ink-muted">Class:</dt>
                  <dd>{classYear}</dd>
                </div>
              )}
              {highSchool && (
                <div className="flex gap-2">
                  <dt className="text-ink-muted">High school:</dt>
                  <dd>{highSchool}</dd>
                </div>
              )}
              {hometown && (
                <div className="flex gap-2">
                  <dt className="text-ink-muted">Hometown:</dt>
                  <dd>{hometown}</dd>
                </div>
              )}
            </dl>
                <div className="flex flex-wrap items-center gap-2 mt-5 empty:mt-0">
                  {member.role === 'coach' ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2.5 py-1 rounded-full text-[#c8a84b] bg-[#0a1628] border border-[#c8a84b]/55 uppercase tracking-[0.14em]">
                      Coach
                    </span>
                  ) : isCurrent ? (
                    <span className="inline-block text-[10px] font-medium px-2.5 py-1 rounded-full text-[#2d6a4f] bg-[#2d6a4f]/8 border border-[#2d6a4f]/25 uppercase tracking-[0.14em]">
                      Current Player
                    </span>
                  ) : null}
                  {/* Team captain. Penn red rather than the gold the site
                      uses for its own captains, so the two never read as
                      the same chip. */}
                  {captaincy && (
                    <span
                      title={captainSentence(captaincy.years, captaincy.shared)}
                      className="inline-block text-[10px] font-semibold px-2.5 py-1 rounded-full text-[#990000] bg-[#990000]/8 border border-[#990000]/30 uppercase tracking-[0.14em]"
                      data-testid="member-team-captain-chip"
                    >
                      {captainLabel(captaincy.shared)}
                    </span>
                  )}
                </div>
                {storeMatch?.accountId && !isOwner && !memorial && (
                  <div className="mt-6">
                    <MessageMemberButton
                      targetAccountId={storeMatch.accountId}
                      targetFirstName={member.displayName.split(/\s+/)[0]}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* The memorial sits above the record rather than below it. Penn
              Golf, the honours and the profile are all still true, and a
              reader who has just been told somebody died should reach them
              having read why they are worth reading. */}
          {memorial && (
            <MemorialPanel memorial={memorial} displayName={member.displayName} />
          )}

          {/* Penn Golf section, coaches get a tailored blurb instead of letter/season stats. */}
          {member.role === 'coach' ? (
            <Section title="Penn Golf">
              <p className="text-[14px] text-[#3d4a5c] leading-relaxed">
                Currently leading {PROGRAMS[getMemberProgram(member)].label}.
              </p>
            </Section>
          ) : (
            <Section title="Penn Golf">
              {years && (
                <p className="text-[14px] text-[#3d4a5c] leading-relaxed">
                  {years.replace('Penn Golf ', 'On the team from ')}.
                </p>
              )}
              {/* The captaincy in words, with who said so. Penn published no
                  roster for most of these seasons, so attribution is the
                  only provenance there is and hiding it would be a lie by
                  omission. */}
              {captaincy && (
                <div className="mt-3" data-testid="member-team-captain">
                  <p className="text-[14px] text-[#0a1628] leading-relaxed">
                    {captainSentence(captaincy.years, captaincy.shared)}
                  </p>
                  <p className="text-[12.5px] text-ink-muted leading-relaxed mt-1">
                    {captaincy.uncertain
                      ? `${captaincy.source}. ${captaincy.uncertain}`
                      : `${captaincy.source}.`}
                  </p>
                </div>
              )}
              {honors.length > 0 && (
                <div className="mt-5" data-testid="member-honors">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-muted mb-2.5">
                    {honors.length === 1 ? 'Honor' : 'Honors'}
                  </p>
                  <ul className="space-y-2">
                    {honors.map((h, i) => (
                      <li key={i} className="flex gap-3 text-[13.5px] leading-relaxed">
                        <span className="text-ink-muted tabular-nums shrink-0 w-[58px]">
                          {honorSeason(h.year)}
                        </span>
                        <span className="text-[#0a1628]">
                          {h.honor}
                          {h.detail && (
                            <span className="text-[#3d4a5c]"> &middot; {h.detail}</span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {/* Penn prints maiden names for the early women and
                      nicknames for the men. Saying so is the difference
                      between a reader believing the record and wondering
                      whether we matched the wrong person. */}
                  {honors.some(h => h.printedAs) && (
                    <p className="text-[12px] text-ink-muted mt-2.5 leading-relaxed">
                      Penn&rsquo;s record book prints some of these as{' '}
                      {[...new Set(honors.map(h => h.printedAs).filter(Boolean))].join(', ')}.
                    </p>
                  )}
                </div>
              )}
              {(totalLetters > 0 || totalSeasons > 0) && (
                <div className="mt-5 grid grid-cols-2 gap-4 max-w-md">
                  {totalLetters > 0 && (
                    <Stat
                      value={totalLetters}
                      label={totalLetters === 1 ? 'Letter Year' : 'Letter Years'}
                    />
                  )}
                  {totalSeasons > 0 && (
                    <Stat
                      value={totalSeasons}
                      label={totalSeasons === 1 ? 'Season' : 'Seasons'}
                    />
                  )}
                </div>
              )}
              {!years && totalLetters === 0 && totalSeasons === 0 && (
                <p className="text-[14px] text-ink-muted italic">
                  Historical records for this era are limited.
                </p>
              )}
            </Section>
          )}

          {/* Clubhouse Profile */}
          <Section title="Clubhouse Profile">
            {hasProfileDetails ? (
              <div className="space-y-2 text-[14px] text-[#3d4a5c]">
                {role && company && (
                  <p>
                    {role} ·{' '}
                    <span className="text-[#0a1628]">{company}</span>
                  </p>
                )}
                {role && !company && <p>{role}</p>}
                {!role && company && <p>{company}</p>}
                {industry && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {industry
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean)
                      .map((tag) => (
                        <span
                          key={tag}
                          className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[#8a7f70]/10 text-[#3d4a5c] border border-[#8a7f70]/25"
                        >
                          {tag}
                        </span>
                      ))}
                  </div>
                )}
                {(city || additionalLocations.length > 0) && (
                  <p>
                    {city && <span>{[city, state].filter(Boolean).join(', ')}</span>}
                    {additionalLocations.map((loc, i) => {
                      const place = [loc.city, loc.state].filter(Boolean).join(', ')
                      if (!place) return null
                      return (
                        <span key={i} className="text-ink-muted">
                          {city || i > 0 ? ' · ' : ''}
                          {place}
                          {loc.label && (
                            <span className="italic"> ({loc.label})</span>
                          )}
                        </span>
                      )
                    })}
                  </p>
                )}
                {bio && (
                  <p className="text-[#3d4a5c] leading-relaxed pt-1">{bio}</p>
                )}
                {interests && (
                  <p className="text-[#3d4a5c] leading-relaxed pt-1">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-muted mr-2">
                      Interests
                    </span>
                    {interests}
                  </p>
                )}
              </div>
            ) : detailsGated ? (
              <p className="text-[14px] text-ink-muted italic">
                This member&rsquo;s full card is visible to approved members.{' '}
                <Link href="/account/setup" className="text-[#990000] not-italic font-medium hover:underline">
                  Claim yours &rarr;
                </Link>
              </p>
            ) : (
              <p className="text-[14px] text-ink-muted italic">
                This member hasn&rsquo;t added details yet.
              </p>
            )}
          </Section>

          {/* Contact (signed-in only) */}
          {hasContact && (
            <Section title="Contact">
              <div className="space-y-1.5 text-[14px] text-[#3d4a5c]">
                {contactEmail && (
                  <p>
                    <a
                      href={`mailto:${contactEmail}`}
                      className="text-[#0a1628] hover:underline"
                    >
                      {contactEmail}
                    </a>
                  </p>
                )}
                {contactPhone && (
                  <p>
                    <a
                      href={`tel:${contactPhone}`}
                      className="text-[#0a1628] hover:underline"
                    >
                      {contactPhone}
                    </a>
                  </p>
                )}
                {linkedinUrl && (
                  <p>
                    <a
                      href={linkedinUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#0a1628] hover:underline"
                    >
                      LinkedIn
                    </a>
                  </p>
                )}
              </div>
            </Section>
          )}

          {/* Golf */}
          {hasGolfDetails && (
            <Section title="Golf">
              <div className="space-y-2.5 text-[14px] text-[#3d4a5c]">
                {homeCourse && (
                  <p>
                    <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-muted mr-2">
                      Home Course
                    </span>
                    <span className="text-[#0a1628]">{homeCourse}</span>
                  </p>
                )}
                {favoriteCourses && (
                  <p>
                    <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-muted mr-2">
                      Favorites
                    </span>
                    {favoriteCourses}
                  </p>
                )}
                {favoritePennGolfMemory && (
                  <div className="pt-1">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-muted mb-1.5">
                      Penn Golf Memory
                    </p>
                    <p className="leading-relaxed italic">&ldquo;{favoritePennGolfMemory}&rdquo;</p>
                  </div>
                )}
              </div>
            </Section>
          )}

          {/* Reach out (signed-in non-owner) or Claim Profile.
              Nothing in this block is addressed to a person who has died:
              not "send them a request", not "is this you?", not "claim your
              card". A memorial replaces the lot with the one invitation
              that is still true. */}
          {memorial ? (
            <div className="px-7 sm:px-10 py-8 bg-[#fdfcf9] border-t border-[rgba(180,168,150,0.3)]">
              <p className="text-[12.5px] text-[#3d4a5c] leading-relaxed max-w-lg">
                If you knew {member.displayName.split(' ')[0]} and something
                here is wrong, or you have a memory or a photograph that
                belongs on this page,{' '}
                <Link
                  href={`/tell-us?about=${encodeURIComponent(member.id)}&kind=story`}
                  className="text-[#990000] underline decoration-[#c8a84b]/60"
                >
                  tell us
                </Link>{' '}
                and it will be added.
              </p>
            </div>
          ) : isOwner ? (
            <div className="px-7 sm:px-10 py-8 bg-[#fdfcf9] border-t border-[rgba(180,168,150,0.3)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <p
                  className="text-[#0a1628] text-base font-medium font-heading"
                >
                  This is your card.
                </p>
                <p className="text-[12.5px] text-ink-muted mt-1 max-w-md">
                  Update your hometown, location, and how you can help.
                </p>
              </div>
              <Link
                href={claimHref}
                data-testid="member-detail-claim-cta"
                className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#990000] hover:underline whitespace-nowrap"
              >
                Update Profile &rarr;
              </Link>
            </div>
          ) : storeMatch && session ? (
            <div className="px-7 sm:px-10 py-8 bg-gradient-to-br from-[#0a1628] to-[#112240] border-t border-[#c8a84b]/25 text-white">
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#c8a84b] mb-2">
                Ask for help
              </p>
              <p
                className="text-white text-xl sm:text-2xl font-medium leading-snug mb-2 font-heading"
              >
                Send {member.displayName.split(' ')[0]} a request.
              </p>
              <p className="text-[13.5px] text-white/70 mb-5 max-w-lg leading-relaxed">
                Career advice, a warm intro, a coffee chat, a round, a structured
                4-step request that lands in {member.displayName.split(' ')[0]}&rsquo;s
                Clubhouse inbox.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href={`/ask?personId=${storeMatch.personId}`}
                  data-testid="member-detail-reach-out-cta"
                  className="bg-[#c8a84b] hover:bg-[#d4b75a] text-[#0a1628] text-[13px] font-semibold uppercase tracking-[0.14em] px-6 py-3 rounded-lg transition-colors whitespace-nowrap"
                >
                  Send a request &rarr;
                </Link>
                <Link
                  href="/player/requests"
                  className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-white/70 hover:text-white transition-colors"
                >
                  Track your requests &rarr;
                </Link>
              </div>
            </div>
          ) : claimedBySomeoneElse ? (
            <div className="px-7 sm:px-10 py-8 bg-[#fdfcf9] border-t border-[rgba(180,168,150,0.3)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <p className="text-[#0a1628] text-base font-medium font-heading inline-flex items-center gap-2">
                  <span aria-hidden className="w-1.5 h-1.5 rounded-full bg-[#2d6a4f]" />
                  {member.displayName.split(' ')[0]} is in the Clubhouse
                </p>
                <p className="text-[12.5px] text-ink-muted mt-1 max-w-md">
                  Claim your own card and you can send {member.displayName.split(' ')[0]} a
                  request directly.
                </p>
              </div>
              <Link
                href={claimHref}
                data-testid="member-detail-claim-cta"
                className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#990000] hover:underline whitespace-nowrap"
              >
                Find your card &rarr;
              </Link>
            </div>
          ) : isApprovedViewer ? (
            /* A member on somebody else's unclaimed card. They know who they
               are, and they are the only person here who can get this card
               filled, so the ask is to pull them in rather than "is this
               you?". 370 of 404 cards are unclaimed. */
            <div className="px-7 sm:px-10 py-8 bg-[#fdfcf9] border-t border-[rgba(180,168,150,0.3)] flex flex-col sm:flex-row items-start sm:items-end justify-between gap-4">
              <div>
                <p className="text-[#0a1628] text-base font-medium font-heading">
                  {member.displayName.split(' ')[0]} is not in yet.
                </p>
                <p className="text-[12.5px] text-ink-muted mt-1 max-w-md">
                  If you know {member.displayName.split(' ')[0]}, a note from you
                  is the thing that works. We have no email for this card.
                </p>
              </div>
              <InviteMemberButton
                name={member.displayName}
                bookId={member.id}
                viewerName={viewerName}
                variant="block"
              />
            </div>
          ) : (
            <div className="px-7 sm:px-10 py-8 bg-[#fdfcf9] border-t border-[rgba(180,168,150,0.3)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <p
                  className="text-[#0a1628] text-base font-medium font-heading"
                >
                  Is this you?
                </p>
                <p className="text-[12.5px] text-ink-muted mt-1 max-w-md">
                  Sign in to claim your card or reach out to other members.
                </p>
              </div>
              <Link
                href={claimHref}
                data-testid="member-detail-claim-cta"
                className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#990000] hover:underline whitespace-nowrap"
              >
                {claimLabel} &rarr;
              </Link>
            </div>
          )}

          {/* For anyone who is not a member yet, which from now on includes
              everyone arriving from a teammate's text message. Keyed on
              isApprovedViewer rather than on being signed out, because
              somebody who signed in and has not claimed anything yet is
              exactly the person still asking what this is. */}
          {!isApprovedViewer && <WhatThisIs inset />}
        </div>

        {/* Back link below card */}
        <div className="mt-8 text-center">
          <Link
            href="/member-book"
            className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-muted hover:text-[#0a1628] transition-colors"
          >
            &larr; The Member Book
          </Link>
        </div>
      </div>
    </div>
  )
}

function Section({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <section className="px-7 sm:px-10 py-7 border-b border-[rgba(180,168,150,0.3)] last:border-b-0">
      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-muted mb-3">
        {title}
      </p>
      {children}
    </section>
  )
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="bg-[#fdfcf9] border border-[rgba(180,168,150,0.4)] rounded-lg px-4 py-3">
      <p
        className="text-2xl text-[#0a1628] font-medium leading-none font-heading"
      >
        {value}
      </p>
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-muted mt-1.5">
        {label}
      </p>
    </div>
  )
}
