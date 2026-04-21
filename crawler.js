// crawler.js
// Per-site crawler. Given a seed URL, fetches the homepage, scores all
// discovered internal links by anchor text + URL path + nav/footer context,
// then visits the top-N highest-scored pages first.

const axios = require('axios');
const cheerio = require('cheerio');
const config = require('./config');
const {
  normalizeUrl,
  resolveLink,
  isSameDomain,
  getHost,
} = require('./utils/urlCleaner');

const {
  maxPagesPerSite,
  requestTimeoutMs,
  perDomainDelayMs,
  maxResponseBytes,
  userAgents,
} = config.crawler;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function pickUserAgent() {
  return userAgents[Math.floor(Math.random() * userAgents.length)];
}

/**
 * Fetch a single URL. Returns { ok, status, html, error, finalUrl } — never throws.
 */
async function fetchPage(url) {
  try {
    const res = await axios.get(url, {
      timeout: requestTimeoutMs,
      maxRedirects: 5,
      maxContentLength: maxResponseBytes,
      // Never throw on HTTP status — handle all response codes ourselves
      validateStatus: () => true,
      responseType: 'text',
      // Accept self-signed certs rather than hard-failing; freelancer sites often have cert issues
      httpsAgent: new (require('https').Agent)({ rejectUnauthorized: false }),
      headers: {
        'User-Agent': pickUserAgent(),
        'Accept':
          'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Accept-Encoding': 'gzip, deflate, br',
        'Connection': 'keep-alive',
      },
    });

    // Content type sanity check — skip binaries
    const ctype = (res.headers['content-type'] || '').toLowerCase();
    if (ctype && !ctype.includes('html') && !ctype.includes('xml') && !ctype.includes('text')) {
      return { ok: false, status: res.status, html: '', error: `non-html content: ${ctype}`, finalUrl: res.request?.res?.responseUrl || url };
    }

    const ok = res.status >= 200 && res.status < 300;
    return {
      ok,
      status: res.status,
      html: ok ? (res.data || '') : '',
      error: ok ? null : `HTTP ${res.status}`,
      finalUrl: res.request?.res?.responseUrl || url,
    };
  } catch (err) {
    return {
      ok: false,
      status: err.response?.status || 0,
      html: '',
      error: err.code || err.message || 'unknown error',
      finalUrl: url,
    };
  }
}

/**
 * Score a single link by URL path + anchor text + whether it came from nav/footer.
 * Scores are additive so a nav link with "Contact Us" text and /contact path ranks highest.
 */
function scoreSingleLink(pathname, anchorText, inNav) {
  const p = pathname.toLowerCase();
  const t = (anchorText || '').toLowerCase();
  let s = 0;

  // Anchor text signals (strong — human-readable intent)
  if (/contact|get.?in.?touch|reach|hire|connect|email|phone/.test(t)) s += 5;
  else if (/about|team|people|founder|staff|who we are/.test(t)) s += 3;

  // URL path signals
  if (/contact|get-in-touch|reach-us|connect|support/.test(p)) s += 4;
  else if (/about|team|company|people|founder/.test(p)) s += 2;

  // Nav / footer boost — links surfaced in navigation are more likely to be top-level pages
  if (inNav) s += 1;

  return s;
}

/**
 * Extract all internal same-domain links from HTML.
 * Scans nav, header, footer, and body. Scores each link and returns them
 * sorted HIGH → LOW so the caller can take top-N without extra sorting.
 *
 * Returns [{ url, score }]
 */
function findInternalLinks(html, baseUrl) {
  const $ = cheerio.load(html);

  // url -> best score seen so far
  const seen = new Map();

  const addLink = (href, anchorText, inNav) => {
    if (!href) return;
    const resolved = resolveLink(baseUrl, href);
    if (!resolved) return;
    if (!isSameDomain(resolved, baseUrl)) return;
    let pathname = '';
    try { pathname = new URL(resolved).pathname; } catch { return; }
    const s = scoreSingleLink(pathname, anchorText, inNav);
    const prev = seen.get(resolved);
    if (prev === undefined || s > prev) seen.set(resolved, s);
  };

  // Nav / header — high-trust structural links
  $('nav a[href], header a[href], [class*="nav"] a[href], [id*="nav"] a[href], [class*="menu"] a[href], [id*="menu"] a[href]')
    .each((_, el) => addLink($(el).attr('href'), $(el).text().trim(), true));

  // Footer — often contains contact links not in main nav
  $('footer a[href], [class*="footer"] a[href], [id*="footer"] a[href], [class*="bottom"] a[href], [id*="bottom"] a[href]')
    .each((_, el) => addLink($(el).attr('href'), $(el).text().trim(), true));

  // All remaining anchors in body
  $('a[href]').each((_, el) => addLink($(el).attr('href'), $(el).text().trim(), false));

  return Array.from(seen.entries())
    .map(([url, score]) => ({ url, score }))
    .sort((a, b) => b.score - a.score);
}

/**
 * Crawl one website. Returns { pages, error, host }.
 * pages = [{ url, html }] for every page successfully fetched.
 *
 * Strategy:
 *   1. Fetch homepage.
 *   2. Score all discovered internal links by anchor text + path + nav context.
 *   3. Visit top-N scored links first, then the rest in scored order.
 *   4. Continue discovering new links from every fetched page.
 *   5. Stop at maxPagesPerSite.
 */
async function crawlSite(seedUrl, logger = () => {}) {
  const normalized = normalizeUrl(seedUrl);
  if (!normalized) return { pages: [], error: 'invalid URL' };

  const host = getHost(normalized);
  const visited = new Set();
  const pages = [];

  // Phase 1: fetch homepage
  visited.add(normalized);
  const homeResult = await fetchPage(normalized);

  if (!homeResult.ok || !homeResult.html) {
    logger(`  ✗ ${homeResult.status || '-'} ${normalized} (${homeResult.error})`);
    return { pages: [], error: 'homepage failed', host };
  }

  pages.push({ url: homeResult.finalUrl, html: homeResult.html });
  logger(`  ✓ ${homeResult.status} ${normalized}`);

  if (visited.size >= maxPagesPerSite) {
    return { pages, error: null, host };
  }

  // Phase 2: score all links found on the homepage
  const discovered = findInternalLinks(homeResult.html, homeResult.finalUrl);

  // Top-N become priority; the rest follow in score order
  const queue = discovered.map((l) => l.url);

  await sleep(perDomainDelayMs);

  // Phase 3: crawl queue, continuing to discover from each fetched page
  let i = 0;
  while (i < queue.length) {
    if (visited.size >= maxPagesPerSite) break;

    const url = queue[i++];
    if (visited.has(url)) continue;
    visited.add(url);

    const result = await fetchPage(url);
    if (result.ok && result.html) {
      pages.push({ url: result.finalUrl, html: result.html });

      if (visited.size < maxPagesPerSite) {
        const newLinks = findInternalLinks(result.html, result.finalUrl);
        for (const { url: d } of newLinks) {
          if (!visited.has(d) && !queue.includes(d)) queue.push(d);
        }
      }

      logger(`  ✓ ${result.status} ${url}`);
    } else {
      logger(`  ✗ ${result.status || '-'} ${url} (${result.error})`);
    }

    await sleep(perDomainDelayMs);
  }

  return { pages, error: null, host };
}

module.exports = { crawlSite };
