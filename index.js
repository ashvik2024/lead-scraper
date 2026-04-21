// index.js
// Main runner. Reads websites.txt, crawls each site with bounded concurrency,
// extracts leads, deduplicates, and writes results/leads.csv.

const fs = require('fs');
const path = require('path');
const pLimit = require('p-limit');
const { createObjectCsvWriter } = require('csv-writer');

const config = require('./config');
const { crawlSite } = require('./crawler');
const { extractFromPage } = require('./extractor');
const { isValidLeadEmail, cleanPhone } = require('./utils/verifier');
const { dedupeLeads } = require('./utils/dedupe');
const { normalizeUrl } = require('./utils/urlCleaner');
const { scoreLead } = require('./utils/scorer');

function log(msg) {
  const ts = new Date().toISOString().split('T')[1].slice(0, 8);
  console.log(`[${ts}] ${msg}`);
}

/**
 * Read websites.txt: one URL per line, skipping blanks and # comments.
 */
function readSeedList(filePath) {
  if (!fs.existsSync(filePath)) {
    console.error(`Input file not found: ${filePath}`);
    console.error(`Create a file named websites.txt with one URL per line.`);
    process.exit(1);
  }
  const raw = fs.readFileSync(filePath, 'utf8');
  const seen = new Set();
  const list = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const normalized = normalizeUrl(trimmed);
    if (!normalized) continue;
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    list.push(normalized);
  }
  return list;
}

/**
 * Combine extraction results from all pages of one site into lead rows.
 * Strategy:
 *   - Union all emails, phones, and per-email name hints across pages
 *   - Pick the site-level globalName from the first page that had one
 *   - Pick company from the first non-empty value
 *   - One row per unique email. Name = per-email hint || global name.
 *     Phone = first phone found for the site (most small sites have one).
 */
function buildLeadsForSite(pageResults, seedUrl) {
  const allEmails = new Set();
  const allPhones = new Set();
  const allWhatsapp = new Set();
  const perEmailName = {};
  let globalName = '';
  let company = '';

  for (const r of pageResults) {
    for (const e of r.emails) allEmails.add(e);
    for (const p of r.phones) allPhones.add(p);
    for (const w of (r.whatsapp || [])) allWhatsapp.add(w);
    for (const [email, name] of Object.entries(r.perEmailName)) {
      if (!perEmailName[email]) perEmailName[email] = name;
    }
    if (!globalName && r.globalName) globalName = r.globalName;
    if (!company && r.company) company = r.company;
  }

  const validEmails = Array.from(allEmails).filter(isValidLeadEmail);
  if (validEmails.length === 0) return [];

  // Pick a site-level phone: prefer a + E.164-looking one
  const phoneList = Array.from(allPhones)
    .map(cleanPhone)
    .filter(Boolean);
  const sitePhone =
    phoneList.find((p) => p.startsWith('+')) || phoneList[0] || '';

  // Pick a site-level WhatsApp: prefer E.164
  const waList = Array.from(allWhatsapp)
    .map(cleanPhone)
    .filter(Boolean);
  const siteWhatsapp =
    waList.find((w) => w.startsWith('+')) || waList[0] || '';

  // WhatsApp takes priority as the contact number
  const contactNumber = siteWhatsapp || sitePhone;

  return validEmails.map((email) => {
    const lead = {
      Name: perEmailName[email] || globalName || '',
      Email: email,
      Phone: contactNumber,
      WhatsApp: siteWhatsapp,
      Company: company || '',
      Website: seedUrl,
      Score: 0,
    };
    lead.Score = scoreLead(lead);
    return lead;
  });
}

async function processSite(seedUrl) {
  log(`→ ${seedUrl}`);
  const { pages, error } = await crawlSite(seedUrl, (m) => console.log(m));

  if (!pages.length) {
    log(`  ! no pages fetched for ${seedUrl} (${error})`);
    return { leads: [], failed: true, seedUrl };
  }

  const pageResults = [];
  for (const page of pages) {
    try {
      const result = extractFromPage(page.html, page.url);
      pageResults.push(result);
    } catch (err) {
      log(`  ! extraction error on ${page.url}: ${err.message}`);
    }
  }

  const leads = buildLeadsForSite(pageResults, seedUrl);
  log(`  = ${leads.length} lead(s) from ${pages.length} page(s)`);
  return { leads, failed: false, seedUrl };
}

async function main() {
  const seeds = readSeedList(config.input.websitesFile);
  if (seeds.length === 0) {
    console.error('No valid URLs in websites.txt.');
    process.exit(1);
  }

  log(`Starting with ${seeds.length} website(s), concurrency=${config.crawler.concurrency}`);

  // Ensure output dirs exist
  fs.mkdirSync(config.output.resultsDir, { recursive: true });
  fs.mkdirSync(config.output.retryDir, { recursive: true });

  const limit = pLimit(config.crawler.concurrency);
  let processedCount = 0;
  let totalLeadsCount = 0;
  const total = seeds.length;

  const tasks = seeds.map((url) =>
    limit(async () => {
      const result = await processSite(url);
      processedCount++;
      totalLeadsCount += result.leads.length;
      if (processedCount % 10 === 0) {
        log(`Processed ${processedCount}/${total} | Leads: ${totalLeadsCount}`);
      }
      return result;
    })
  );
  const results = await Promise.all(tasks);

  const allLeads = [];
  const failed = [];
  for (const r of results) {
    allLeads.push(...r.leads);
    if (r.failed) failed.push(r.seedUrl);
  }

  const deduped = dedupeLeads(allLeads).sort((a, b) => (b.Score || 0) - (a.Score || 0));

  // Write CSV
  const writer = createObjectCsvWriter({
    path: config.output.resultsFile,
    header: [
      { id: 'Name', title: 'Name' },
      { id: 'Email', title: 'Email' },
      { id: 'Phone', title: 'Phone' },
      { id: 'WhatsApp', title: 'WhatsApp' },
      { id: 'Company', title: 'Company' },
      { id: 'Website', title: 'Website' },
      { id: 'Score', title: 'Score' },
    ],
  });
  await writer.writeRecords(deduped);

  // Write retry file
  fs.writeFileSync(
    config.output.retryFile,
    failed.length ? failed.join('\n') + '\n' : '',
    'utf8'
  );

  log('----------------------------------------');
  log(`Sites processed: ${seeds.length}`);
  log(`Sites failed:    ${failed.length}`);
  log(`Raw leads:       ${allLeads.length}`);
  log(`Unique leads:    ${deduped.length}`);
  log(`CSV:             ${path.resolve(config.output.resultsFile)}`);
  if (failed.length) {
    log(`Retry list:      ${path.resolve(config.output.retryFile)}`);
  }
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
