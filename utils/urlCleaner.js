// utils/urlCleaner.js
// URL normalization, validation, and same-domain comparison.

const { URL } = require('url');

/**
 * Normalize a raw URL string into a canonical form.
 * - Adds https:// if protocol is missing
 * - Lowercases the hostname
 * - Strips trailing slash from path (but keeps "/")
 * - Drops fragments
 * Returns null if the URL is unparseable.
 */
function normalizeUrl(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let input = raw.trim();
  if (!input) return null;

  // Prepend protocol if the user wrote "example.com"
  if (!/^https?:\/\//i.test(input)) {
    input = 'https://' + input;
  }

  try {
    const u = new URL(input);
    u.hash = '';
    u.hostname = u.hostname.toLowerCase();
    // Remove trailing slash except for root
    if (u.pathname.length > 1 && u.pathname.endsWith('/')) {
      u.pathname = u.pathname.slice(0, -1);
    }
    return u.toString();
  } catch {
    return null;
  }
}

/**
 * Return the registrable-ish hostname (strips leading "www.").
 */
function getHost(urlStr) {
  try {
    return new URL(urlStr).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Check whether two URLs belong to the same site (ignoring www).
 */
function isSameDomain(a, b) {
  const ha = getHost(a);
  const hb = getHost(b);
  return !!ha && !!hb && ha === hb;
}

/**
 * Resolve a possibly-relative href against a base URL.
 * Returns null on failure or for non-http(s) schemes (mailto:, tel:, javascript:, etc.).
 */
function resolveLink(base, href) {
  if (!href) return null;
  try {
    const resolved = new URL(href, base);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return null;
    }
    resolved.hash = '';
    return resolved.toString();
  } catch {
    return null;
  }
}

/**
 * Best-effort "brand" derived from the domain for fallback company-name use.
 * example-agency.com -> "Example Agency"
 */
function brandFromDomain(urlStr) {
  const host = getHost(urlStr);
  if (!host) return '';
  const core = host.split('.').slice(0, -1).join('.') || host;
  return core
    .replace(/[-_.]+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

module.exports = {
  normalizeUrl,
  getHost,
  isSameDomain,
  resolveLink,
  brandFromDomain,
};
