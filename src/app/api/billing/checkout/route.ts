/**
 * Creates a Stripe Checkout session for a Clubhouse subscription tier
 * (Member $10/mo, Founding Member $20/mo, Family & Affiliate $15/mo, or
 * $5/mo for the five most recent classes). Requires sign-in so we can
 * attach the customer id to the account on the webhook.
 *
 * The reduced tier is checked here and not only in the page. The page can
 * be read by anyone and the tier is chosen by a value in the request body,
 * so without this a 1974 alum could post `{"tier":"recent"}` and pay half.
 */

import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getStripe, priceIdForTier, type SubscriptionTier } from '@/lib/billing/stripe'
import {
  getAccountById,
  setAccountStripeCustomerId,
} from '@/lib/store/local-store'

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session?.accountId) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 })
  }

  const body = await req.json().catch(() => ({}))
  const rawTier = body?.tier
  const tier: SubscriptionTier =
    rawTier === 'founding' || rawTier === 'parent' || rawTier === 'recent'
      ? rawTier
      : 'member'

  if (tier === 'recent') {
    if (!session.linkedPersonId) {
      return NextResponse.json(
        {
          error:
            'Claim your Member Book card first, so we can see which class you are in.',
        },
        { status: 403 },
      )
    }
    const { readStore } = await import('@/lib/store/local-store')
    const { classYearForPerson, isRecentGradYear, RECENT_YEARS } = await import(
      '@/lib/membership/class-year'
    )
    const store = await readStore()
    const classYear = classYearForPerson(store, session.linkedPersonId)
    if (!isRecentGradYear(classYear)) {
      return NextResponse.json(
        {
          error: `That rate is for the last ${RECENT_YEARS} classes. The Supporting Member tier is the one for you.`,
        },
        { status: 403 },
      )
    }
  }

  const stripe = getStripe()
  const priceId = priceIdForTier(tier)
  if (!stripe || !priceId) {
    const msg =
      tier === 'founding'
        ? "Founding Member tier isn't configured yet. Try the Member tier or check back soon."
        : tier === 'parent'
          ? "Parent / Affiliate tier isn't configured yet. Check back soon."
          : tier === 'recent'
            ? "The recent-graduate rate isn't set up yet. Check back soon."
            : "Billing isn't configured yet. Check back soon."
    return NextResponse.json({ error: msg }, { status: 503 })
  }

  const account = await getAccountById(session.accountId)
  if (!account) {
    return NextResponse.json({ error: 'Account not found' }, { status: 404 })
  }

  const baseUrl =
    process.env.NEXT_PUBLIC_BASE_URL ?? 'https://penngolfclubhouse.com'

  let customerId = account.stripeCustomerId
  if (!customerId) {
    const customer = await stripe.customers.create({
      email: account.email,
      name: account.name,
      metadata: { accountId: account.id, teamId: account.teamId },
    })
    customerId = customer.id
    await setAccountStripeCustomerId(account.id, customerId)
  }

  const checkout = await stripe.checkout.sessions.create({
    mode: 'subscription',
    customer: customerId,
    line_items: [{ price: priceId, quantity: 1 }],
    allow_promotion_codes: true,
    success_url: `${baseUrl}/support?status=success`,
    cancel_url: `${baseUrl}/support?status=canceled`,
    metadata: {
      accountId: account.id,
      teamId: account.teamId,
      kind: 'subscription',
      tier,
    },
    subscription_data: {
      metadata: { accountId: account.id, teamId: account.teamId, tier },
    },
  })

  return NextResponse.json({ url: checkout.url })
}
