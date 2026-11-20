import type { NextConfig } from "next";
import path from "path";

/**
 * Content Security Policy.
 *
 * `script-src` has to carry 'unsafe-inline' because the App Router inlines
 * its own hydration and streaming payloads, and the alternative is a nonce,
 * which means every response goes through src/proxy.ts. That file's matcher
 * is deliberately pinned to /builder and /internal, so widening it to every
 * route to serve a nonce would put the edge in front of the Stripe webhook,
 * the cron routes and the public book. Not worth it here: there is no
 * dangerouslySetInnerHTML anywhere in src/, so the usual injection sink the
 * nonce exists to close is not open in the first place.
 *
 * What this policy is actually buying, all of which works fine alongside
 * 'unsafe-inline':
 *   object-src 'none'     no plugin or embed smuggling
 *   base-uri 'self'       an injected <base> cannot re-point every
 *                         relative URL on the page at another origin
 *   form-action           a form cannot post member data off-origin
 *   frame-ancestors       clickjacking, and it supersedes X-Frame-Options
 *                         in anything current (the header stays for old
 *                         browsers, and says the same thing)
 *
 * Hosts are enumerated rather than wildcarded wherever the list is short.
 * challenges.cloudflare.com is Turnstile, which loads a script and renders
 * in an iframe (src/components/TurnstileWidget.tsx).
 *
 * static.cloudflareinsights.com is Web Analytics, and it is here because
 * the first policy left it out. Nothing in this repo asks for that script:
 * Cloudflare injects it at the proxy, so it is invisible locally and only
 * appeared once the policy was live on the real domain, where it broke the
 * traffic numbers quietly. Its beacon POST is already covered by
 * connect-src. Stripe is a redirect
 * to Checkout rather than an embedded script, but accounts.google.com and
 * checkout.stripe.com are listed under form-action anyway: if either ever
 * posts a form instead of redirecting, sign-in or payment would break, and
 * naming them costs nothing. img-src and connect-src stay broad because
 * alumni paste image URLs from anywhere and next/image has no
 * remotePatterns config, so those load straight from the remote host.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com https://static.cloudflareinsights.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https:",
  "worker-src 'self' blob:",
  "frame-src 'self' https://challenges.cloudflare.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://accounts.google.com https://checkout.stripe.com",
  "frame-ancestors 'self'",
  'upgrade-insecure-requests',
].join('; ')

// Cast required: NextConfig types lag behind Next.js 16 turbopack options
const nextConfig = {
  turbopack: {
    root: path.resolve(__dirname),
  },
  serverExternalPackages: ['cheerio', 'parse5', 'parse5-htmlparser2-tree-adapter', 'htmlparser2'],
  transpilePackages: ['framer-motion'],
  typescript: {
    // Type errors now FAIL the build (defense-in-depth) — catches DTO-shape
    // mistakes like a route accidentally returning a raw enrichment/PII object.
    ignoreBuildErrors: false,
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: CSP },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'Permissions-Policy', value: 'geolocation=(), microphone=(), payment=()' },
        ],
      },
    ]
  },

  async redirects() {
    return [
      // Legacy root redirects
      { source: '/network', destination: '/player', permanent: false },
      { source: '/review', destination: '/internal', permanent: false },
      {
        source: '/teams/penn-mens-golf',
        destination: '/player?teamSlug=penn-mens-golf',
        permanent: false,
      },
      // Zombie sub-path redirects
      { source: '/network/search', destination: '/player', permanent: false },
      { source: '/network/alumni/:id', destination: '/player/alumni/:id', permanent: false },
      { source: '/network/outreach/:id', destination: '/player/outreach/:id', permanent: false },
      { source: '/teams/penn-mens-golf/search', destination: '/player', permanent: false },
      {
        source: '/teams/penn-mens-golf/alumni/:id',
        destination: '/player/alumni/:id',
        permanent: false,
      },
      {
        source: '/teams/penn-mens-golf/outreach/:id',
        destination: '/player/outreach/:id',
        permanent: false,
      },
      { source: '/review/candidates', destination: '/internal', permanent: false },
      { source: '/review/sources', destination: '/internal', permanent: false },
      { source: '/teams/penn-mens-golf/agent', destination: '/build', permanent: false },
      { source: '/teams/penn-mens-golf/review', destination: '/build', permanent: false },
      { source: '/teams/penn-mens-golf/scraper', destination: '/build', permanent: false },
      { source: '/app', destination: '/', permanent: false },
      { source: '/player/relationships', destination: '/player', permanent: false },
      // Builder sub-paths → internal
    ]
  },
} as NextConfig;

export default nextConfig;
