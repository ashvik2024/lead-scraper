// utils/verifier.js
// Validation + cleaning for each field type. Keep the rules here so
// extractor.js stays focused on *finding* data, not judging it.

const config = require('../config');

const { allowedEmailDomains, bannedLocalParts, nameBlocklist, phone } =
  config.extraction;

/**
 * Is this a valid lead-worthy email?
 * - Must be syntactically plausible
 * - Domain must be in the allowlist (gmail.com)
 * - Local part must not be a generic role address
 */
function isValidLeadEmail(email) {
  if (!email || typeof email !== 'string') return false;

  const normalized = email.trim().toLowerCase();

  // Basic email format check
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(normalized)) {
    return false;
  }

  const [local] = normalized.split('@');

  // ❌ Remove junk emails
  if (
    normalized.includes('example') ||
    normalized.includes('test') ||
    normalized.includes('noreply') ||
    normalized.includes('no-reply') ||
    normalized.includes('image') ||
    normalized.includes('.png') ||
    normalized.includes('.jpg') ||
    normalized.includes('.jpeg') ||
    normalized.includes('.webp')
  ) return false;

  // ❌ Remove generic role emails ONLY if you still want cleaner leads
  if (bannedLocalParts.includes(local)) return false;

  // ✅ Allow ALL domains (removed gmail-only restriction)
  return true;
}

/**
 * Clean a phone string: keep leading + and digits only.
 * Returns "" if the cleaned number doesn't meet length bounds.
 */
function cleanPhone(raw) {
  if (!raw) return '';
  // Strip everything except digits and a single leading +
  let cleaned = String(raw).replace(/[^\d+]/g, '');
  // If there's a + not at position 0, drop it
  cleaned = cleaned.replace(/(?!^)\+/g, '');
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length < phone.minDigits || digits.length > phone.maxDigits) {
    return '';
  }
  return cleaned;
}

/**
 * Heuristic: does this look like a real person's name?
 * - 2–5 words
 * - Each word starts with a capital letter (allowing accents/unicode)
 * - Not in the blocklist
 * - Not all-uppercase (SHOUTING rarely == a name)
 * - Contains no digits or suspicious punctuation
 */
function isPlausibleName(candidate) {
  if (!candidate || typeof candidate !== 'string') return false;
  const trimmed = candidate.trim();
  if (trimmed.length < 3 || trimmed.length > 60) return false;

  // Digits are a dead giveaway it's not a name
  if (/\d/.test(trimmed)) return false;

  // Block suspicious punctuation (emails, urls, pipes, etc.)
  if (/[|@/\\<>{}[\]()]/.test(trimmed)) return false;

  const lower = trimmed.toLowerCase();
  if (nameBlocklist.has(lower)) return false;

  const words = trimmed.split(/\s+/);
  if (words.length < 2 || words.length > 5) return false;

  // Each word must start with an uppercase letter (unicode-aware)
  for (const w of words) {
    if (!/^[\p{Lu}]/u.test(w)) return false;
    // Word itself should be mostly letters (allow apostrophes and hyphens: O'Brien, Jean-Paul)
    if (!/^[\p{L}][\p{L}'\-]*$/u.test(w)) return false;
  }

  // Reject all-caps "names" like "CONTACT US"
  if (trimmed === trimmed.toUpperCase()) return false;

  // At least one blocklist word inside a 2-word string is usually a menu item ("About Team")
  for (const w of words) {
    if (nameBlocklist.has(w.toLowerCase())) return false;
  }

  return true;
}

/**
 * Clean a company name: strip common tail/lead patterns from <title>.
 * "RS Digital | Home" -> "RS Digital"
 * "Home - RS Digital" -> "RS Digital" (picks longer segment)
 */
function cleanCompany(raw) {
  if (!raw) return '';
  let s = String(raw).trim();

  // Common separators used in <title> tags
  const separators = /\s+[|·•–—\-:]+\s+/;

  if (separators.test(s)) {
    const parts = s.split(separators).map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      // Drop parts that are obvious page labels
      const junk = new Set([
        'home', 'homepage', 'contact', 'contact us', 'about', 'about us',
        'official website', 'official site', 'welcome',
      ]);
      const kept = parts.filter((p) => !junk.has(p.toLowerCase()));
      if (kept.length > 0) {
        // Prefer the longest remaining part — usually the brand
        s = kept.sort((a, b) => b.length - a.length)[0];
      } else {
        s = parts[0];
      }
    }
  }

  // Trim trailing taglines after a dash that we didn't catch
  s = s.replace(/\s+[-–—]\s+.*$/, '').trim();

  return s.slice(0, 100);
}

module.exports = {
  isValidLeadEmail,
  cleanPhone,
  isPlausibleName,
  cleanCompany,
};
