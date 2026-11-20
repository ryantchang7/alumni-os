import SupportClient from './SupportClient'

import type { Metadata } from 'next'
import { auth } from '@/auth'

export const metadata: Metadata = {
  title: 'Support',
  description: 'Back the program, support Penn Golf.',
}

interface PageProps {
  searchParams: Promise<{ status?: string }>
}

/**
 * Whether to show the reduced tier at all.
 *
 * Decided here rather than in the client so an alum from 1974 never sees a
 * price they would be refused at checkout. Signed-out visitors do see it,
 * because the page is a shop window and a recent graduate arriving for the
 * first time should be able to read what it costs them. The route enforces
 * the real check.
 */
async function recentGradEligible(): Promise<boolean> {
  const session = await auth()
  if (!session?.accountId) return true
  if (!session.linkedPersonId) return false

  const { readStore } = await import('@/lib/store/local-store')
  const { classYearForPerson, isRecentGradYear } = await import(
    '@/lib/membership/class-year'
  )
  const store = await readStore()
  return isRecentGradYear(classYearForPerson(store, session.linkedPersonId))
}

export default async function SupportPage({ searchParams }: PageProps) {
  const params = await searchParams
  const recentEligible = await recentGradEligible()
  return <SupportClient status={params.status} recentEligible={recentEligible} />
}
