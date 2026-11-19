export interface Team {
  id: string
  schoolName: string
  teamName: string
  sport: string
  gender: string
  slug: string
  websiteUrl: string
  createdAt: string
}

export interface ScrapeRun {
  id: string
  teamId: string
  seedUrl: string
  status: 'pending' | 'running' | 'complete' | 'failed'
  startedAt: string
  finishedAt?: string
  summary?: string
  logs: string[]
}

export interface CrawledPage {
  id: string
  scrapeRunId: string
  teamId: string
  url: string
  title?: string
  status: number
  pageType: string
  fetchedAt: string
  contentHash?: string
  htmlPreview?: string
  warnings: string[]
}

export interface ExtractedRosterEntry {
  id: string
  scrapeRunId: string
  crawledPageId: string
  teamId: string
  fullName: string
  classLabel?: string
  hometown?: string
  highSchool?: string
  bioUrl?: string
  sourceUrl: string
  seasonYear?: string
  rawText?: string
  extractionConfidence: number
  status: 'extracted' | 'promoted' | 'rejected'
  createdAt: string
}

export interface Person {
  id: string
  canonicalName: string
  normalizedName: string
  firstName?: string
  lastName?: string
  createdAt: string
}

export interface TeamMembership {
  id: string
  personId: string
  teamId: string
  memberRole?: 'current_player' | 'alumni' | 'parent' | 'coach'
  /** Free-text relationship label for non-roster members (e.g. "Parent of
   * John Smith C'24", "C'04, plays out of Merion"). Shown on their
   * Member Book entry; ignored for current_player and alumni. */
  parentRelationship?: string
  /** Which door a non-roster member came through. memberRole 'parent' is
   * the storage bucket for everyone without a roster line, so this is the
   * only thing that tells a Penn alum who plays golf apart from a player's
   * parent. Absent on every row created before the door was split, and
   * those were all family or affiliates, so readers default to 'family'. */
  nonRosterKind?: 'golfer' | 'family' | 'friend'
  memberStatus?: 'imported' | 'verified' | 'active'
  rosterStartYear?: number
  rosterEndYear?: number
  classYearEstimate?: string
  classLabel?: string
  hometown?: string
  highSchool?: string
  bioUrls: string[]
  sourceUrls: string[]
  confidence: number
  publishedToNetwork?: boolean
  publishedAt?: string
  publishedByRole?: 'captain' | 'staff' | 'admin'
  createdAt: string
  updatedAt: string
}

export interface ReviewItem {
  id: string
  teamId: string
  type: 'low_confidence_extraction' | 'duplicate_candidate' | 'missing_required_field' | 'promotion_conflict'
  title: string
  description: string
  relatedExtractedEntryId?: string
  relatedPersonId?: string
  status: 'open' | 'approved' | 'rejected' | 'resolved'
  priority: 'low' | 'normal' | 'high'
  createdAt: string
}

export interface HistoricalImportRun {
  id: string
  teamId: string
  baseRosterUrl: string
  status: 'pending' | 'running' | 'complete' | 'failed'
  currentSeason: string
  earliestSeason: string
  startedAt: string
  finishedAt?: string
  totalSeasons: number
  completedSeasons: number
  successfulSeasons: number
  failedSeasons: number
  totalEntries: number
  promotedCount?: number
  logs: string[]
}

export interface HistoricalSeasonResult {
  id: string
  historicalImportRunId: string
  teamId: string
  seasonYear: string
  url: string
  status: 'pending' | 'running' | 'complete' | 'failed' | 'skipped'
  entriesExtracted: number
  warningCount: number
  errorMessage?: string
  scrapeRunId?: string
  createdAt: string
  updatedAt: string
}

export interface PersonEnrichment {
  id: string
  personId: string
  teamId: string
  currentRole?: string
  currentCompany?: string
  industry?: string
  city?: string
  state?: string
  country?: string
  // Extra locations (e.g. "winters in FL", "summers on Cape Cod"). The primary
  // city/state above is the home base; these are additional places the member
  // wants to show up on the Member Map.
  additionalLocations?: Array<{ city?: string; state?: string; label?: string }>
  // "On the loop" — a current trip the member wants other Penn Golf alumni
  // in that city to know about. Auto-expires past endDate.
  inTown?: {
    city?: string
    state?: string
    startDate?: string  // ISO date, e.g. "2026-06-05"
    endDate?: string
    note?: string       // "open to a round" / "playing Pine Valley Saturday"
  }
  email?: string
  phone?: string
  linkedinUrl?: string
  photoUrl?: string
  personalWebsiteUrl?: string
  notes?: string
  relationshipStatus?: 'not_started' | 'identified' | 'drafted' | 'contacted' | 'replied' | 'met' | 'do_not_contact'
  verificationStatus: 'unverified' | 'source_backed' | 'manually_verified' | 'needs_review'
  sourceUrls: string[]
  // Alumni self-service fields
  alumniBio?: string
  helpTopics?: string[]
  contactPreference?: 'team_intro' | 'email_ok' | 'linkedin_ok' | 'not_available'
  availabilityLevel?: 'one_per_month' | 'two_per_month' | 'open' | 'paused'
  openToGolfRounds?: boolean
  openToCoffee?: boolean
  openToMentorship?: boolean
  openToWarmIntroductions?: boolean
  favoritePennGolfMemory?: string
  favoriteCourses?: string
  homeCourse?: string
  /** Member opted out of providing a home course — they're not a member
   *  at a club. Suppresses the required-field check on save. */
  noHomeCourse?: boolean
  /** USGA handicap index as a free-form string. Stored as the user
   *  enters it so we can hold both numeric indexes ("12.4") and the
   *  preset categories "Scratch" and "Beginner / Learning". */
  handicap?: string
  /** GHIN number (USGA Golf Handicap and Information Network). Display +
   *  credential only — there is no free public API to auto-sync the live
   *  index from it, so members still enter `handicap` themselves. Digits
   *  only, stored as a string to preserve any leading zeros. */
  ghin?: string
  interests?: string
  memberSince?: string
  visibleToPlayers?: boolean
  optedOutAt?: string
  createdAt: string
  updatedAt: string
}

export interface Pre2000Candidate {
  id: string
  teamId: string
  name: string
  years?: string
  signal?: string
  sourceUrl?: string
  sourceType?: string
  reviewStatus: 'not_reviewed' | 'confirmed' | 'rejected' | 'needs_more_info'
  notes?: string
  createdAt: string
}

export interface EnrichmentSource {
  id: string
  personId: string
  teamId: string
  url: string
  title?: string
  sourceType: 'team_roster' | 'company_bio' | 'personal_site' | 'linkedin_public' | 'news_article' | 'manual_note' | 'other'
  notes?: string
  createdAt: string
}

export interface PlayerAlumniRequest {
  id: string
  teamId: string
  alumniPersonId: string
  fromName: string
  fromEmail?: string
  purpose: 'career_advice' | 'coffee_chat' | 'mentorship' | 'golf_connection' | 'warm_introduction' | 'internship_guidance' | 'interview_prep' | 'resume_review' | 'golf_round' | 'city_advice' | 'drinks_informal' | 'general_intro' | 'job_referral' | 'grad_school' | 'custom'
  context?: string
  additionalContext?: string
  message: string
  status: 'requested' | 'seen' | 'accepted' | 'declined' | 'suggested' | 'responded' | 'closed'
  responseMessage?: string
  respondedAt?: string
  suggestedPersonId?: string
  suggestedPersonName?: string
  closedAt?: string
  createdAt: string
  updatedAt: string
}

/**
 * "I played 1999-2003, not 2000-2002."
 *
 * Peyton Wallace emailed that on 2026-11-08 and he was right: his four
 * letter seasons ran wider than the two roster pages Penn still has
 * online. The only way to tell anyone was to email Ryan, and the only way
 * to fix it was a code change.
 *
 * Keyed by Member Book id rather than person id, so a card nobody has
 * claimed can still be corrected, and so the correction survives a member
 * relinking. The books themselves are never edited: the men's carries a
 * checksum and the women's declares itself built only from published
 * rosters, so a correction is an overlay read on top of them.
 *
 * Approving one also writes the member's TeamMembership roster years,
 * which is what era matching and Your Era read.
 */
export interface RosterYearCorrection {
  id: string
  teamId: string
  /** Member Book entry this corrects. */
  memberId: string
  /** Who asked. Absent when a captain enters a correction directly. */
  requestedByAccountId?: string
  requestedByName: string
  /** What the book says today, captured at request time so a reviewer can
   *  see what is being changed without re-deriving it. */
  previousStartYear: number | null
  previousEndYear: number | null
  startYear: number
  endYear: number
  /** The member's own words. Often the only evidence there is. */
  note?: string
  status: 'pending' | 'approved' | 'declined'
  reviewedByEmail?: string
  reviewedAt?: string
  createdAt: string
  updatedAt: string
}

/**
 * Who captained the team in a given season, entered at runtime.
 *
 * Not a permission. `src/lib/captains.ts` decides who can approve a claim;
 * this records a fact about a season that ended, in most cases, decades
 * before the Clubhouse existed. The committed list lives in
 * `src/lib/member-book/team-captains.ts` and this is the overlay on top of
 * it, so a captaincy somebody mentions in an email is recorded the same
 * afternoon rather than at the next deploy.
 *
 * `years` are season-END years: 2005 is the 2004-05 season. An empty
 * `years` with no `note` is how a row is withdrawn.
 */
export interface TeamCaptaincyRecord {
  id: string
  teamId: string
  /** Member Book entry this captaincy belongs to. */
  memberId: string
  /** Kept for the audit line, so the row is readable without the book. */
  displayName: string
  /** Season-end years. Empty means the captaincy is known and the year is not. */
  years: number[]
  /** One of two or more captains that season. Penn has used co-captains for
   *  most of its history, and "Team Captain" on a shared job overstates it. */
  shared?: boolean
  /** What is uncertain, or where it came from. Shown on the card. */
  note?: string
  /**
   * Pending when the member said it about their own card, approved when a
   * founder entered or confirmed it. Only approved rows render.
   *
   * A member may say "I captained in 1994" — and for the men's club era and
   * the women's first five seasons they are the only source there will ever
   * be — but a card reading "Team Captain" because its owner typed it is
   * worth nothing to the people reading it. So the member tells us and a
   * human agrees, exactly like a roster-year correction.
   */
  status: 'pending' | 'approved' | 'declined'
  /** Absent when a founder entered it directly. */
  requestedByAccountId?: string
  requestedByName?: string
  reviewedByEmail?: string
  reviewedAt?: string
  /** Who last wrote the row. A founder's email, or the member's own name. */
  setByEmail: string
  createdAt: string
  updatedAt: string
}

/**
 * A Penn golfer who has died, as the store holds it.
 *
 * The committed memorials live in `src/lib/member-book/in-memoriam.ts`;
 * this is the overlay. Two things write it: a member submitting one, and
 * the founder approving or entering one.
 *
 * Nothing here renders until `status` is 'approved'. That is not the usual
 * caution about data quality — telling the Clubhouse that a living alumnus
 * has died is the worst mistake this site is capable of making, and it is
 * one a stranger with an account could make in thirty seconds. So the
 * member says it, a human agrees, and 'declined' is a permanent suppressor
 * that also overrides a committed memorial, which is the undo.
 */
export interface MemorialRecord {
  id: string
  teamId: string
  /** Member Book entry this remembers. Never free text: a card must exist. */
  memberId: string
  /** Snapshot, so the row reads without the book. */
  displayName: string
  /** Year of death. The one fact a memorial cannot be published without. */
  diedYear?: number
  /** "18 January 2022", when the source gives a day. */
  diedOn?: string
  ageAtDeath?: number
  /** Biography paragraphs, in order. */
  life?: string[]
  /** Golf achievements, one line each. */
  achievements?: string[]
  /** Personal memories, each with who said it. */
  memories?: Array<{ text: string; from: string; context?: string }>
  /** Who told the Clubhouse. A name, never an address. */
  contributedBy?: string
  /** Hosted image URL. */
  photoUrl?: string
  /** Where it came from, in the submitter's words. */
  sourceText?: string
  /** What is not established. Rendered on the memorial, never hidden. */
  uncertain?: string
  status: 'pending' | 'approved' | 'declined'
  requestedByAccountId?: string
  requestedByName?: string
  reviewedByEmail?: string
  reviewedAt?: string
  /** Why a founder declined, for the audit trail. Never rendered publicly. */
  reviewNote?: string
  setByEmail: string
  createdAt: string
  updatedAt: string
}

/**
 * Something an alumnus knows that no official record holds.
 *
 * Penn Athletics publishes no women's roster before 2004-05 and no men's
 * roster at all for the club decade, 1983 to 1992. Every one of those gaps
 * closes the same way: somebody who was there says so. Until now the only
 * route for that was emailing Ryan, which is how the five women's seasons,
 * the club-era names and Stacy Kress's first-recruit account all arrived.
 *
 * This is that same conversation with a form in front of it. Nothing
 * submitted here is published by submitting it: a contribution is a
 * message with structure, and a human reads it and decides what the record
 * becomes.
 */
export interface HistoryContribution {
  id: string
  teamId: string
  /** What they are offering, so the queue can be triaged. */
  kind: 'roster' | 'photo' | 'result' | 'story' | 'memorial' | 'correction' | 'other'
  /** Which program it concerns, when they say. */
  program?: 'mens' | 'womens'
  /** Seasons or years in their own words: "1987 or 88", "the mid-90s". */
  period?: string
  /** The contribution itself. */
  message: string
  /** Member Book card this is about, when they picked one. */
  aboutMemberId?: string
  /** Hosted image URLs they attached. */
  photoUrls?: string[]
  /** Present when the submitter was signed in. */
  accountId?: string
  name: string
  /** Only ever shown to the founder. Never rendered on a public page. */
  email?: string
  /**
   * Did they give permission to publish what they sent?
   *
   * Stacy Kress Politziner sent a photograph she took at Princeton in the
   * programme's first season and Ryan asked her before using it. That is
   * the right order, and asking it on the form is cheaper than asking it
   * in an email thread a week later.
   */
  mayPublish?: boolean
  status: 'new' | 'in-progress' | 'applied' | 'archived'
  /** Founder's working note. Never public. */
  reviewNote?: string
  reviewedByEmail?: string
  reviewedAt?: string
  createdAt: string
  updatedAt: string
}

export interface ClubhouseProfileClaimRequest {
  id: string
  teamId: string
  /** Member Book entry id (the public directory). */
  memberId: string
  /** Resolved team-store person id, captured at claim time so the captain
   * approval handler can link the account without re-doing the bridge. */
  personId?: string
  requesterName: string
  /** 'strong' when the Google account name matches the book entry, else
   *  'weak'. Computed at claim time; shown in the approval queue so bulk
   *  approve is a judgment rather than a coin flip. */
  matchHint?: 'strong' | 'weak'
  /** Answered on the waiting page while the claim is pending — applied to
   *  their enrichment the moment they're approved, so the Map and the
   *  open-to lists fill up as people join rather than staying empty. */
  setupCity?: string
  setupState?: string
  setupOpenTo?: Array<'golf' | 'coffee' | 'mentorship' | 'intros'>
  requesterEmail: string
  /** Account id of the signed-in claimer. Present for the new captain-
   * gated flow; absent for legacy public-form claims. */
  requesterAccountId?: string
  pennGolfYears?: string
  note?: string
  status: 'pending' | 'approved' | 'declined'
  createdAt: string
  updatedAt: string
  respondedAt?: string
}

export interface ClubhouseGathering {
  id: string
  teamId: string
  type: 'round' | 'coffee' | 'drinks' | 'dinner' | 'event'
  title: string
  description?: string
  hostPersonId?: string
  hostName: string
  city?: string
  state?: string
  venue?: string
  /** Human-readable, host-typed: "Saturday, August 22, 2026". Display only. */
  dateText: string
  /** Machine-readable YYYY-MM-DD. The answer to "has this happened yet?".
   * Optional because gatherings created before the host form captured a real
   * date only have `dateText` — see src/lib/gatherings/date.ts. */
  dateISO?: string
  timeText?: string
  capacity?: number
  audience: 'players' | 'alumni' | 'both'
  vibe?: 'casual' | 'competitive' | 'career' | 'social' | 'formal'
  status: 'open' | 'full' | 'closed'
  /** Optional host-supplied photo or short video clip of the venue/vibe. */
  imageUrl?: string
  /** Optional Google Maps link the host pasted. When absent, the card
   * auto-generates a Maps search from venue + city/state. */
  mapsUrl?: string
  /** Marks a seeded/demo gathering so the UI can label it "Example". Real
   * gatherings created by hosts never get this flag. */
  isExample?: boolean
  createdAt: string
  updatedAt: string
}

export interface ClubhouseGatheringRequest {
  id: string
  gatheringId: string
  teamId: string
  /** Account that submitted the RSVP (set when an approved member RSVPs).
   * Lets us de-dup, link to profiles, and email the attendee later. */
  fromAccountId?: string
  /** Person this row is for, when the host added them directly. Most of the
   * roster has no account yet, so without this a player on the tee sheet
   * would be a name with nothing to click. */
  fromPersonId?: string
  fromName: string
  fromEmail?: string
  note?: string
  status: 'requested' | 'accepted' | 'declined' | 'closed'
  /** Optional pairing for a round, e.g. "Group 1". Free text so a host can
   * write whatever the day actually looks like. */
  groupLabel?: string
  createdAt: string
  updatedAt: string
  respondedAt?: string
}

export interface Account {
  id: string
  email: string
  googleSub: string
  name?: string
  image?: string
  linkedPersonId?: string
  /**
   * ISO timestamp the account claimed its card, i.e. when `linkedPersonId`
   * was first set. Distinct from `createdAt`, which is when they first signed
   * in with Google: people sign in, look around, and claim later, sometimes
   * much later. "Joined the Clubhouse" means this, and the weekly digest and
   * the Just Joined strip both read it. Absent on accounts linked before this
   * field existed, so readers fall back to `createdAt`.
   */
  linkedAt?: string
  teamId: string
  createdAt: string
  updatedAt: string
  /** ISO timestamp of the last weekly digest email sent to this account. */
  lastDigestSentAt?: string
  /** When this account was last written to about claiming a card. Set only
   *  for accounts that signed in and never linked to a person, so a second
   *  run of the nudge does not write to the same people twice. */
  claimNudgeSentAt?: string
  /** Other addresses the same person signs in with. Signing in with one
   *  of these lands in THIS account rather than making a second one.
   *  Stacy Kress Politziner arrived as both stacypolitziner@gmail.com and
   *  slkress@comcast.net, and an alum with a work address and a personal
   *  one is the ordinary case, not the exception. */
  alternateEmails?: string[]
  /** This account is a duplicate of another and should not be used. Set
   *  instead of deleting, so a sign-in that still carries its session can
   *  be redirected rather than dropped, and so the record of the mistake
   *  survives. linkAccountToPerson refuses two accounts on one person by
   *  design, and that guard is not weakened for this. */
  supersededByAccountId?: string
  /** Stripe customer id, set the first time this account interacts with billing. */
  stripeCustomerId?: string
  /** Active subscription state (Founding Member tier). */
  subscription?: {
    status: 'active' | 'trialing' | 'past_due' | 'canceled' | 'incomplete'
    priceId: string
    /** ISO. */
    currentPeriodEnd?: string
    canceledAt?: string
  }
  /** Manually-granted badge ids from /internal/roles. Stacks on top of
   *  the Stripe-derived badges in getBadgesForAccount(). Used to hand
   *  Family & Affiliate, Founding Member, or Supporting Member status
   *  to people who aren't paying through Stripe. */
  manualBadges?: ('founding-member' | 'member' | 'parent')[]
  /** Founder-granted captain access. Stacks on top of the hardcoded
   *  CAPTAIN_EMAILS_BY_TEAM list in src/lib/captains.ts. */
  manualCaptain?: boolean
  /** When true, the member has opted OUT of community-wide notifications
   *  (new member joined, new moment posted). Personal notifications
   *  (a request addressed to them, their claim being approved) ignore this
   *  flag and always send. Defaults to ON (undefined === not muted). */
  mutedCommunityNotifications?: boolean
  /** Current players can opt out of the "Answer the team's questions" queue.
   *  Undefined or true means opted IN; false means opted OUT. */
  answersTeamQuestions?: boolean
  /** Whether the member follows the current team (gets notified on new season
   *  updates/results). Undefined or true means FOLLOWING; false means unfollowed. */
  followsTeam?: boolean
}

/**
 * In-app notification shown in the NavBar bell. One row per (recipient,
 * event). `type` distinguishes personal notifications (request/approved —
 * always delivered) from community broadcasts (new_member/new_moment —
 * suppressed when the recipient muted community updates). Stored newest-
 * first and capped per account to protect the single JSON blob.
 */
export interface AppNotification {
  id: string
  /** Recipient account id — the only account that may read this row. */
  accountId: string
  type: 'request' | 'approved' | 'new_member' | 'new_moment' | 'new_question' | 'question_answered' | 'team_update' | 'spotlight' | 'host_offer' | 'nearby_request' | 'era_teammate' | 'new_round'
  title: string
  body: string
  /** Where clicking the notification takes the member (e.g. '/player'). */
  href?: string
  createdAt: string
  /** ISO timestamp the recipient marked it read; undefined === unread. */
  readAt?: string
}

/**
 * A Web Push subscription endpoint for one account+device. Created when a
 * member taps "Turn on notifications". Deduped by endpoint. Pruned when a
 * push send returns 404/410 (subscription expired/unsubscribed at the
 * push service). Inert unless VAPID keys are configured server-side.
 */
export interface PushSubscriptionRecord {
  id: string
  accountId: string
  endpoint: string
  keys: {
    p256dh: string
    auth: string
  }
  createdAt: string
}

/**
 * One-time donations (separate from the subscription). Recorded on
 * Stripe Checkout completion via webhook.
 */
export interface Donation {
  id: string
  teamId: string
  accountId?: string  // null for anonymous donations
  donorEmail: string
  donorName?: string
  amountCents: number
  currency: string
  stripeCheckoutSessionId: string
  stripePaymentIntentId?: string
  createdAt: string
}

/**
 * A news/article item pulled from the team's official athletics site
 * (Penn Athletics for the men's golf program). De-duplicated by sourceUrl.
 */
export interface TeamNewsItem {
  id: string
  teamId: string
  sourceUrl: string
  title: string
  summary?: string
  imageUrl?: string
  publishedAt?: string
  fetchedAt: string
}

/**
 * A founder-authored Season Tracker entry — qualifying, tournament results,
 * stats, or a general note about the current team. Hand-written from
 * /internal/season (unlike TeamNewsItem, which is auto-fetched). Surfaces as
 * a timeline in the Team Room, newest first.
 */
/** A table parsed out of an uploaded spreadsheet. */
export interface SeasonTable {
  columns: string[]
  rows: string[][]
  fileName: string
  truncated: boolean
}

/** One photo or video in a post, in display order. */
export interface PostMedia {
  url: string
  type: 'image' | 'video'
}

export interface SeasonUpdate {
  id: string
  teamId: string
  /** What kind of update this is — drives the tag on the card. */
  kind: 'qualifying' | 'tournament' | 'stat' | 'note'
  /** Headline, e.g. "Ivy Championship" or "Regional Qualifier". */
  title: string
  /** Freeform date/label, e.g. "May 28" or "Championship Weekend". Display
   * only — a label like "Championship Weekend" is deliberately allowed. */
  dateText: string
  /** Machine-readable YYYY-MM-DD when the update has a real date. Set by the
   * date picker; absent for label-style dateText. See src/lib/gatherings/date.ts. */
  dateISO?: string
  /** The update itself — results, context, who's in contention. */
  body?: string
  /** Optional link to paste — results page, GolfStat, a tweet, an article. */
  linkUrl?: string
  /** Optional label for the link; falls back to the link's domain. */
  linkLabel?: string
  /** Preview image for the link card. Auto-pulled from the link's Open Graph
   * image on save, or set manually by the founder (manual wins). */
  previewImageUrl?: string
  /** Auto-pulled OG title/description for the link preview card. */
  previewTitle?: string
  previewDescription?: string
  /** Photos/videos attached to the update itself — a gear haul, a range
   * session, travel day. Distinct from previewImageUrl, which belongs to
   * the pasted link's preview card. */
  media?: PostMedia[]
  /** A small table lifted out of an uploaded spreadsheet: qualifying scores,
   * tournament averages. Parsed on upload and stored as text, so rendering
   * never depends on the file still being around. */
  table?: SeasonTable
  createdAt: string
  updatedAt: string
}

/**
 * A photo + caption shared to the Penn Golf wall by any signed-in member.
 * Status defaults to 'published' — first-version moderation is admin-side.
 */
export interface ClubhouseMoment {
  id: string
  teamId: string
  postedByAccountId: string
  postedByPersonId?: string
  postedByName: string
  caption: string
  /** The hosted asset URL. Despite the name, this may point at an image OR
   *  a video — `mediaType` disambiguates. Kept as `photoUrl` for backwards
   *  compatibility with seed data. */
  photoUrl: string
  /** Multi-media support: every photo/video in the post, in order. When
   *  present, photoUrl/mediaType mirror media[0] for backwards compat. */
  media?: PostMedia[]
  /** 'image' (default) or 'video'. Older records without this field are
   *  treated as 'image' by the UI. */
  mediaType?: 'image' | 'video'
  /** Visibility tier. 'public' (default) is all approved members.
   *  'locker-room' is current players + alumni only — excludes coach and
   *  family. Older records without this field default to 'public'. */
  audience?: 'public' | 'locker-room'
  taggedPersonIds: string[]
  /** Tags by Member Book id — works for ALL 340 members, claimed or not.
   *  Preferred over taggedPersonIds (kept for compatibility). */
  taggedBookIds?: string[]
  status: 'published' | 'pending' | 'removed'
  /** ISO timestamp when a captain featured this moment. Undefined = not featured. */
  featuredAt?: string
  /** Name of the captain who featured it (snapshot at feature time). */
  featuredByName?: string
  createdAt: string
}

/**
 * A comment on a Moment. Supports one level of threading via
 * `parentCommentId` — top-level comments leave it undefined; replies
 * point at their parent. Two levels deep is the cap; replies to a reply
 * still attach to the original parent (Twitter / Slack model).
 */
export interface MomentComment {
  id: string
  momentId: string
  teamId: string
  /** Account of the commenter. */
  fromAccountId: string
  /** Linked person id (optional — present for approved members). */
  fromPersonId?: string
  /** Snapshot of commenter's name at write time; survives later renames. */
  fromName: string
  body: string
  /** Set when this comment is a reply to another. Undefined for top-level. */
  parentCommentId?: string
  status: 'published' | 'removed'
  createdAt: string
}

/**
 * A reaction to a Moment. One row per (account, moment, emoji) — a user
 * can stack multiple distinct emojis on the same moment but cannot react
 * twice with the same one. Removal is a hard delete (no soft-delete) since
 * reactions carry no narrative weight.
 */
export interface MomentReaction {
  id: string
  momentId: string
  teamId: string
  fromAccountId: string
  /** The emoji character itself (e.g. '🔥', '❤️', '😂'). Stored as the
   *  user-perceived grapheme — clients sort + dedupe on this. */
  emoji: string
  createdAt: string
}

/**
 * Open Requests — member-posted "I'm in town and want to do X" notes.
 * Different from a captain-hosted Gathering (which has venue + time)
 * and different from inTown on the Loop (which is passive). An Open
 * Request says actively "I'm in NYC Aug 5–10, looking for a round;
 * will cover guest fees." Renders as a strip on /the-course
 * (intent=round) and /19th-hole (every other intent).
 *
 * 'intro' is the odd one and the reason this list grew: it is a favour, not
 * a place. /ask could already carry "I need an intro", but only by making
 * you pick the person first, which in a club where 9 of 36 members had
 * filled in what they do meant picking from nobody. It had zero uses in its
 * lifetime. As an open request it goes to the whole club and anyone who
 * knows someone can answer, which is the one thing a small network does
 * better than a big directory.
 */
export type OpenRequestIntent = 'round' | 'drinks' | 'coffee' | 'dinner' | 'intro'

export interface OpenRequest {
  id: string
  teamId: string
  fromAccountId: string
  fromPersonId?: string
  fromName: string
  intent: OpenRequestIntent
  city?: string
  state?: string
  /** ISO date (yyyy-mm-dd). Optional date window. */
  startDate?: string
  endDate?: string
  /** Free-form body, capped at 400 chars by the API. */
  note: string
  /** When intent === 'round', "I'll cover guest fees" — surfaces as a
   *  small pill on the card so visiting alumni see who's offering. */
  guestFeesOffered: boolean
  status: 'open' | 'closed'
  createdAt: string
  updatedAt: string
}

/**
 * Asks-and-Offers board for the Career Room. An "ask" is something an
 * alumnus is looking for (warm intro, role, advice); an "offer" is
 * something an alumnus is willing to give (intros at their firm, seat
 * at a dinner, a job referral). Designed to be the active, signal-rich
 * surface vs. the passive "open to mentorship" booleans on profiles.
 */
export type CareerPostSector =
  | 'finance'
  | 'consulting'
  | 'real-estate'
  | 'law'
  | 'technology'
  | 'startups'
  | 'sports'
  | 'medicine'
  | 'media'
  | 'public-service'
  | 'other'

export interface CareerPost {
  id: string
  teamId: string
  kind: 'ask' | 'offer'
  sector: CareerPostSector
  headline: string
  body?: string
  postedByAccountId: string
  postedByPersonId?: string
  postedByName: string
  contactEmail: string
  status: 'open' | 'closed'
  createdAt: string
  updatedAt: string
}

/**
 * 1-on-1 or group chat between approved members. Direct chats are
 * deduped on creation by exact member set so we never end up with two
 * threads between the same pair.
 */
export interface ChatConversation {
  id: string
  teamId: string
  type: 'direct' | 'group'
  /** Optional name for group chats. */
  name?: string
  memberAccountIds: string[]
  createdByAccountId: string
  /** Bumps on every new message so list-sort by activity is cheap. */
  lastMessageAt?: string
  createdAt: string
}

export interface ChatMessage {
  id: string
  conversationId: string
  teamId: string
  fromAccountId: string
  /** Snapshot of sender name at send time — survives later renames. */
  fromName: string
  body: string
  createdAt: string
  /** Set when the sender edits — the bubble shows an 'edited' marker. */
  editedAt?: string
  /** Soft delete: body is cleared, the bubble reads 'Message deleted'. */
  deletedAt?: string
  /** Account ids that have read this message. */
  readByAccountIds: string[]
}

/**
 * A question an approved member asks the current team. Players (and founders)
 * can answer; answered questions are visible to the asker. Capped to newest 500.
 */
export interface TeamQuestionAnswer {
  id: string
  responderAccountId: string
  responderName: string
  body: string
  createdAt: string
}

export interface TeamQuestion {
  id: string
  askerAccountId: string
  askerName: string
  askerGradYear?: string
  question: string
  /** Players this question is directed at (name snapshot for resilience).
   *  Empty/undefined means it's addressed to the whole team. */
  targets?: { personId: string; name: string }[]
  createdAt: string
  status: 'open' | 'answered'
  answers: TeamQuestionAnswer[]
}

/** A featured-alumni spotlight, curated by a captain or the founder. */
export interface AlumniSpotlight {
  id: string
  personId: string
  /** Name snapshot at feature time (resilient to later edits). */
  name: string
  headline?: string
  blurb: string
  featuredByAccountId: string
  featuredAt: string
}

/** A member's nomination for who to spotlight next. */
export interface SpotlightNomination {
  id: string
  /** Free-text name of the person being nominated. */
  nomineeName: string
  reason?: string
  byAccountId: string
  byName: string
  createdAt: string
}

/** A scheduled team trip/tournament alumni can offer to host around. */
export interface TeamTravelStop {
  id: string
  teamId: string
  eventName: string
  locationText: string
  startDate: string
  endDate?: string
  note?: string
  /** Leaderboard / live-scoring link — pasted in once scores go live for the event. */
  linkUrl?: string
  /** Course website — or a Google Maps link when the club has no site. */
  courseUrl?: string
  /** Small crest / course image for the schedule cards. */
  imageUrl?: string
  /** Final result, filled in after the event — e.g. 'T-3rd of 12 · 289-285-291'. */
  resultText?: string
  createdAt: string
}

/** An alum's offer to host the team at a travel stop. */
export interface TravelHostOffer {
  id: string
  travelStopId: string
  byAccountId: string
  byName: string
  byLocation?: string
  message?: string
  createdAt: string
}

/**
 * An idea submitted via the public /suggest form. Stored regardless of
 * sign-in status. Capped to the newest 200 rows. Founder gets an email +
 * in-app notification on each submission.
 */
export interface IdeaSubmission {
  id: string
  /** Present when the submitter was signed in. */
  accountId?: string
  name: string
  email?: string
  message: string
  createdAt: string
}

export interface Store {
  teams: Team[]
  scrapeRuns: ScrapeRun[]
  crawledPages: CrawledPage[]
  extractedRosterEntries: ExtractedRosterEntry[]
  people: Person[]
  teamMemberships: TeamMembership[]
  reviewItems: ReviewItem[]
  historicalImportRuns: HistoricalImportRun[]
  historicalSeasonResults: HistoricalSeasonResult[]
  personEnrichments: PersonEnrichment[]
  enrichmentSources: EnrichmentSource[]
  playerAlumniRequests: PlayerAlumniRequest[]
  pre2000Candidates: Pre2000Candidate[]
  clubhouseGatherings: ClubhouseGathering[]
  clubhouseGatheringRequests: ClubhouseGatheringRequest[]
  profileClaimRequests: ClubhouseProfileClaimRequest[]
  /** Optional: absent on stores written before 2026-11-08. */
  rosterYearCorrections?: RosterYearCorrection[]
  /** Optional: absent on stores written before 2026-11-15. */
  teamCaptaincies?: TeamCaptaincyRecord[]
  /** Deceased Penn golfers. Optional: absent on stores written before
   *  2026-11-18. Only 'approved' rows ever render. */
  memorials?: MemorialRecord[]
  /** Alumni-supplied history awaiting a human. Optional: absent on stores
   *  written before 2026-11-18. Capped to newest 400 in the helpers. */
  historyContributions?: HistoryContribution[]
  accounts: Account[]
  moments: ClubhouseMoment[]
  momentComments: MomentComment[]
  momentReactions: MomentReaction[]
  openRequests: OpenRequest[]
  careerPosts: CareerPost[]
  teamNewsItems: TeamNewsItem[]
  seasonUpdates: SeasonUpdate[]
  chatConversations: ChatConversation[]
  chatMessages: ChatMessage[]
  donations: Donation[]
  /** Questions from alumni to the current team. Capped to newest 500. */
  teamQuestions: TeamQuestion[]
  /** Featured-alumni spotlights, newest first. */
  alumniSpotlights: AlumniSpotlight[]
  /** Member nominations for who to spotlight next. */
  spotlightNominations: SpotlightNomination[]
  /** The current team's travel/tournament schedule (founder-posted). */
  teamTravelStops: TeamTravelStop[]
  /** Alumni offers to host the team at a travel stop. */
  travelHostOffers: TravelHostOffer[]
  /** In-app notifications, one row per (recipient, event). Capped per
   * account in the store helpers to protect the single blob. */
  notifications: AppNotification[]
  /** Web Push subscription endpoints, deduped by endpoint. */
  pushSubscriptions: PushSubscriptionRecord[]
  /** Captain-editable text + image overrides for content slots across the
   * site. Keys come from src/lib/site-content/slots.ts; values are either
   * plain strings (text slots) or URLs (image slots). */
  siteContent: Record<string, string>
  /** Ideas submitted via /suggest. Capped to newest 200. */
  ideaSubmissions: IdeaSubmission[]
}
