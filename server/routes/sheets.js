const express = require('express');
const sheets = require('../services/sheets');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

router.get('/status', (req, res) => {
  res.json(sheets.getStatus());
});

router.post('/test', async (req, res, next) => {
  try {
    const result = await sheets.testConnection();
    res.json(result);
  } catch (e) { next(e); }
});

module.exports = router;
