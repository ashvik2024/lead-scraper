// utils/scorer.js
// Score each lead 0–100 based on email type, domain quality, contact data, and name.

const PERSONAL_DOMAINS = new Set([
  'gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com',
  'icloud.com', 'live.com', 'yahoo.co.in', 'yahoo.co.uk',
]);

// Decision-maker prefixes score highest
const LOCAL_PART_SCORES = [
  [/^ceo$/, 30],
  [/^founder$/, 25],
  [/^owner$/, 20],
  [/^hello$/, 15],
  [/^info$/, 10],
  [/^support$/, 5],
];

function scoreLead(lead) {
  let score = 0;

  const email = (lead.Email || '').toLowerCase();
  const atIdx = email.indexOf('@');
  if (atIdx === -1) return 0;

  const local = email.slice(0, atIdx);
  const domain = email.slice(atIdx + 1);

  for (const [re, pts] of LOCAL_PART_SCORES) {
    if (re.test(local)) {
      score += pts;
      break;
    }
  }

  // Company domain beats personal inbox
  score += PERSONAL_DOMAINS.has(domain) ? 5 : 10;

  // Richer contact data = higher quality lead
  if (lead.WhatsApp) score += 15;
  else if (lead.Phone) score += 10;

  if (lead.Name) score += 10;

  return Math.min(score, 100);
}

module.exports = { scoreLead };
