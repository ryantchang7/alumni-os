/**
 * Everything the Clubhouse holds about one member, and how to take it away.
 *
 * /privacy already promises both: "Email rtchang@upenn.edu to access,
 * correct, export, or request deletion of your personal data. We will honor
 * these requests within a reasonable time." Until now there was no
 * mechanism behind that sentence, so honouring it meant hand-editing a
 * Redis blob and hoping no collection was missed. There are 39 of them and
 * 25 carry a name, an email, an account id or a person id.
 *
 * **The rule, decided deliberately: unlink the person, keep the record.**
 * What they typed about themselves is deleted outright. What they
 * contributed to other people's threads stays, reattributed to "A former
 * member", because a comment vanishing out of a conversation deletes part
 * of somebody else's history too. Their Member Book card and roster line
 * are untouched: those come from Penn's published rosters, not from them,
 * and the card simply goes back to unclaimed.
 *
 * One rule set drives both the preview and the real run, so what a member
 * is shown before they confirm cannot drift from what actually happens.
 */

import type { Store } from '@/lib/store/types'

/** What a reattributed row says instead of a name. */
export const FORMER = 'A former member'

export interface Erasure {
  /** Rows deleted outright. */
  removed: { label: string; count: number; why: string }[]
  /** Rows kept with the person taken out of them. */
  anonymised: { label: string; count: number; why: string }[]
  /** Deliberately untouched, said out loud so nobody is surprised later. */
  kept: { label: string; why: string }[]
}

interface Who {
  accountId: string
  personId?: string
  /** Primary plus any alternates, lowercased — some rows key on email. */
  emails: Set<string>
}

function who(store: Store, accountId: string): Who | null {
  const account = store.accounts.find(a => a.id === accountId)
  if (!account) return null
  const emails = new Set<string>()
  if (account.email) emails.add(account.email.toLowerCase().trim())
  for (const e of account.alternateEmails ?? []) emails.add(e.toLowerCase().trim())
  return { accountId, personId: account.linkedPersonId, emails }
}

const empty = (): Erasure => ({ removed: [], anonymised: [], kept: [] })

/** Delete every matching row. `assign` is omitted on a dry run. */
function drop<T>(
  out: Erasure,
  label: string,
  why: string,
  rows: T[] | undefined,
  pred: (r: T) => boolean,
  dry: boolean,
  assign: (kept: T[]) => void,
): void {
  if (!rows || rows.length === 0) return
  const hits = rows.filter(pred)
  if (hits.length === 0) return
  out.removed.push({ label, count: hits.length, why })
  if (!dry) assign(rows.filter(r => !pred(r)))
}

/** Keep every matching row, with `fix` taking the person out of it. */
function scrub<T>(
  out: Erasure,
  label: string,
  why: string,
  rows: T[] | undefined,
  pred: (r: T) => boolean,
  fix: (r: T) => void,
  dry: boolean,
): void {
  if (!rows || rows.length === 0) return
  const hits = rows.filter(pred)
  if (hits.length === 0) return
  out.anonymised.push({ label, count: hits.length, why })
  if (!dry) for (const r of hits) fix(r)
}

/**
 * The whole erasure, in one place.
 *
 * `dry: true` counts without touching anything — that is the preview the
 * member confirms against. `dry: false` applies exactly the same rules to
 * the store it is handed, which must be a store inside `mutateStore`.
 */
export function eraseMember(store: Store, accountId: string, dry: boolean): Erasure | null {
  const me = who(store, accountId)
  if (!me) return null
  const out = empty()
  const mine = (id?: string) => id === me.accountId
  const minePerson = (id?: string) => !!me.personId && id === me.personId
  const myEmail = (e?: string) => !!e && me.emails.has(e.toLowerCase().trim())

  // ── Deleted outright: things that are wholly about them ──────────────────

  drop(out, 'Your member card', 'Bio, city, employer, email, phone, photo, home course, everything you filled in.',
    store.personEnrichments, r => minePerson(r.personId), dry, k => { store.personEnrichments = k })

  drop(out, 'Travel posts and open asks', 'They name where you are and when, so they go rather than linger unattributed.',
    store.openRequests, r => mine(r.fromAccountId), dry, k => { store.openRequests = k })

  drop(out, 'Career Room posts', 'Each one carries a contact email, and an ask with nobody to answer it is noise.',
    store.careerPosts, r => mine(r.postedByAccountId), dry, k => { store.careerPosts = k })

  drop(out, 'Your RSVPs', 'You come off the tee sheets and guest lists you were on.',
    store.clubhouseGatheringRequests, r => mine(r.fromAccountId) || myEmail(r.fromEmail), dry,
    k => { store.clubhouseGatheringRequests = k })

  drop(out, 'Offers to host', 'An offer to host is only meaningful attached to a person.',
    store.travelHostOffers, r => mine(r.byAccountId), dry, k => { store.travelHostOffers = k })

  drop(out, 'Reactions', 'Emoji reactions you left.',
    store.momentReactions, r => mine(r.fromAccountId), dry, k => { store.momentReactions = k })

  drop(out, 'Spotlight nominations you filed', 'Private queue entries of yours.',
    store.spotlightNominations, r => mine(r.byAccountId), dry, k => { store.spotlightNominations = k })

  drop(out, 'Any spotlight written about you', 'A feature is about a person, so it goes with them.',
    store.alumniSpotlights, r => minePerson(r.personId), dry, k => { store.alumniSpotlights = k })

  drop(out, 'Your claim request', 'It holds the name and email you claimed the card with.',
    store.profileClaimRequests, r => mine(r.requesterAccountId) || myEmail(r.requesterEmail), dry,
    k => { store.profileClaimRequests = k })

  drop(out, 'Ideas you sent', 'Each carries your name and email.',
    store.ideaSubmissions, r => mine(r.accountId) || myEmail(r.email), dry, k => { store.ideaSubmissions = k })

  drop(out, 'Player outreach', 'Private requests you sent, and private requests sent to you.',
    store.playerAlumniRequests, r => myEmail(r.fromEmail) || minePerson(r.alumniPersonId), dry,
    k => { store.playerAlumniRequests = k })

  drop(out, 'Notifications', 'Your bell.',
    store.notifications, r => mine(r.accountId), dry, k => { store.notifications = k })

  drop(out, 'Push subscriptions', 'The browsers you allowed notifications on.',
    store.pushSubscriptions, r => mine(r.accountId), dry, k => { store.pushSubscriptions = k })

  // ── Kept, with the person taken out ──────────────────────────────────────

  scrub(out, 'Moments you posted', `Photos and captions stay on the wall as "${FORMER}".`,
    store.moments, r => mine(r.postedByAccountId),
    r => { r.postedByAccountId = ''; r.postedByPersonId = undefined; r.postedByName = FORMER }, dry)

  scrub(out, 'Moments you were tagged in', 'Your tag comes off photos other people posted.',
    store.moments, r => !!me.personId && r.taggedPersonIds.includes(me.personId),
    r => { r.taggedPersonIds = r.taggedPersonIds.filter(id => id !== me.personId) }, dry)

  scrub(out, 'Comments you left', 'Removing them would tear holes in other people’s threads.',
    store.momentComments, r => mine(r.fromAccountId),
    r => { r.fromAccountId = ''; r.fromPersonId = undefined; r.fromName = FORMER }, dry)

  scrub(out, 'Gatherings you hosted', 'Other members RSVP’d to these, so the event stays and the host line changes.',
    store.clubhouseGatherings, r => minePerson(r.hostPersonId),
    r => { r.hostPersonId = undefined; r.hostName = FORMER }, dry)

  scrub(out, 'Questions and answers', 'The thread stays, your name comes off it.',
    store.teamQuestions,
    r => mine(r.askerAccountId) || r.answers.some(a => mine(a.responderAccountId)),
    r => {
      if (mine(r.askerAccountId)) { r.askerAccountId = ''; r.askerName = FORMER; r.askerGradYear = undefined }
      for (const a of r.answers) {
        if (mine(a.responderAccountId)) { a.responderAccountId = ''; a.responderName = FORMER }
      }
    }, dry)

  scrub(out, 'Messages you sent', 'The other person keeps their own conversation; your name comes off your side of it.',
    store.chatMessages, r => mine(r.fromAccountId),
    r => { r.fromAccountId = ''; r.fromName = FORMER }, dry)

  scrub(out, 'Conversations you were in', 'You are taken off the member list and the read receipts.',
    store.chatConversations, r => r.memberAccountIds.includes(me.accountId) || mine(r.createdByAccountId),
    r => {
      r.memberAccountIds = r.memberAccountIds.filter(id => id !== me.accountId)
      if (mine(r.createdByAccountId)) r.createdByAccountId = ''
    }, dry)

  scrub(out, 'Read receipts', 'Your id comes out of who-has-read lists.',
    store.chatMessages, r => r.readByAccountIds.includes(me.accountId),
    r => { r.readByAccountIds = r.readByAccountIds.filter(id => id !== me.accountId) }, dry)

  scrub(out, 'Payment records', 'Amount and date stay so a charge can still be reconciled. Your name and email do not.',
    store.donations, r => mine(r.accountId) || myEmail(r.donorEmail),
    r => { r.accountId = undefined; r.donorEmail = ''; r.donorName = FORMER }, dry)

  scrub(out, 'History you contributed', 'Rosters, photographs and corrections about the program stay in the record, unsigned.',
    store.historyContributions, r => mine(r.accountId) || myEmail(r.email),
    r => { r.accountId = undefined; r.name = FORMER; r.email = undefined }, dry)

  scrub(out, 'Memorials you submitted', 'The memorial is about someone else and stays. Your name comes off it.',
    store.memorials, r => mine(r.requestedByAccountId),
    r => { r.requestedByAccountId = undefined; r.requestedByName = FORMER }, dry)

  scrub(out, 'Captaincies you reported', 'Program history, unsigned.',
    store.teamCaptaincies, r => mine(r.requestedByAccountId),
    r => { r.requestedByAccountId = undefined; r.requestedByName = FORMER }, dry)

  scrub(out, 'Roster corrections you sent', 'Program history, unsigned.',
    store.rosterYearCorrections, r => mine(r.requestedByAccountId),
    r => { r.requestedByAccountId = undefined; r.requestedByName = FORMER }, dry)

  scrub(out, 'Spotlights you wrote', 'The feature is about someone else. Your byline comes off.',
    store.alumniSpotlights, r => mine(r.featuredByAccountId),
    r => { r.featuredByAccountId = '' }, dry)

  // ── The account row goes last, so the rules above can still read it ──────

  drop(out, 'Your account', 'Your email address, your Google sign-in link, and your sign-in itself.',
    store.accounts, r => r.id === me.accountId, dry, k => { store.accounts = k })

  // ── Said out loud ────────────────────────────────────────────────────────

  out.kept.push({
    label: 'Your Member Book card and roster line',
    why: 'These come from the rosters Penn published, not from anything you gave us. The card goes back to unclaimed, so you can claim it again later if you want to.',
  })
  out.kept.push({
    label: 'Encrypted backups from the last 30 days',
    why: 'They still hold the old copy and age out on their own, which is what the privacy policy already says.',
  })

  return out
}

/** Count what deletion would do, touching nothing. */
export function planErasure(store: Store, accountId: string): Erasure | null {
  return eraseMember(store, accountId, true)
}

/** Everything held about one member, for them to download. */
export function collectMemberData(store: Store, accountId: string): Record<string, unknown> | null {
  const me = who(store, accountId)
  if (!me) return null
  const mine = (id?: string) => id === me.accountId
  const minePerson = (id?: string) => !!me.personId && id === me.personId
  const myEmail = (e?: string) => !!e && me.emails.has(e.toLowerCase().trim())
  const convoIds = new Set(
    store.chatConversations.filter(c => c.memberAccountIds.includes(me.accountId)).map(c => c.id),
  )

  return {
    exportedAt: new Date().toISOString(),
    readMe:
      'Everything the Penn Golf Clubhouse holds about you. Your Member Book card comes from rosters Penn published; the rest you gave us. Messages list only the ones you sent, because the other half of a conversation belongs to the person you were talking to.',
    account: store.accounts.find(a => a.id === me.accountId) ?? null,
    memberBookCard: me.personId ? (store.people.find(p => p.id === me.personId) ?? null) : null,
    rosterLines: me.personId ? store.teamMemberships.filter(m => m.personId === me.personId) : [],
    profile: store.personEnrichments.filter(e => minePerson(e.personId)),
    moments: store.moments.filter(m => mine(m.postedByAccountId)),
    comments: store.momentComments.filter(c => mine(c.fromAccountId)),
    reactions: store.momentReactions.filter(r => mine(r.fromAccountId)),
    gatheringsHosted: store.clubhouseGatherings.filter(g => minePerson(g.hostPersonId)),
    rsvps: store.clubhouseGatheringRequests.filter(r => mine(r.fromAccountId) || myEmail(r.fromEmail)),
    openRequests: store.openRequests.filter(r => mine(r.fromAccountId)),
    careerPosts: store.careerPosts.filter(p => mine(p.postedByAccountId)),
    hostOffers: store.travelHostOffers.filter(o => mine(o.byAccountId)),
    questionsAsked: store.teamQuestions.filter(q => mine(q.askerAccountId)),
    answersGiven: store.teamQuestions.flatMap(q =>
      q.answers.filter(a => mine(a.responderAccountId)).map(a => ({ question: q.question, ...a })),
    ),
    conversations: store.chatConversations
      .filter(c => convoIds.has(c.id))
      .map(c => ({ id: c.id, type: c.type, name: c.name, createdAt: c.createdAt })),
    messagesYouSent: store.chatMessages.filter(m => mine(m.fromAccountId)),
    payments: store.donations
      .filter(d => mine(d.accountId) || myEmail(d.donorEmail))
      .map(d => ({ amountCents: d.amountCents, currency: d.currency, createdAt: d.createdAt })),
    historyContributions: store.historyContributions?.filter(h => mine(h.accountId) || myEmail(h.email)) ?? [],
    memorialsSubmitted: store.memorials?.filter(m => mine(m.requestedByAccountId)) ?? [],
    claimRequests: store.profileClaimRequests.filter(
      r => mine(r.requesterAccountId) || myEmail(r.requesterEmail),
    ),
    ideasSent: store.ideaSubmissions.filter(i => mine(i.accountId) || myEmail(i.email)),
    spotlightNominations: store.spotlightNominations.filter(n => mine(n.byAccountId)),
    notifications: store.notifications.filter(n => mine(n.accountId)),
    pushSubscriptions: store.pushSubscriptions.filter(p => mine(p.accountId)).map(p => ({
      endpoint: p.endpoint,
      createdAt: p.createdAt,
    })),
  }
}
