# Contact Finder

Extracts personal Gmail leads — name, email, phone, company — from a list of small-business and freelancer websites.

## What it does

For each website in `websites.txt`:

1. Fetches the homepage and a handful of contact-oriented pages (`/contact`, `/about`, etc.) plus a few internal links discovered from the homepage.
2. Extracts emails, phone numbers, person names, and the company name.
3. Keeps only Gmail addresses (filters out role addresses like `support@gmail.com`).
4. Writes unique leads to `results/leads.csv`.
5. Writes any failed URLs to `retry/retry.txt`.

## Install

Requires Node.js 18 or later.

```bash
npm install
```

## Run

1. Add URLs to `websites.txt`, one per line.
2. Start the run:

```bash
node index.js
```

Output:

- `results/leads.csv` — deduped leads (`Name,Email,Phone,Company,Website`)
- `retry/retry.txt` — URLs that failed entirely (timeouts, DNS errors, etc.)

## Project layout

```
.
├── index.js          # Entry point
├── config.js         # All tunables
├── crawler.js        # Per-site fetching
├── extractor.js      # Pulls data out of HTML
├── utils/
│   ├── dedupe.js     # Deduplicate + merge leads by email
│   ├── verifier.js   # Validation rules (email, phone, name, company)
│   └── urlCleaner.js # URL normalization
├── results/leads.csv
├── retry/retry.txt
└── websites.txt      # Your input list
```

## How extraction handles common traps

- **Cloudflare email protection**: decoded from `data-cfemail` and `/cdn-cgi/l/email-protection#...` URLs.
- **`name [at] gmail [dot] com` obfuscation**: normalized before regex.
- **Unicode lookalikes** (`＠`, `．`): normalized.
- **Phones**: `tel:` and `wa.me/` links are trusted; free-text numbers require a `+` or separator to avoid matching order IDs.
- **Names**: tries JSON-LD structured data first, then intro phrases ("Hi, I'm…"), then headings and `<title>`. Falls back across pages of the same site.
- **Company**: `og:site_name` → JSON-LD Organization → `<title>` (with separators like `|`, `–` cleaned) → logo alt text → domain-derived brand.
- **Name↔email pairing**: for sites with multiple people, names found in the 300-character window around an email are preferred over the site-level name.

## Tuning

All knobs are in `config.js`:

- `crawler.concurrency` (default 5) — parallel sites
- `crawler.perDomainDelayMs` (default 1200) — delay between requests to the same site
- `crawler.maxPagesPerSite` (default 8) — upper bound on pages visited per site
- `crawler.requestTimeoutMs` (default 15000) — per-request timeout
- `extraction.allowedEmailDomains` — broaden beyond `gmail.com` if needed
- `extraction.bannedLocalParts` — role addresses to reject

## Expected yield

On a well-targeted list of freelancer / portfolio sites, expect roughly 20–40% to yield a Gmail lead. Corporate SaaS, e-commerce, and large-brand sites will yield almost nothing — they don't use Gmail.

## Notes on responsible use

- This tool only reads publicly available pages. Respect `robots.txt` and each site's terms.
- For outreach to EU contacts (GDPR) or Indian contacts (DPDP Act 2023), make sure you have a lawful basis before processing the collected personal data. Cold email is broadly allowed; storing lists of identifiable personal data without a legal basis is where the exposure sits.



## Minimum required .env to run

JWT_SECRET=any-long-random-string
Everything else is optional.

Google OAuth setup (to enable the button)
console.cloud.google.com → Create project → Enable Google+ API
Credentials → OAuth 2.0 Client → Web application
Authorized redirect URI: http://localhost:3001/api/auth/google/callback
Add to .env: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_CALLBACK_URL
.env.example