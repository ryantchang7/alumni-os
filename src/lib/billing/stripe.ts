/**
 * Stripe client wrapper. Lazy-initialized; returns null if STRIPE_SECRET_KEY
 * isn't set so the build still works in local dev / Vercel preview without
 * billing configured.
 */

import Stripe from 'stripe'

let _client: Stripe | null | undefined

export function getStripe(): Stripe | null {
  if (_client !== undefined) return _client
  const key = process.env.STRIPE_SECRET_KEY
  if (!key) {
    _client = null
    return null
  }
  _client = new Stripe(key, {
    // Pin a recent API version so behavior is deterministic. TS warns
    // because the SDK's types are pinned one release ahead, but the
    // version we're pointing at is real and we want to keep behavior
    // stable across SDK bumps. Vercel deploys despite the warning via
    // `typescript.ignoreBuildErrors` in next.config.
    // @ts-expect-error: pinning intentionally to a previous Stripe API version
    apiVersion: '2025-08-27.basil',
    typescript: true,
  })
  return _client
}

export const MEMBER_PRICE_USD_CENTS = 1000  // $10 / month
export const FOUNDING_PRICE_USD_CENTS = 2000  // $20 / month
export const RECENT_PRICE_USD_CENTS = 500  // $5 / month, first five years out
export const TEAM_SHARE = 0.7  // 70% goes to Penn Golf, 30% keeps the Clubhouse running

/**
 * $5 rather than $2.50 for the recent-graduate tier. Stripe takes
 * 2.9% + 30c per charge, so $2.50 monthly loses 37c, which is about 15% of
 * the payment and as much as the Clubhouse's own share. $5 pays 8.9% and is
 * still half the standard tier. $2.50 only works billed annually.
 */
export type SubscriptionTier = 'member' | 'founding' | 'parent' | 'recent'

export function isBillingConfigured(): boolean {
  return !!process.env.STRIPE_SECRET_KEY && !!process.env.STRIPE_PRICE_ID
}

export function isFoundingTierConfigured(): boolean {
  return !!process.env.STRIPE_FOUNDING_PRICE_ID
}

export function isParentTierConfigured(): boolean {
  return !!process.env.STRIPE_PARENT_PRICE_ID
}

export function isRecentTierConfigured(): boolean {
  return !!process.env.STRIPE_RECENT_PRICE_ID
}

export function priceIdForTier(tier: SubscriptionTier): string | undefined {
  if (tier === 'founding') return process.env.STRIPE_FOUNDING_PRICE_ID
  if (tier === 'parent') return process.env.STRIPE_PARENT_PRICE_ID
  if (tier === 'recent') return process.env.STRIPE_RECENT_PRICE_ID
  return process.env.STRIPE_PRICE_ID
}
