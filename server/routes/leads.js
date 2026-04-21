const express = require('express');
const { db } = require('../db/index');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

// GET /api/leads/stats
router.get('/stats', async (req, res, next) => {
  try {
    res.json(await db.getStats(req.query.jobId || undefined, req.user.id));
  } catch (e) { next(e); }
});

// GET /api/leads/export
router.get('/export', async (req, res, next) => {
  try {
    const { jobId } = req.query;
    const leads = await db.getLeads(jobId
      ? { jobId, userId: req.user.id }
      : { userId: req.user.id }
    );

    const esc    = (v) => `"${(v || '').toString().replace(/"/g, '""')}"`;
    const header = 'Name,Email,Phone,WhatsApp,Company,Website,Score\n';
    const rows   = leads.map(l =>
      [l.name, l.email, l.phone, l.whatsapp, l.company, l.website, l.score]
        .map(esc).join(',')
    ).join('\n');

    const filename = jobId
      ? `leads-job-${String(jobId).slice(0, 8)}.csv`
      : `leads-all-${Date.now()}.csv`;

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(header + rows);
  } catch (e) { next(e); }
});

// GET /api/leads
router.get('/', async (req, res, next) => {
  try {
    const { jobId, search, minScore, sortBy, page = 1, pageSize = 100 } = req.query;
    const all   = await db.getLeads({ jobId, search, minScore, sortBy, userId: req.user.id });
    const total = all.length;
    const pg    = Number(page);
    const ps    = Number(pageSize);
    const leads = all.slice((pg - 1) * ps, pg * ps);
    res.json({ leads, total, page: pg, pageSize: ps });
  } catch (e) { next(e); }
});

// DELETE /api/leads bulk (by jobId)
router.delete('/', async (req, res, next) => {
  try {
    const { jobId } = req.query;
    if (!jobId) return res.status(400).json({ error: 'jobId query param required' });
    const job = await db.getJob(jobId).catch(() => null);
    if (!job) return res.status(404).json({ error: 'Job not found' });
    if (job.user_id && job.user_id !== req.user.id) return res.status(403).json({ error: 'Forbidden' });
    await db.deleteLeadsByJob(jobId);
    res.json({ success: true });
  } catch (e) { next(e); }
});

// DELETE /api/leads/:id
router.delete('/:id', async (req, res, next) => {
  try {
    await db.deleteLead(req.params.id, req.user.id);
    res.json({ success: true });
  } catch (e) { next(e); }
});

module.exports = router;
