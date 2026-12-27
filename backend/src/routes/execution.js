const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { executionLimiter } = require('../middleware/rateLimiter');
const { executeCode, getExecutionProvider } = require('../services/executionService');

const router = express.Router();
const SUPPORTED_LANGUAGES = ['python', 'javascript', 'c', 'cpp', 'java'];

// POST /api/execute
router.post('/', requireAuth, executionLimiter, async (req, res, next) => {
  try {
    const { language, code, stdin = '', roomId } = req.body || {};
    if (!language || !SUPPORTED_LANGUAGES.includes(language)) {
      return res.status(400).json({
        error: `Unsupported language. Choose one of: ${SUPPORTED_LANGUAGES.join(', ')}`,
      });
    }
    if (typeof code !== 'string') {
      return res.status(400).json({ error: 'Source code string is required.' });
    }
    if (code.length > 100000) {
      return res.status(400).json({ error: 'Source code exceeds the 100 KB limit.' });
    }

    const result = await executeCode({ language, code, stdin: String(stdin || '') });

    // Broadcast execution result optionally if roomId provided
    const io = req.app.get('io');
    if (io && roomId) {
      io.to(roomId).emit('execution:completed', {
        runBy: req.user.name,
        result,
        timestamp: new Date().toISOString(),
      });
    }

    res.json(result);
  } catch (err) {
    next(err);
  }
});

// GET /api/execute/status
router.get('/status', requireAuth, (req, res) => {
  res.json({
    provider: getExecutionProvider(),
    languages: SUPPORTED_LANGUAGES,
  });
});

module.exports = router;
