/**
 * Where a sign-in link is allowed to send somebody afterwards.
 *
 * `value.startsWith('/')` is the obvious check and it is not enough.
 * "//evil.com" and "/\evil.com" both start with a slash, and a browser
 * reads both as absolute URLs with a host. So a link of the form
 *
 *   penngolfclubhouse.com/login/link?token=…&next=//evil.com
 *
 * signs the member in and then hands them to somebody else's site, which
 * now has a Penn Golf sign-in flow's worth of trust behind it. Only a
 * single-slash path survives here: no scheme, no host, no control
 * characters (browsers strip tab and newline out of URLs before parsing,
 * so those can smuggle a host past a naive check).
 *
 * Deliberately not in email-link.ts: this runs in the browser on
 * /login/link, and that module reaches for Redis.
 */
export function safeNextPath(value: unknown, fallback = ''): string {
  if (typeof value !== 'string') return fallback
  const v = value.trim()
  if (!v.startsWith('/')) return fallback
  // Protocol-relative ("//host") or backslash-smuggled ("/\host") authority.
  if (v.startsWith('//') || v.startsWith('/\\')) return fallback
  // Control characters, including the tab/newline/CR that browsers strip.
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(v)) return fallback
  return v
}
