const store = require('../services/store');
const yjsManager = require('../services/yjsManager');
const { socketAuth } = require('../middleware/auth');

// Map<roomId, Map<socketId, { socketId, userId, name, email, avatarColor, role, voiceJoined, muted, speaking }>>
const roomPresence = new Map();

function getPresenceList(roomId) {
  const map = roomPresence.get(roomId);
  return map ? Array.from(map.values()) : [];
}

function getVoicePeers(roomId, excludeSocketId = null) {
  return getPresenceList(roomId).filter(
    (p) => p.voiceJoined && p.socketId !== excludeSocketId
  );
}

function initSockets(io) {
  io.use(socketAuth);

  io.on('connection', (socket) => {
    let activeRoomId = null;

    async function leaveCurrentRoom() {
      if (!activeRoomId) return;
      const roomId = activeRoomId;
      activeRoomId = null;

      const map = roomPresence.get(roomId);
      const userEntry = map?.get(socket.id);
      if (map) {
        map.delete(socket.id);
        if (map.size === 0) {
          await yjsManager.flushRoom(roomId);
          roomPresence.delete(roomId);
        }
      }

      socket.leave(roomId);
      await store.closeSessionBySocket(socket.id);

      // Notify WebRTC voice peers to close peer connection
      if (userEntry?.voiceJoined) {
        io.to(roomId).emit('voice:peer-left', {
          socketId: socket.id,
          userId: socket.user.id,
          name: socket.user.name,
        });
      }

      io.to(roomId).emit('presence:update', {
        roomId,
        users: getPresenceList(roomId),
      });

      io.to(roomId).emit('yjs:awareness-remove', { socketId: socket.id });
    }

    // --- ROOM JOIN ---
    socket.on('room:join', async ({ roomId }) => {
      try {
        if (!roomId) return;
        const cleanRoomId = String(roomId).trim().toUpperCase();
        const room = await store.findRoomByRoomId(cleanRoomId);
        if (!room) {
          socket.emit('room:error', { error: 'Room not found.' });
          return;
        }

        if (activeRoomId && activeRoomId !== cleanRoomId) {
          await leaveCurrentRoom();
        }

        const updatedRoom = await store.upsertRoomParticipant(cleanRoomId, socket.user);
        const role = store.getUserRoleInRoom(updatedRoom, socket.user.id) || 'viewer';

        activeRoomId = cleanRoomId;
        socket.join(cleanRoomId);

        if (!roomPresence.has(cleanRoomId)) {
          roomPresence.set(cleanRoomId, new Map());
        }
        roomPresence.get(cleanRoomId).set(socket.id, {
          socketId: socket.id,
          userId: socket.user.id,
          name: socket.user.name,
          email: socket.user.email,
          avatarColor: socket.user.avatarColor || '#3B82F6',
          role,
          voiceJoined: false,
          muted: false,
          speaking: false,
        });

        await store.createSession({
          roomId: cleanRoomId,
          userId: socket.user.id,
          userName: socket.user.name,
          socketId: socket.id,
          role,
        });

        // Send initial Yjs CRDT state to the joining client
        const stateUpdate = await yjsManager.getEncodedState(cleanRoomId);
        socket.emit('yjs:sync-state', {
          roomId: cleanRoomId,
          update: Array.from(stateUpdate),
        });

        // Send updated presence list to everyone in room
        io.to(cleanRoomId).emit('presence:update', {
          roomId: cleanRoomId,
          users: getPresenceList(cleanRoomId),
        });

        // Notify voice participants currently active in the room
        socket.emit('voice:peers', {
          peers: getVoicePeers(cleanRoomId, socket.id),
        });

        // Send recent chat history
        const messages = await store.listMessages(cleanRoomId, 100);
        socket.emit('chat:history', { messages });
      } catch (err) {
        console.error('[socket] room:join error:', err.message);
        socket.emit('room:error', { error: 'Failed to join room.' });
      }
    });

    socket.on('room:leave', async () => {
      await leaveCurrentRoom();
    });

    // --- YJS SYNC ON DEMAND (prevents race condition when Monaco mounts after room:join) ---
    socket.on('yjs:request-sync', async ({ roomId }) => {
      try {
        const cleanRoomId = String(roomId || activeRoomId || '').trim().toUpperCase();
        if (!cleanRoomId) return;
        const room = await store.findRoomByRoomId(cleanRoomId);
        if (!room || !store.getUserRoleInRoom(room, socket.user.id)) return;
        const stateUpdate = await yjsManager.getEncodedState(cleanRoomId);
        socket.emit('yjs:sync-state', {
          roomId: cleanRoomId,
          update: Array.from(stateUpdate),
        });
      } catch (err) {
        console.error('[socket] yjs:request-sync error:', err.message);
      }
    });

    // --- YJS CRDT SYNC (RBAC-enforced!) ---
    socket.on('yjs:update', async ({ roomId, update }) => {
      try {
        const cleanRoomId = String(roomId || activeRoomId || '').toUpperCase();
        if (!cleanRoomId || !update) return;
        const room = await store.findRoomByRoomId(cleanRoomId);
        const role = store.getUserRoleInRoom(room, socket.user.id);
        if (!role || role === 'viewer') {
          socket.emit('room:error', {
            error: 'Read-only access: viewers cannot edit code.',
          });
          return;
        }
        const binary = new Uint8Array(update);
        await yjsManager.applyRemoteUpdate(cleanRoomId, binary, {
          id: socket.user.id,
          name: socket.user.name,
        });
        socket.to(cleanRoomId).emit('yjs:update', {
          update: Array.from(binary),
          from: socket.id,
        });
      } catch (err) {
        console.error('[socket] yjs:update error:', err.message);
      }
    });

    // --- YJS AWARENESS (live remote cursors & selections) ---
    socket.on('yjs:awareness-update', ({ roomId, update }) => {
      const cleanRoomId = String(roomId || activeRoomId || '').toUpperCase();
      if (!cleanRoomId || !update) return;
      socket.to(cleanRoomId).emit('yjs:awareness-update', {
        update,
        socketId: socket.id,
      });
    });

    // --- ROOM CHAT ---
    socket.on('chat:send', async ({ roomId, content }) => {
      try {
        const cleanRoomId = String(roomId || activeRoomId || '').toUpperCase();
        const text = String(content || '').trim().slice(0, 2000);
        if (!cleanRoomId || !text) return;

        const room = await store.findRoomByRoomId(cleanRoomId);
        if (!room || !store.getUserRoleInRoom(room, socket.user.id)) return;

        const message = await store.createMessage({
          roomId: cleanRoomId,
          senderId: socket.user.id,
          senderName: socket.user.name,
          senderColor: socket.user.avatarColor || '#3B82F6',
          content: text,
          type: 'text',
        });

        io.to(cleanRoomId).emit('chat:message', { message });
      } catch (err) {
        console.error('[socket] chat:send error:', err.message);
      }
    });

    // --- WEBRTC VOICE SIGNALING (Room-restricted) ---
    socket.on('voice:join', async ({ roomId }) => {
      const cleanRoomId = String(roomId || activeRoomId || '').toUpperCase();
      if (!cleanRoomId || cleanRoomId !== activeRoomId) return;
      const map = roomPresence.get(cleanRoomId);
      const entry = map?.get(socket.id);
      if (!entry) return;

      entry.voiceJoined = true;
      entry.muted = false;
      entry.speaking = false;
      await store.updateSessionVoice(socket.id, true);

      // Tell the joining user about existing peers in voice
      socket.emit('voice:peers', {
        peers: getVoicePeers(cleanRoomId, socket.id),
      });

      // Notify others in the same room
      socket.to(cleanRoomId).emit('voice:peer-joined', {
        peer: entry,
      });

      io.to(cleanRoomId).emit('presence:update', {
        roomId: cleanRoomId,
        users: getPresenceList(cleanRoomId),
      });
    });

    socket.on('voice:leave', async ({ roomId }) => {
      const cleanRoomId = String(roomId || activeRoomId || '').toUpperCase();
      if (!cleanRoomId || cleanRoomId !== activeRoomId) return;
      const map = roomPresence.get(cleanRoomId);
      const entry = map?.get(socket.id);
      if (!entry) return;

      entry.voiceJoined = false;
      entry.muted = false;
      entry.speaking = false;
      await store.updateSessionVoice(socket.id, false);

      socket.to(cleanRoomId).emit('voice:peer-left', {
        socketId: socket.id,
        userId: socket.user.id,
        name: socket.user.name,
      });

      io.to(cleanRoomId).emit('presence:update', {
        roomId: cleanRoomId,
        users: getPresenceList(cleanRoomId),
      });
    });

    socket.on('voice:signal', ({ roomId, targetSocketId, signal }) => {
      const cleanRoomId = String(roomId || activeRoomId || '').toUpperCase();
      if (!cleanRoomId || cleanRoomId !== activeRoomId || !targetSocketId || !signal) return;
      const map = roomPresence.get(cleanRoomId);
      // Strict room isolation: only forward signaling to a socket in the exact same room
      if (!map || !map.has(targetSocketId) || !map.get(socket.id)?.voiceJoined) return;

      io.to(targetSocketId).emit('voice:signal', {
        fromSocketId: socket.id,
        fromUser: {
          userId: socket.user.id,
          name: socket.user.name,
          avatarColor: socket.user.avatarColor,
        },
        signal,
      });
    });

    socket.on('voice:state', ({ roomId, muted, speaking }) => {
      const cleanRoomId = String(roomId || activeRoomId || '').toUpperCase();
      if (!cleanRoomId || cleanRoomId !== activeRoomId) return;
      const map = roomPresence.get(cleanRoomId);
      const entry = map?.get(socket.id);
      if (!entry || !entry.voiceJoined) return;

      if (typeof muted === 'boolean') entry.muted = muted;
      if (typeof speaking === 'boolean') entry.speaking = muted ? false : speaking;

      io.to(cleanRoomId).emit('presence:update', {
        roomId: cleanRoomId,
        users: getPresenceList(cleanRoomId),
      });
    });

    socket.on('disconnect', async () => {
      await leaveCurrentRoom();
    });
  });
}

module.exports = { initSockets };
