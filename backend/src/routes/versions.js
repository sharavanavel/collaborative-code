const express = require('express');
const store = require('../services/store');
const yjsManager = require('../services/yjsManager');
const { requireAuth } = require('../middleware/auth');
const { requireRoomAccess } = require('../middleware/rbac');

const router = express.Router({ mergeParams: true });

// GET /api/rooms/:roomId/versions
router.get('/', requireAuth, requireRoomAccess(['owner', 'editor', 'viewer']), async (req, res, next) => {
  try {
    const versions = await store.listVersions(req.room.roomId, 50);
    res.json({ versions });
  } catch (err) {
    next(err);
  }
});

// POST /api/rooms/:roomId/versions — save a manual snapshot
router.post('/', requireAuth, requireRoomAccess(['owner', 'editor']), async (req, res, next) => {
  try {
    const { code, language, label, isAutoSave = false } = req.body || {};
    const project = await store.findProjectByRoomId(req.room.roomId);
    const currentCode =
      typeof code === 'string' ? code : await yjsManager.getCurrentCode(req.room.roomId);
    const lang = language || project?.language || req.room.language || 'python';

    await store.updateProject(req.room.roomId, {
      code: currentCode,
      language: lang,
      lastEditedBy: req.user.id,
      lastEditedByName: req.user.name,
    });

    const version = await store.createVersion({
      roomId: req.room.roomId,
      code: currentCode,
      language: lang,
      label: label ? String(label).slice(0, 80) : undefined,
      createdBy: req.user.id,
      createdByName: req.user.name,
      isAutoSave: Boolean(isAutoSave),
    });

    const io = req.app.get('io');
    if (io) {
      io.to(req.room.roomId).emit('version:created', { version });
    }

    res.status(201).json({ version });
  } catch (err) {
    next(err);
  }
});

// POST /api/rooms/:roomId/versions/:versionId/restore
router.post(
  '/:versionId/restore',
  requireAuth,
  requireRoomAccess(['owner', 'editor']),
  async (req, res, next) => {
    try {
      const version = await store.findVersionById(req.room.roomId, req.params.versionId);
      if (!version) {
        return res.status(404).json({ error: 'Version not found.' });
      }

      // Apply to Yjs doc and broadcast CRDT update to everyone in the room
      const update = await yjsManager.replaceRoomCode(req.room.roomId, version.code, {
        id: req.user.id,
        name: req.user.name,
      });

      await store.updateProject(req.room.roomId, {
        code: version.code,
        language: version.language,
        lastEditedBy: req.user.id,
        lastEditedByName: req.user.name,
      });

      const restoredSnapshot = await store.createVersion({
        roomId: req.room.roomId,
        code: version.code,
        language: version.language,
        label: `Restored v${version.versionNumber}`,
        createdBy: req.user.id,
        createdByName: req.user.name,
        isAutoSave: false,
      });

      const io = req.app.get('io');
      if (io) {
        io.to(req.room.roomId).emit('yjs:update', {
          update: Array.from(update),
          from: 'system',
        });
        io.to(req.room.roomId).emit('room:language-changed', {
          language: version.language,
          changedBy: req.user.name,
        });
        io.to(req.room.roomId).emit('version:created', { version: restoredSnapshot });
      }

      res.json({ version: restoredSnapshot, code: version.code, language: version.language });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
