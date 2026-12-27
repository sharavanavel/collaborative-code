const store = require('../services/store');

function requireRoomAccess(allowedRoles = ['owner', 'editor', 'viewer']) {
  return async (req, res, next) => {
    try {
      const roomId = req.params.roomId || req.body?.roomId;
      if (!roomId) {
        return res.status(400).json({ error: 'Room ID is required.' });
      }
      const room = await store.findRoomByRoomId(roomId);
      if (!room) {
        return res.status(404).json({ error: 'Room not found.' });
      }
      const role = store.getUserRoleInRoom(room, req.user.id);
      if (!role || !allowedRoles.includes(role)) {
        return res.status(403).json({
          error: `Insufficient permissions. Required role: ${allowedRoles.join(' or ')}.`,
        });
      }
      req.room = room;
      req.roomRole = role;
      next();
    } catch (err) {
      next(err);
    }
  };
}

module.exports = { requireRoomAccess };
