/**
 * Validates store-layer behavior for all hardened API routes.
 * Tests: teamSlug lookup, entryId rejection, source ownership enforcement.
 *
 * Run: npm run test:api-validation
 */

// Never write the committed seed: point the store at a scratch copy first.
// Must run before anything imports the store module.
import { copyFileSync, mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
const __seed = join(process.cwd(), 'data', 'alumni-os.json')
const __scratch = join(mkdtempSync(join(tmpdir(), 'alumni-store-')), 'alumni-os.json')
copyFileSync(__seed, __scratch)
process.env.ALUMNI_STORE_PATH = __scratch

import {
  writeStore,
  createTeam,
  getTeamBySlug,
  saveExtractedRosterEntries,
  rejectRosterEntries,
  addEnrichmentSource,
  deleteEnrichmentSource,
  readStore,
} from '../src/lib/store/local-store'
import type { Store } from '../src/lib/store/types'
import { safeNextPath } from '../src/lib/auth/safe-next'
import {
  classYearFromFields,
  classYearForPerson,
  isRecentGradYear,
} from '../src/lib/membership/class-year'
import {
  SPOTLIGHT_RUN_DAYS,
  spotlightAgeDays,
  spotlightIsCurrent,
  splitSpotlights,
} from '../src/lib/spotlight/rotation'

const EMPTY_STORE: Store = {
  teams: [],
  scrapeRuns: [],
  crawledPages: [],
  extractedRosterEntries: [],
  people: [],
  teamMemberships: [],
  reviewItems: [],
  historicalImportRuns: [],
  historicalSeasonResults: [],
  personEnrichments: [],
  enrichmentSources: [],
}

interface TestResult {
  name: string
  passed: boolean
  detail?: string
}

const results: TestResult[] = []

function pass(name: string) {
  results.push({ name, passed: true })
  console.log(`  ✓  ${name}`)
}

function fail(name: string, detail: string) {
  results.push({ name, passed: false, detail })
  console.log(`  ✗  ${name}`)
  console.log(`     ${detail}`)
}

function assert(condition: boolean, name: string, failMsg: string) {
  if (condition) pass(name)
  else fail(name, failMsg)
}

async function run() {
  console.log('── API Validation Test ──\n')
  await writeStore(EMPTY_STORE)

  // ── Fixture setup ──────────────────────────────────────────────────────────
  const teamA = await createTeam({
    name: 'Penn Men\'s Golf',
    slug: 'penn-mens-golf',
    sport: 'Golf',
    gender: 'Men',
    division: 'Division I',
    conference: 'Ivy League',
    school: 'University of Pennsylvania',
    rosterUrl: 'https://pennathletics.com/sports/mens-golf/roster',
  })

  const teamB = await createTeam({
    name: 'Penn Women\'s Tennis',
    slug: 'penn-womens-tennis',
    sport: 'Tennis',
    gender: 'Women',
    division: 'Division I',
    conference: 'Ivy League',
    school: 'University of Pennsylvania',
    rosterUrl: 'https://pennathletics.com/sports/womens-tennis/roster',
  })

  // ── 1. getTeamBySlug: unknown slug → undefined ─────────────────────────────
  const missing = await getTeamBySlug('not-a-real-team')
  assert(missing === undefined, 'getTeamBySlug: unknown slug returns undefined', `Expected undefined, got ${JSON.stringify(missing)}`)

  // ── 2. getTeamBySlug: valid slug → correct team ────────────────────────────
  const found = await getTeamBySlug('penn-mens-golf')
  assert(found?.id === teamA.id, 'getTeamBySlug: valid slug returns correct team', `Expected team id ${teamA.id}, got ${found?.id}`)

  // ── 3. rejectRosterEntries: non-existent IDs → 0 rejected ─────────────────
  const ghostCount = await rejectRosterEntries(['ghost-id-1', 'ghost-id-2'])
  assert(ghostCount === 0, 'rejectRosterEntries: non-existent IDs returns 0', `Expected 0, got ${ghostCount}`)

  // ── 4. rejectRosterEntries: real IDs → correct count ──────────────────────
  const [entry] = await saveExtractedRosterEntries([{
    teamId: teamA.id,
    fullName: 'Ryan Chang',
    extractionConfidence: 0.95,
    sourceUrl: 'https://pennathletics.com/sports/mens-golf/roster',
    seasonYear: '2025-26',
    status: 'extracted',
  }])
  const rejectedCount = await rejectRosterEntries([entry.id])
  assert(rejectedCount === 1, 'rejectRosterEntries: real entry ID → 1 rejected', `Expected 1, got ${rejectedCount}`)

  // ── 5. deleteEnrichmentSource: non-existent ID → false ────────────────────
  const ghostDelete = await deleteEnrichmentSource('ghost-source-id')
  assert(ghostDelete === false, 'deleteEnrichmentSource: non-existent ID returns false', `Expected false, got ${ghostDelete}`)

  // ── 6. Source ownership: source belongs to teamA, not teamB ───────────────
  const sourceA = await addEnrichmentSource({
    personId: 'person-a',
    teamId: teamA.id,
    url: 'https://example.com/roster',
    sourceType: 'team_roster',
  })

  const store = await readStore()
  const fetchedSource = store.enrichmentSources.find(s => s.id === sourceA.id)
  assert(
    fetchedSource?.teamId === teamA.id,
    'EnrichmentSource: teamId is stamped on creation',
    `Expected teamId ${teamA.id}, got ${fetchedSource?.teamId}`,
  )
  assert(
    fetchedSource?.teamId !== teamB.id,
    'EnrichmentSource: source does NOT belong to teamB',
    'Source teamId should differ from teamB.id',
  )

  // ── 7. deleteEnrichmentSource: real source → deleted ──────────────────────
  const deleted = await deleteEnrichmentSource(sourceA.id)
  assert(deleted === true, 'deleteEnrichmentSource: existing source ID returns true', `Expected true, got ${deleted}`)

  const storeAfter = await readStore()
  const stillPresent = storeAfter.enrichmentSources.find(s => s.id === sourceA.id)
  assert(stillPresent === undefined, 'deleteEnrichmentSource: source is gone from store', `Source still present after deletion`)

  // ── 8. Validate manual_note sourceType does not require url ───────────────
  let manualNoteError: string | null = null
  try {
    const manual = await addEnrichmentSource({
      personId: 'person-b',
      teamId: teamA.id,
      url: '',
      sourceType: 'manual_note',
      notes: 'Confirmed via phone call',
    })
    assert(manual.id.length > 0, 'addEnrichmentSource: manual_note with empty url stores successfully', '')
  } catch (err) {
    manualNoteError = err instanceof Error ? err.message : String(err)
    fail('addEnrichmentSource: manual_note with empty url stores successfully', `Threw: ${manualNoteError}`)
  }

  // ── 9. buildAgentSummary: missing entries → run_extraction recommended ──────
  const { buildAgentSummary } = await import('../src/lib/agent/build-agent-summary')
  const emptySummary = buildAgentSummary(
    { slug: 'penn-mens-golf', websiteUrl: 'https://pennathletics.com/sports/mens-golf/roster' },
    { extractedEntries: 0, extractedPending: 0, promotedEntries: 0, people: 0, seasonsWithEntries: 0, enrichedProfiles: 0, verifiedEnrichments: 0 },
  )
  assert(
    emptySummary.recommendedActionId === 'run_extraction',
    'buildAgentSummary: empty store → recommendedActionId is run_extraction',
    `Got: ${emptySummary.recommendedActionId}`,
  )
  assert(
    emptySummary.steps.length === 8,
    'buildAgentSummary: always returns 8 steps',
    `Got: ${emptySummary.steps.length}`,
  )
  assert(
    emptySummary.steps.find(s => s.id === 'current_roster')?.status === 'ready',
    'buildAgentSummary: current_roster status is ready when no entries',
    `Got: ${emptySummary.steps.find(s => s.id === 'current_roster')?.status}`,
  )

  // ── 10. buildAgentSummary: pending entries → add_to_graph recommended ──────
  const pendingSummary = buildAgentSummary(
    { slug: 'penn-mens-golf', websiteUrl: 'https://pennathletics.com/sports/mens-golf/roster' },
    { extractedEntries: 3, extractedPending: 3, promotedEntries: 0, people: 0, seasonsWithEntries: 1, enrichedProfiles: 0, verifiedEnrichments: 0 },
  )
  assert(
    pendingSummary.recommendedActionId === 'add_to_graph',
    'buildAgentSummary: pending entries → recommendedActionId is add_to_graph',
    `Got: ${pendingSummary.recommendedActionId}`,
  )
  assert(
    pendingSummary.steps.find(s => s.id === 'review_roster')?.status === 'needs_approval',
    'buildAgentSummary: review_roster status is needs_approval when pending > 0',
    `Got: ${pendingSummary.steps.find(s => s.id === 'review_roster')?.status}`,
  )

  // ── 11. buildAgentSummary: people exist, no enrichment → enrich_profiles ───
  const peopleSummary = buildAgentSummary(
    { slug: 'penn-mens-golf', websiteUrl: 'https://pennathletics.com/sports/mens-golf/roster' },
    { extractedEntries: 8, extractedPending: 0, promotedEntries: 8, people: 8, seasonsWithEntries: 3, enrichedProfiles: 0, verifiedEnrichments: 0 },
  )
  assert(
    peopleSummary.recommendedActionId === 'enrich_profiles',
    'buildAgentSummary: people + no enrichment → recommendedActionId is enrich_profiles',
    `Got: ${peopleSummary.recommendedActionId}`,
  )

  // ── Sign-in redirect safety ────────────────────────────────────────────────
  // A sign-in link carries ?next=. Anything that a browser would read as
  // having a host in it must not survive, or the link hands a signed-in
  // member to somebody else's site.
  const FB = '/account/setup'
  const redirectCases: Array<[unknown, string, string]> = [
    ['/member-book', '/member-book', 'a plain path is kept'],
    ['/account/setup?claim=1', '/account/setup?claim=1', 'a query string is kept'],
    ['//evil.com', FB, 'protocol-relative //host is refused'],
    ['///evil.com', FB, 'triple-slash //host is refused'],
    ['/\\evil.com', FB, 'backslash-smuggled host is refused'],
    ['https://evil.com', FB, 'an absolute URL is refused'],
    ['http://evil.com', FB, 'an absolute http URL is refused'],
    ['javascript:alert(1)', FB, 'a javascript: URL is refused'],
    ['/\t//evil.com', FB, 'a tab-smuggled host is refused'],
    ['/\n//evil.com', FB, 'a newline-smuggled host is refused'],
    ['member-book', FB, 'a bare relative path is refused'],
    ['', FB, 'an empty string falls back'],
    [null, FB, 'null falls back'],
    [undefined, FB, 'undefined falls back'],
    [{ toString: () => '/evil' }, FB, 'a non-string falls back'],
  ]
  for (const [input, expected, label] of redirectCases) {
    const got = safeNextPath(input, FB)
    assert(
      got === expected,
      `safeNextPath: ${label}`,
      `Input ${JSON.stringify(input)} gave ${JSON.stringify(got)}, wanted ${JSON.stringify(expected)}`,
    )
  }

  // ── Class year, which decides who pays half ────────────────────────────────
  const NOW = 2026
  const yearCases: Array<[Parameters<typeof classYearFromFields>[0], number | null, string]> = [
    [{ classYearEstimate: '2004' }, 2004, 'a four-digit estimate wins'],
    [{ classLabel: "C'04" }, 2004, "C'04 reads as 2004"],
    [{ classLabel: "W'88" }, 1988, "W'88 reads as 1988, not 2088"],
    [{ classLabel: "EAS'86" }, 1986, 'a multi-letter school prefix still parses'],
    [{ classLabel: 'C’29' }, 2029, 'a curly apostrophe parses, and a current player is this century'],
    [{ classLabel: "C'32" }, 1932, "C'32 is 1932, which the book really contains"],
    [{ classLabel: 'Class of 1975' }, 1975, 'a four-digit year without an apostrophe parses'],
    [{ classYearEstimate: '2021', classLabel: "C'88" }, 2021, 'the estimate beats the label'],
    [{ rosterEndYear: 1998 }, 1998, 'rosterEndYear is the last resort'],
    [{ classLabel: "C'04", rosterEndYear: 1998 }, 2004, 'the label beats rosterEndYear'],
    [{}, null, 'nothing readable gives null'],
    [{ classYearEstimate: 'unknown' }, null, 'unparseable text gives null'],
  ]
  for (const [fields, expected, label] of yearCases) {
    const got = classYearFromFields(fields, NOW)
    assert(got === expected, `classYearFromFields: ${label}`, `Got ${got}, wanted ${expected}`)
  }

  assert(
    isRecentGradYear(2021, NOW) && isRecentGradYear(2026, NOW) && isRecentGradYear(2029, NOW),
    'isRecentGradYear: the last five classes and current players qualify',
  )
  assert(
    !isRecentGradYear(2020, NOW) && !isRecentGradYear(1974, NOW),
    'isRecentGradYear: six years out and a 1974 alum do not qualify',
    'The boundary is meant to be exactly five years',
  )
  assert(
    isRecentGradYear(null, NOW),
    'isRecentGradYear: an unreadable year fails open',
    'Thin data is the book’s gap, not the alum’s',
  )

  // Most recent year wins across programs, now that women's golf is live.
  const twoPrograms = {
    teamMemberships: [
      { personId: 'p1', classLabel: "C'88" },
      { personId: 'p1', classYearEstimate: '2023' },
      { personId: 'p2', classLabel: "C'70" },
    ],
  } as unknown as Pick<Store, 'teamMemberships'>
  assert(
    classYearForPerson(twoPrograms, 'p1', NOW) === 2023,
    'classYearForPerson: the most recent membership year wins',
    `Got ${classYearForPerson(twoPrograms, 'p1', NOW)}`,
  )
  assert(
    classYearForPerson(twoPrograms, 'nobody', NOW) === null,
    'classYearForPerson: a person with no memberships gives null',
  )

  // ── Spotlight rotation ─────────────────────────────────────────────────────
  // The bug this closes: the newest row was the current spotlight forever,
  // so one alum sat under "This week's spotlight" for three weeks.

  const SPOT_NOW = Date.parse('2026-11-25T12:00:00.000Z')
  const daysAgo = (n: number) =>
    new Date(SPOT_NOW - n * 24 * 60 * 60 * 1000).toISOString()

  assert(
    spotlightIsCurrent(daysAgo(0), SPOT_NOW),
    'spotlight: one posted today is current',
  )
  assert(
    spotlightIsCurrent(daysAgo(SPOTLIGHT_RUN_DAYS), SPOT_NOW),
    'spotlight: the last day of the run is still current',
  )
  assert(
    !spotlightIsCurrent(daysAgo(SPOTLIGHT_RUN_DAYS + 1), SPOT_NOW),
    'spotlight: a day past the run is not current',
  )
  assert(
    !spotlightIsCurrent(daysAgo(21), SPOT_NOW),
    'spotlight: three weeks old is not current (the actual bug)',
  )
  assert(
    spotlightIsCurrent('not a date', SPOT_NOW),
    'spotlight: an unreadable date fails toward showing it',
  )
  assert(
    spotlightAgeDays(daysAgo(12), SPOT_NOW) === 12,
    'spotlight: age in days is reported',
  )
  assert(
    spotlightAgeDays('nonsense', SPOT_NOW) === null,
    'spotlight: an unreadable date has no age',
  )

  const fresh = { featuredAt: daysAgo(2) }
  const stale = { featuredAt: daysAgo(30) }
  const older = { featuredAt: daysAgo(60) }

  const liveSplit = splitSpotlights([fresh, stale, older], SPOT_NOW)
  assert(liveSplit.current === fresh, 'splitSpotlights: a fresh head is current')
  assert(liveSplit.past.length === 2, 'splitSpotlights: the rest are past')

  const staleSplit = splitSpotlights([stale, older], SPOT_NOW)
  assert(staleSplit.current === null, 'splitSpotlights: a stale head leaves the slot empty')
  assert(
    staleSplit.past.length === 2 && staleSplit.past[0] === stale,
    'splitSpotlights: the stale one retires into the past list, it is not deleted',
  )
  assert(
    splitSpotlights([], SPOT_NOW).current === null,
    'splitSpotlights: no spotlights at all is an empty slot, not a crash',
  )

  // ── Summary ────────────────────────────────────────────────────────────────
  const passed = results.filter(r => r.passed).length
  const failed = results.filter(r => !r.passed).length

  console.log()
  console.log('─'.repeat(50))
  console.log(`Total: ${passed} passed, ${failed} failed`)

  if (failed > 0) {
    console.log('\nFailed tests:')
    results.filter(r => !r.passed).forEach(r => {
      console.log(`  ✗  ${r.name}: ${r.detail}`)
    })
    process.exit(1)
  } else {
    console.log('All API validation tests passed.')
    process.exit(0)
  }
}

run().catch(err => {
  console.error('Unhandled error:', err)
  process.exit(1)
})
