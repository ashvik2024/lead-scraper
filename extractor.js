// extractor.js
// Given HTML + URL, pull out Gmail addresses, person names, phone numbers,
// and a company name. Designed for small-business / freelancer sites.

const cheerio = require('cheerio');
const { cleanCompany, isPlausibleName, cleanPhone } = require('./utils/verifier');
const { brandFromDomain } = require('./utils/urlCleaner');

// ---------- Email helpers ----------

/**
 * Cloudflare's email protection obfuscates addresses like:
 *   <a class="__cf_email__" data-cfemail="a1c2cfc4...">[email protected]</a>
 * The hex blob's first byte is an XOR key; the rest is the email bytes.
 * Reference: documented in Cloudflare's public knowledge base.
 */
function decodeCfEmail(hex) {
  if (!hex || hex.length < 4 || hex.length % 2 !== 0) return '';
  try {
    const key = parseInt(hex.slice(0, 2), 16);
    let out = '';
    for (let i = 2; i < hex.length; i += 2) {
      out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ key);
    }
    return out;
  } catch {
    return '';
  }
}

/**
 * Normalize common anti-scraping text patterns:
 *   "name [at] gmail [dot] com"
 *   "name (at) gmail (dot) com"
 *   "name＠gmail．com"  (fullwidth unicode lookalikes)
 * Returns text with these replaced by standard @ and . so regex can catch them.
 */
function normalizeObfuscation(text) {
  if (!text) return '';
  return (
    text
      // Unicode lookalikes
      .replace(/[＠﹫]/g, '@')
      .replace(/[．｡․]/g, '.')
      // Word-form obfuscations — bracketed or bare, case-insensitive
      .replace(/\s*[[(<{]\s*at\s*[\])>}]\s*/gi, '@')
      .replace(/\s+at\s+/gi, '@') // "name at gmail dot com"
      .replace(/\s*[[(<{]\s*dot\s*[\])>}]\s*/gi, '.')
      .replace(/\s+dot\s+/gi, '.')
  );
}

const EMAIL_REGEX = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;

/**
 * Pull all email-shaped strings from HTML + DOM, including:
 *   - Plain text in the body
 *   - mailto: links
 *   - Cloudflare-obfuscated addresses (data-cfemail / ?__cf_email__=...)
 *   - De-obfuscated "name [at] domain [dot] com" patterns
 */
function extractAllEmails($, html) {
  const found = new Set();

  // 1. mailto: links — most reliable
  $('a[href^="mailto:"]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const addr = href.replace(/^mailto:/i, '').split('?')[0].trim();
    if (addr) found.add(addr.toLowerCase());
  });

  // 2. Cloudflare obfuscation: <... data-cfemail="...">
  $('[data-cfemail]').each((_, el) => {
    const decoded = decodeCfEmail($(el).attr('data-cfemail'));
    if (decoded) found.add(decoded.toLowerCase());
  });

  // 3. Cloudflare obfuscation in href: /cdn-cgi/l/email-protection#<hex>
  $('a[href*="/cdn-cgi/l/email-protection#"]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const hex = href.split('#')[1];
    const decoded = decodeCfEmail(hex);
    if (decoded) found.add(decoded.toLowerCase());
  });

  // 4. Plain text scan (normalized to handle [at]/[dot])
  //    Pre-insert whitespace at block/br boundaries so adjacent text doesn't
  //    concatenate ("Designer<br>anjali@gmail.com" -> "Designer anjali@gmail.com").
  const spacedHtml = html
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|div|li|td|th|h[1-6]|section|article|header|footer|aside|nav|address)>/gi, ' </$1>')
    .replace(/<(p|div|li|td|th|h[1-6]|section|article|header|footer|aside|nav|address)([\s>])/gi, ' <$1$2');
  const $spaced = cheerio.load(spacedHtml);
  const text = $spaced('body').text() || $spaced.root().text() || '';
  const normalized = normalizeObfuscation(text);
  const matches = normalized.match(EMAIL_REGEX) || [];
  for (const m of matches) found.add(m.toLowerCase());

  return Array.from(found);
}

// ---------- Header / footer zone helpers ----------

const HEADER_FOOTER_SELECTORS = [
  'header', 'footer',
  '[class*="header"]', '[class*="footer"]',
  '[id*="header"]', '[id*="footer"]',
  '[class*="site-nav"]', '[class*="topbar"]', '[class*="top-bar"]',
  '[class*="announcement"]', '[class*="contact-bar"]',
  'nav',
];

/** Collect deduplicated cheerio elements matching header/footer selectors. */
function headerFooterElements($) {
  const seen = new Set();
  const els = [];
  for (const sel of HEADER_FOOTER_SELECTORS) {
    $(sel).each((_, el) => {
      if (!seen.has(el)) { seen.add(el); els.push(el); }
    });
  }
  return els;
}

// ---------- Phone helpers ----------

/**
 * Phone number candidates with a bias toward high-signal sources:
 *   - tel: links (practically always a real phone)
 *   - wa.me / api.whatsapp.com links (confirmed WhatsApp numbers)
 *   - Free text matching a phone-shaped pattern, with header/footer scanned first
 *
 * Returns { phones: string[], whatsapp: string[] } — WhatsApp numbers are
 * separated so callers can prioritize them.
 */
function extractAllPhones($) {
  const phones = new Set();
  const whatsapp = new Set();

  // 1. tel: links (full page — header/footer included)
  $('a[href^="tel:"]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const num = cleanPhone(href.replace(/^tel:/i, ''));
    if (num) phones.add(num);
  });

  // 2. WhatsApp links — kept separate from regular phones
  $('a[href*="wa.me/"], a[href*="api.whatsapp.com/send"]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const match = href.match(/(?:wa\.me\/|[?&]phone=)\+?(\d{8,15})/);
    if (match) {
      const num = cleanPhone('+' + match[1]);
      if (num) whatsapp.add(num);
    }
  });

  const phoneRegex =
    /(?:\+\d{1,3}[\s-]?)?(?:\(?\d{2,4}\)?[\s-]?)?\d{3,4}[\s-]?\d{3,4}(?:[\s-]?\d{1,4})?/g;

  const scanText = (text) => {
    const candidates = text.match(phoneRegex) || [];
    for (const c of candidates) {
      if (!/[+\s\-()]/.test(c)) continue;
      const cleaned = cleanPhone(c);
      if (cleaned) phones.add(cleaned);
    }
  };

  // 3. Header/footer text first — high signal, scan before full body
  const hfEls = headerFooterElements($);
  for (const el of hfEls) scanText($(el).text() || '');

  // 4. Full body scan for any remaining phone numbers
  scanText($('body').text() || '');

  return { phones: Array.from(phones), whatsapp: Array.from(whatsapp) };
}

// ---------- Name helpers ----------

/**
 * Try JSON-LD structured data first — many portfolio templates include
 * schema.org Person or Organization blocks with clean name data.
 */
function extractFromJsonLd($) {
  const result = { personName: '', companyName: '' };

  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).contents().text();
    if (!raw) return;
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      return;
    }
    const items = Array.isArray(data) ? data : [data];
    // Unwrap @graph if present
    const flat = [];
    for (const item of items) {
      if (item && Array.isArray(item['@graph'])) flat.push(...item['@graph']);
      else flat.push(item);
    }
    for (const item of flat) {
      if (!item || typeof item !== 'object') continue;
      const type = item['@type'];
      const types = Array.isArray(type) ? type : [type];
      if (types.includes('Person') && item.name && !result.personName) {
        if (isPlausibleName(item.name)) result.personName = item.name.trim();
      }
      if (
        (types.includes('Organization') ||
          types.includes('LocalBusiness') ||
          types.includes('Corporation')) &&
        item.name &&
        !result.companyName
      ) {
        result.companyName = String(item.name).trim();
      }
    }
  });

  return result;
}

/**
 * Look for first-person intro phrases on the page.
 * Returns the best plausible name found, or "".
 */
function extractNameFromIntroPhrases(text) {
  if (!text) return '';
  const patterns = [
    /(?:hi|hello|hey)[,!]?\s+i[''']?m\s+([A-Z][\p{L}'\-]+(?:\s+[A-Z][\p{L}'\-]+){0,3})/iu,
    /my\s+name\s+is\s+([A-Z][\p{L}'\-]+(?:\s+[A-Z][\p{L}'\-]+){0,3})/iu,
    /i\s+am\s+([A-Z][\p{L}'\-]+(?:\s+[A-Z][\p{L}'\-]+){1,3})/iu, // require 2+ words to avoid "I am happy"
    /(?:founder|ceo|owner|director|author|designer|developer)\s*[:\-–]\s*([A-Z][\p{L}'\-]+(?:\s+[A-Z][\p{L}'\-]+){0,3})/iu,
    /(?:founded\s+by|created\s+by|built\s+by|run\s+by)\s+([A-Z][\p{L}'\-]+(?:\s+[A-Z][\p{L}'\-]+){1,3})/iu,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m && m[1] && isPlausibleName(m[1])) return m[1].trim();
  }
  return '';
}

/**
 * Fallback: scan h1/h2 and page title for a plausible name.
 */
function extractNameFromHeadings($) {
  const candidates = [];
  $('h1, h2').each((_, el) => {
    const t = $(el).text().trim();
    if (t) candidates.push(t);
  });
  const title = ($('title').text() || '').trim();
  if (title) {
    // The title might be "Rahul Sharma — Brand Designer"
    const firstPart = title.split(/\s+[|·•–—\-:]+\s+/)[0];
    if (firstPart) candidates.push(firstPart);
  }
  // og:title
  const og = $('meta[property="og:title"]').attr('content');
  if (og) candidates.push(og.split(/\s+[|·•–—\-:]+\s+/)[0]);

  for (const c of candidates) {
    if (isPlausibleName(c)) return c;
  }
  return '';
}

// ---------- Company helpers ----------

function extractCompany($, url) {
  // 1. og:site_name is usually the cleanest source
  const ogSite = $('meta[property="og:site_name"]').attr('content');
  if (ogSite && ogSite.trim()) return cleanCompany(ogSite);

  // 2. JSON-LD organization
  const jsonLd = extractFromJsonLd($);
  if (jsonLd.companyName) return cleanCompany(jsonLd.companyName);

  // 3. <title>
  const title = ($('title').text() || '').trim();
  if (title) {
    const cleaned = cleanCompany(title);
    if (cleaned) return cleaned;
  }

  // 4. Logo alt text
  const logoAlt = $('img[alt*="logo" i], a.logo img, .logo img').attr('alt');
  if (logoAlt && logoAlt.trim()) return cleanCompany(logoAlt);

  // 5. Last resort: derive from domain
  return brandFromDomain(url);
}

// ---------- Context-block email→name pairing ----------

// Words that often sit next to a name but aren't part of it.
// "Rahul Sharma Founder" should resolve to "Rahul Sharma".
const TITLE_WORDS = new Set([
  'founder', 'cofounder', 'co-founder', 'ceo', 'cto', 'cfo', 'coo',
  'owner', 'director', 'manager', 'president', 'partner', 'head',
  'designer', 'developer', 'engineer', 'consultant', 'coach',
  'writer', 'author', 'photographer', 'artist', 'architect',
  'freelancer', 'entrepreneur', 'strategist', 'marketer', 'analyst',
  'email', 'contact', 'phone', 'mobile', 'whatsapp',
  // Common job-title modifiers that precede a real role word
  'senior', 'junior', 'lead', 'principal', 'chief', 'product', 'project',
  'software', 'web', 'ui', 'ux', 'graphic', 'brand', 'creative', 'technical',
  'marketing', 'sales', 'business', 'operations', 'digital',
]);

// Leading filler verbs/words that sometimes precede a name in headings.
// "Meet Priya Kapoor" -> "Priya Kapoor", "Introducing John Doe" -> "John Doe"
const LEADING_FILLERS = new Set([
  'meet', 'introducing', 'featuring', 'presenting', 'about',
  'hello', 'hi', 'hey', 'welcome',
]);

/**
 * Trim trailing title words from a matched name candidate.
 * "Rahul Sharma Founder" -> "Rahul Sharma"
 */
function trimTrailingTitles(name) {
  const words = name.split(/\s+/);
  while (words.length > 2 && TITLE_WORDS.has(words[words.length - 1].toLowerCase())) {
    words.pop();
  }
  return words.join(' ');
}

/**
 * Trim a leading filler word if the remainder still looks like a name.
 * "Meet Priya Kapoor" -> "Priya Kapoor"
 */
function trimLeadingFiller(name) {
  const words = name.split(/\s+/);
  if (words.length >= 3 && LEADING_FILLERS.has(words[0].toLowerCase())) {
    return words.slice(1).join(' ');
  }
  return name;
}

/** Apply both trims. */
function cleanNameCandidate(name) {
  return trimTrailingTitles(trimLeadingFiller(name.trim()));
}

/**
 * Extract readable text from a cheerio node, preserving whitespace between
 * inline/block elements so "<h3>Priya Patel</h3><p>Designer</p>" doesn't
 * collapse into "Priya PatelDesigner".
 *
 * Walks children and inserts a space when crossing element boundaries.
 */
function nodeText(_$, node) {
  if (!node) return '';
  let out = '';
  const walk = (n) => {
    if (!n) return;
    if (n.type === 'text') {
      out += n.data;
      return;
    }
    if (n.type === 'tag' || n.type === 'root') {
      for (const child of n.children || []) {
        walk(child);
        // Space between siblings so adjacent elements don't run together
        out += ' ';
      }
    }
  };
  walk(node);
  return out.replace(/\s+/g, ' ').trim();
}

/**
 * Find the deepest (most specific) DOM element whose OWN text contains the
 * email. We prefer deeper elements because on a team page, the leaf element
 * around an email is typically inside that person's block, not the whole page.
 *
 * Returns the cheerio element handle, or null.
 */
function findDeepestContainer($, email) {
  const target = email.toLowerCase();
  let deepest = null;
  let deepestDepth = -1;

  $('*').each((_, el) => {
    // getOwnText: concatenate direct-child text nodes only
    let ownText = '';
    for (const child of el.children || []) {
      if (child.type === 'text') ownText += child.data;
    }
    if (!ownText.toLowerCase().includes(target)) return;

    // Compute depth
    let depth = 0;
    let p = el.parent;
    while (p) {
      depth++;
      p = p.parent;
    }
    if (depth > deepestDepth) {
      deepestDepth = depth;
      deepest = el;
    }
  });

  // Fallback: if no element has email in its OWN text (can happen with
  // Cloudflare-decoded emails that live in attributes), find the deepest
  // ancestor whose aggregate text contains the email.
  if (!deepest) {
    $('*').each((_, el) => {
      const t = $(el).text();
      if (!t || !t.toLowerCase().includes(target)) return;
      let depth = 0;
      let p = el.parent;
      while (p) {
        depth++;
        p = p.parent;
      }
      if (depth > deepestDepth) {
        deepestDepth = depth;
        deepest = el;
      }
    });
  }

  return deepest;
}

/**
 * For each email, find the best-associated person name by:
 *   1. Locating the deepest DOM element containing the email
 *   2. Walking up ancestors looking for a heading (h1–h4) that is a plausible name
 *   3. Or, within a small ancestor, scanning its text for a name
 *
 * This handles team pages correctly because each person is usually in their
 * own container (card, div, section) — we stay inside that container.
 */
function emailContextNames($, html, emails) {
  const result = {};
  const normHtml = normalizeObfuscation(html);

  for (const email of emails) {
    let name = '';

    const container = findDeepestContainer($, email);

    if (container) {
      // Strategy 1: walk up ancestors, at each level look for a heading within
      // this subtree. Stop as soon as we find a plausible name.
      let node = container;
      for (let depth = 0; depth < 6 && node; depth++) {
        const $node = $(node);

        // Look for headings inside this subtree (excluding any descending
        // into much larger containers like body/main — we cap via depth).
        let headingName = '';
        $node.find('h1, h2, h3, h4').each((_, h) => {
          if (headingName) return;
          const htext = nodeText($, h);
          if (!htext) return;
          const cleaned = cleanNameCandidate(htext);
          if (isPlausibleName(cleaned)) headingName = cleaned;
        });

        if (headingName) {
          name = headingName;
          break;
        }

        // Strategy 2: if no heading, scan the subtree's text for a
        // Capitalized-name pattern (only trust this when subtree is small).
        const subtreeText = nodeText($, node);
        if (subtreeText.length < 500) {
          const found = findClosestName(subtreeText, email);
          if (found) {
            name = found;
            break;
          }
        }

        node = node.parent;
        if (!node || node.type === 'root') break;
        // Don't escape above <body> — no point searching the whole page at that point
        if (node.name === 'html') break;
      }
    }

    // Strategy 3 (last resort): raw-string window around the email in the
    // normalized HTML. Helps for Cloudflare-decoded emails with weak DOM anchors.
    if (!name) {
      const idx = normHtml.toLowerCase().indexOf(email.toLowerCase());
      if (idx !== -1) {
        const start = Math.max(0, idx - 200);
        const end = Math.min(normHtml.length, idx + email.length + 200);
        const windowText = normHtml
          .slice(start, end)
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ');
        name = findClosestName(windowText, email);
      }
    }

    if (name) result[email] = name;
  }

  return result;
}

/**
 * Within `text`, find a plausible name closest to the occurrence of `email`.
 * Returns '' if none found.
 */
function findClosestName(text, email) {
  const emailIdx = text.toLowerCase().indexOf(email.toLowerCase());
  const re = /([A-Z][\p{L}'\-]+(?:\s+[A-Z][\p{L}'\-]+){1,4})/gu;
  const candidates = [];
  let match;
  while ((match = re.exec(text)) !== null) {
    const cleaned = cleanNameCandidate(match[1]);
    if (isPlausibleName(cleaned)) {
      candidates.push({ name: cleaned, pos: match.index });
    }
  }
  if (candidates.length === 0) return '';

  if (emailIdx === -1) return candidates[0].name;

  candidates.sort(
    (a, b) => Math.abs(a.pos - emailIdx) - Math.abs(b.pos - emailIdx)
  );
  return candidates[0].name;
}

// ---------- Public API ----------

/**
 * Extract all candidate data from a single page.
 * Returns: { emails: string[], phones: string[], nameHints: {global, perEmail}, company: string }
 * The runner will combine hints across pages for the same site.
 */
function extractFromPage(html, url) {
  const $ = cheerio.load(html);

  const emails = extractAllEmails($, html);
  const { phones, whatsapp } = extractAllPhones($);

  const bodyText = $('body').text() || '';
  const introName = extractNameFromIntroPhrases(bodyText);
  const jsonLd = extractFromJsonLd($);
  const headingName = extractNameFromHeadings($);

  // Build per-email context → candidate name (DOM-aware)
  const perEmailName = emailContextNames($, html, emails);

  const globalName = jsonLd.personName || introName || headingName || '';
  const company = extractCompany($, url);

  return {
    emails,
    phones,
    whatsapp,
    perEmailName,
    globalName,
    company,
  };
}

module.exports = {
  extractFromPage,
  // Exported for potential unit testing
  _internal: { decodeCfEmail, normalizeObfuscation, cleanPhone },
};
