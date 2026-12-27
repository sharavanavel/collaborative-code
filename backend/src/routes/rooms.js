const express = require('express');
const crypto = require('crypto');
const store = require('../services/store');
const yjsManager = require('../services/yjsManager');
const env = require('../config/env');
const { requireAuth } = require('../middleware/auth');
const { requireRoomAccess } = require('../middleware/rbac');

const router = express.Router();
const SUPPORTED_LANGUAGES = ['python', 'javascript', 'c', 'cpp', 'java'];

function generateRoomId() {
  const bytes = crypto.randomBytes(5).toString('hex').toUpperCase();
  return `${bytes.slice(0, 4)}-${bytes.slice(4, 8)}`;
}

// GET /api/rooms — list rooms the user owns or joined
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const rooms = await store.listRoomsForUser(req.user.id);
    const enriched = await Promise.all(
      rooms.map(async (room) => {
        const project = await store.findProjectByRoomId(room.roomId);
        return {
          ...room,
          myRole: store.getUserRoleInRoom(room, req.user.id),
          language: project?.language || room.language,
          lastEditedAt: project?.updatedAt || room.updatedAt,
        };
      })
    );
    res.json({ rooms: enriched });
  } catch (err) {
    next(err);
  }
});

// POST /api/rooms — create a new coding room
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const { name, description, language = 'python', defaultJoinRole = 'editor' } = req.body || {};
    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Room name is required.' });
    }
    const lang = SUPPORTED_LANGUAGES.includes(language) ? language : 'python';
    const joinRole = defaultJoinRole === 'viewer' ? 'viewer' : 'editor';

    let roomId = generateRoomId();
    while (await store.findRoomByRoomId(roomId)) {
      roomId = generateRoomId();
    }

    const room = await store.createRoom({
      roomId,
      name: name.trim().slice(0, 100),
      description: String(description || '').trim().slice(0, 300),
      language: lang,
      owner: req.user,
      defaultJoinRole: joinRole,
    });

    const project = await store.createProject({
      roomId,
      title: room.name,
      language: lang,
      code: store.STARTER_CODE[lang] || store.STARTER_CODE.python,
      lastEditedBy: req.user.id,
      lastEditedByName: req.user.name,
    });

    await store.createVersion({
      roomId,
      code: project.code,
      language: lang,
      label: 'Initial version',
      createdBy: req.user.id,
      createdByName: req.user.name,
      isAutoSave: false,
    });

    res.status(201).json({
      room: { ...room, myRole: 'owner' },
      project,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/rooms/:roomId/join — join a room by room ID
router.post('/:roomId/join', requireAuth, async (req, res, next) => {
  try {
    const roomId = String(req.params.roomId).trim().toUpperCase();
    const existing = await store.findRoomByRoomId(roomId);
    if (!existing) {
      return res.status(404).json({ error: 'Coding room not found. Check the Room ID.' });
    }
    const updated = await store.upsertRoomParticipant(roomId, req.user);
    const project = (await store.findProjectByRoomId(roomId)) ||
      (await store.createProject({
        roomId,
        title: updated.name,
        language: updated.language,
      }));

    res.json({
      room: { ...updated, myRole: store.getUserRoleInRoom(updated, req.user.id) },
      project,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/rooms/:roomId — fetch room details, project, and WebRTC ICE servers
router.get('/:roomId', requireAuth, async (req, res, next) => {
  try {
    const roomId = String(req.params.roomId).trim().toUpperCase();
    let room = await store.findRoomByRoomId(roomId);
    if (!room) {
      return res.status(404).json({ error: 'Room not found.' });
    }

    // Automatically register invited authenticated users joining via link
    let myRole = store.getUserRoleInRoom(room, req.user.id);
    if (!myRole) {
      room = await store.upsertRoomParticipant(roomId, req.user);
      myRole = store.getUserRoleInRoom(room, req.user.id);
    }

    const project =
      (await store.findProjectByRoomId(roomId)) ||
      (await store.createProject({ roomId, title: room.name, language: room.language }));

    const currentCode = await yjsManager.getCurrentCode(roomId);

    res.json({
      room: { ...room, myRole },
      project: { ...project, code: currentCode },
      iceServers: env.iceServers,
    });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/rooms/:roomId/language — update room programming language (owner/editor)
router.patch(
  '/:roomId/language',
  requireAuth,
  requireRoomAccess(['owner', 'editor']),
  async (req, res, next) => {
    try {
      const { language } = req.body || {};
      if (!SUPPORTED_LANGUAGES.includes(language)) {
        return res.status(400).json({ error: 'Unsupported language.' });
      }
      await store.updateRoom(req.room.roomId, { language });
      const project = await store.updateProject(req.room.roomId, { language });
      const io = req.app.get('io');
      if (io) {
        io.to(req.room.roomId).emit('room:language-changed', {
          language,
          changedBy: req.user.name,
        });
      }
      res.json({ language, project });
    } catch (err) {
      next(err);
    }
  }
);

// PATCH /api/rooms/:roomId/participants/:userId — owner changes participant role
router.patch(
  '/:roomId/participants/:userId',
  requireAuth,
  requireRoomAccess(['owner']),
  async (req, res, next) => {
    try {
      const { role } = req.body || {};
      if (!['editor', 'viewer'].includes(role)) {
        return res.status(400).json({ error: 'Role must be "editor" or "viewer".' });
      }
      const targetUserId = req.params.userId;
      if (String(targetUserId) === String(req.room.ownerId)) {
        return res.status(400).json({ error: 'Cannot change the room owner role.' });
      }
      const updated = await store.updateParticipantRole(req.room.roomId, targetUserId, role);
      const io = req.app.get('io');
      if (io) {
        io.to(req.room.roomId).emit('room:role-updated', {
          userId: targetUserId,
          role,
          participants: updated.participants,
        });
      }
      res.json({ room: updated });
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /api/rooms/:roomId/participants/:userId — owner removes participant
router.delete(
  '/:roomId/participants/:userId',
  requireAuth,
  requireRoomAccess(['owner']),
  async (req, res, next) => {
    try {
      const targetUserId = req.params.userId;
      if (String(targetUserId) === String(req.room.ownerId)) {
        return res.status(400).json({ error: 'Cannot remove the room owner.' });
      }
      const updated = await store.removeParticipant(req.room.roomId, targetUserId);
      const io = req.app.get('io');
      if (io) {
        io.to(req.room.roomId).emit('room:participant-removed', {
          userId: targetUserId,
          participants: updated.participants,
        });
      }
      res.json({ room: updated });
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /api/rooms/:roomId — owner deletes room
router.delete(
  '/:roomId',
  requireAuth,
  requireRoomAccess(['owner']),
  async (req, res, next) => {
    try {
      await store.deleteRoom(req.room.roomId);
      yjsManager.deleteRoomDoc(req.room.roomId);
      const io = req.app.get('io');
      if (io) {
        io.to(req.room.roomId).emit('room:deleted', { roomId: req.room.roomId });
      }
      res.json({ message: 'Room deleted.' });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
