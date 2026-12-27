const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { aiLimiter } = require('../middleware/rateLimiter');
const { explainError, askFollowUp, getAiProvider } = require('../services/aiService');

const router = express.Router();

// POST /api/ai/explain
router.post('/explain', requireAuth, aiLimiter, async (req, res, next) => {
  try {
    const { code = '', error = '', language = 'python' } = req.body || {};
    if (!error || !String(error).trim()) {
      return res.status(400).json({ error: 'Please run your code and provide an error message to explain.' });
    }
    const result = await explainError({
      code: String(code).slice(0, 50000),
      error: String(error).slice(0, 15000),
      language: String(language),
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// POST /api/ai/followup
router.post('/followup', requireAuth, aiLimiter, async (req, res, next) => {
  try {
    const { code = '', error = '', language = 'python', question = '', history = [] } = req.body || {};
    if (!question || !String(question).trim()) {
      return res.status(400).json({ error: 'Question cannot be empty.' });
    }
    const result = await askFollowUp({
      code: String(code).slice(0, 50000),
      error: String(error).slice(0, 15000),
      language: String(language),
      question: String(question).slice(0, 1500),
      history: Array.isArray(history) ? history : [],
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// GET /api/ai/status
router.get('/status', requireAuth, (req, res) => {
  res.json({ provider: getAiProvider() });
});

module.exports = router;
