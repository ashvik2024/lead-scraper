const { EventEmitter } = require('events');
const pLimit = require('p-limit');
const { db }     = require('../db/index');
const sheets     = require('./sheets');

const { crawlSite }       = require('../../crawler');
const { extractFromPage } = require('../../extractor');
const { isValidLeadEmail, cleanPhone } = require('../../utils/verifier');
const { scoreLead }       = require('../../utils/scorer');

// jobId → { emitter, abort }
const activeJobs = new Map();

function buildLeadsForSite(pageResults, seedUrl) {
  const allEmails    = new Set();
  const allPhones    = new Set();
  const allWhatsapp  = new Set();
  const perEmailName = {};
  let globalName = '';
  let company    = '';

  for (const r of pageResults) {
    for (const e of r.emails)             allEmails.add(e);
    for (const p of r.phones)             allPhones.add(p);
    for (const w of (r.whatsapp || []))   allWhatsapp.add(w);
    for (const [email, name] of Object.entries(r.perEmailName || {})) {
      if (!perEmailName[email]) perEmailName[email] = name;
    }
    if (!globalName && r.globalName) globalName = r.globalName;
    if (!company    && r.company)    company    = r.company;
  }

  const validEmails = Array.from(allEmails).filter(isValidLeadEmail);
  if (validEmails.length === 0) return [];

  const phoneList  = Array.from(allPhones).map(cleanPhone).filter(Boolean);
  const sitePhone  = phoneList.find(p => p.startsWith('+')) || phoneList[0] || '';
  const waList     = Array.from(allWhatsapp).map(cleanPhone).filter(Boolean);
  const siteWA     = waList.find(w => w.startsWith('+')) || waList[0] || '';
  const contactNum = siteWA || sitePhone;

  return validEmails.map(email => {
    const lead = {
      Name:     perEmailName[email] || globalName || '',
      Email:    email,
      Phone:    contactNum,
      WhatsApp: siteWA,
      Company:  company || '',
      Website:  seedUrl,
      Score:    0,
    };
    lead.Score = scoreLead(lead);
    return lead;
  });
}

function runJob(jobId, urls, concurrency = 5, userId = null) {
  const emitter = new EventEmitter();
  emitter.setMaxListeners(50);
  let aborted = false;

  activeJobs.set(jobId, { emitter, abort: () => { aborted = true; } });

  const emit = (type, data) => emitter.emit('progress', { type, ...data });

  (async () => {
    try {
      await db.updateJob(jobId, { status: 'running', started_at: Date.now() });
      emit('status', { status: 'running' });

      const limit        = pLimit(concurrency);
      let processedCount = 0;
      let totalLeads     = 0;
      const total        = urls.length;

      const tasks = urls.map(url =>
        limit(async () => {
          if (aborted) return;
          emit('url_start', { url });

          try {
            const { pages, error } = await crawlSite(url, () => {});

            if (!pages.length) {
              processedCount++;
              await db.incrementJob(jobId, { processed_urls: 1, failed_urls: 1 });
              emit('url_done', { url, success: false, leads: 0, error: error || 'no pages' });
              emit('stats',    { processed: processedCount, total, leads: totalLeads });
              return;
            }

            const pageResults = [];
            for (const page of pages) {
              try { pageResults.push(extractFromPage(page.html, page.url)); }
              catch { /* skip bad page silently */ }
            }

            const leads = buildLeadsForSite(pageResults, url);

            if (leads.length > 0) {
              const dbLeads = leads.map(l => ({
                job_id:     jobId,
                user_id:    userId,
                name:       l.Name,
                email:      l.Email,
                phone:      l.Phone,
                whatsapp:   l.WhatsApp,
                company:    l.Company,
                website:    l.Website,
                score:      l.Score,
                created_at: Date.now(),
              }));
              await db.insertLeads(dbLeads);

              const jobMeta = await db.getJob(jobId).catch(() => null);
              sheets.appendLeads(dbLeads, jobMeta?.name || '').catch(() => {});
            }

            processedCount++;
            totalLeads += leads.length;

            await db.incrementJob(jobId, { processed_urls: 1 });
            await db.updateJob(jobId,    { leads_found: totalLeads });

            emit('url_done', { url, success: true, leads: leads.length });
            emit('stats',    { processed: processedCount, total, leads: totalLeads });

            if (leads.length > 0) {
              emit('new_leads', {
                leads: leads.map(l => ({
                  email:    l.Email,
                  name:     l.Name,
                  company:  l.Company,
                  score:    l.Score,
                  phone:    l.Phone,
                  whatsapp: l.WhatsApp,
                })),
              });
            }
          } catch (err) {
            processedCount++;
            await db.incrementJob(jobId, { processed_urls: 1, failed_urls: 1 });
            emit('url_done', { url, success: false, error: err.message });
            emit('stats',    { processed: processedCount, total, leads: totalLeads });
          }
        })
      );

      await Promise.all(tasks);

      const finalStatus = aborted ? 'stopped' : 'completed';
      await db.updateJob(jobId, { status: finalStatus, finished_at: Date.now() });
      emit('status',   { status: finalStatus });
      emit('complete', { total, leads: totalLeads, status: finalStatus });
    } catch (err) {
      await db.updateJob(jobId, { status: 'failed', error: err.message, finished_at: Date.now() });
      emit('status',   { status: 'failed', error: err.message });
      emit('complete', { status: 'failed', error: err.message });
    } finally {
      activeJobs.delete(jobId);
    }
  })().catch(console.error);

  return emitter;
}

function stopJob(jobId) {
  const job = activeJobs.get(jobId);
  if (job) { job.abort(); return true; }
  return false;
}

function getJobEmitter(jobId) {
  return activeJobs.get(jobId)?.emitter || null;
}

module.exports = { runJob, stopJob, getJobEmitter };
