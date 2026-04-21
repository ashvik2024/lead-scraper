const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { db } = require('../db/index');
const { requireAuth } = require('../middleware/auth');
const { runJob, stopJob, getJobEmitter } = require('../services/scraper');
const { normalizeUrl } = require('../../utils/urlCleaner');

const router = express.Router();

router.use(requireAuth);

// ── Collection routes ──────────────────────────────────────────────────────

router.get('/', async (req, res, next) => {
  try {
    res.json(await db.getJobs(req.user.id));
  } catch (e) { next(e); }
});

router.post('/', async (req, res, next) => {
  try {
    const { name, urls, concurrency } = req.body;

    if (!urls || !Array.isArray(urls) || urls.length === 0) {
      return res.status(400).json({ error: 'urls array is required' });
    }

    const normalizedUrls = [...new Set(
      urls.map(u => normalizeUrl(String(u).trim())).filter(Boolean)
    )];

    if (normalizedUrls.length === 0) {
      return res.status(400).json({ error: 'No valid URLs after normalization' });
    }

    const id             = uuidv4();
    const jobName        = (name || '').trim() || `Job — ${new Date().toLocaleString()}`;
    const jobConcurrency = Math.min(Math.max(Number(concurrency) || 5, 1), 10);

    const job = {
      id,
      user_id:        req.user.id,
      name:           jobName,
      status:         'pending',
      total_urls:     normalizedUrls.length,
      processed_urls: 0,
      leads_found:    0,
      failed_urls:    0,
      error:          null,
      created_at:     Date.now(),
      started_at:     null,
      finished_at:    null,
    };

    await db.insertJob(job);
    runJob(id, normalizedUrls, jobConcurrency, req.user.id);

    res.status(201).json(job);
  } catch (e) { next(e); }
});

// ── Item routes — SPECIFIC patterns BEFORE /:id ───────────────────────────

router.get('/:id/progress', async (req, res) => {
  const jobId = req.params.id;
  const job   = await db.getJob(jobId).catch(() => null);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  if (job.user_id && job.user_id !== req.user.id)
    return res.status(403).json({ error: 'Forbidden' });

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  const send = (data) => {
    if (!res.writableEnded) res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  if (['completed', 'failed', 'stopped'].includes(job.status)) {
    send({ type: 'status', status: job.status, final: true, job });
    return res.end();
  }

  const emitter = getJobEmitter(jobId);
  if (!emitter) {
    send({ type: 'status', status: job.status, final: true });
    return res.end();
  }

  const onProgress = (data) => {
    send(data);
    const done =
      data.type === 'complete' ||
      (data.type === 'status' && ['completed', 'failed', 'stopped'].includes(data.status));
    if (done && !res.writableEnded) res.end();
  };

  emitter.on('progress', onProgress);
  req.on('close', () => emitter.removeListener('progress', onProgress));
});

router.post('/:id/stop', async (req, res, next) => {
  try {
    const job = await db.getJob(req.params.id);
    if (!job) return res.status(404).json({ error: 'Job not found' });
    if (job.user_id && job.user_id !== req.user.id) return res.status(403).json({ error: 'Forbidden' });
    if (!stopJob(req.params.id)) return res.status(400).json({ error: 'Job is not currently running' });
    res.json({ success: true });
  } catch (e) { next(e); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const job = await db.getJob(req.params.id);
    if (!job) return res.status(404).json({ error: 'Job not found' });
    if (job.user_id && job.user_id !== req.user.id) return res.status(403).json({ error: 'Forbidden' });
    stopJob(req.params.id);
    await db.deleteJob(req.params.id);
    res.json({ success: true });
  } catch (e) { next(e); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const job = await db.getJob(req.params.id);
    if (!job) return res.status(404).json({ error: 'Job not found' });
    if (job.user_id && job.user_id !== req.user.id) return res.status(403).json({ error: 'Forbidden' });
    res.json(job);
  } catch (e) { next(e); }
});

module.exports = router;
