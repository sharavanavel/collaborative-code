const express = require('express');
const store = require('../services/store');
const { requireAuth } = require('../middleware/auth');
const { requireRoomAccess } = require('../middleware/rbac');

const router = express.Router({ mergeParams: true });

// GET /api/rooms/:roomId/messages
router.get('/', requireAuth, requireRoomAccess(['owner', 'editor', 'viewer']), async (req, res, next) => {
  try {
    const messages = await store.listMessages(req.room.roomId, 150);
    res.json({ messages });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
