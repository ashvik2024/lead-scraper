// utils/dedupe.js
// Merge leads that share the same email, preferring non-empty values.

/**
 * Deduplicate an array of lead objects by (lowercased) email.
 * When two leads share an email, we merge them: for each field, we keep
 * whichever copy has a value. This matters because one site might have
 * an email in the footer and the person's name only on /about.
 */
function dedupeLeads(leads) {
  const byEmail = new Map();

  for (const lead of leads) {
    if (!lead || !lead.Email) continue;
    const key = lead.Email.toLowerCase();
    const existing = byEmail.get(key);

    if (!existing) {
      byEmail.set(key, { ...lead, Email: key });
      continue;
    }

    // Merge: prefer existing values, fill gaps from the new one
    byEmail.set(key, {
      Name: existing.Name || lead.Name || '',
      Email: key,
      Phone: existing.Phone || lead.Phone || '',
      WhatsApp: existing.WhatsApp || lead.WhatsApp || '',
      Company: existing.Company || lead.Company || '',
      Website: existing.Website || lead.Website || '',
      // Keep the higher score of the two merged leads
      Score: Math.max(existing.Score || 0, lead.Score || 0),
    });
  }

  return Array.from(byEmail.values());
}

module.exports = { dedupeLeads };
