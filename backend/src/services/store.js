const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { isMongoConnected } = require('../config/db');
const User = require('../models/User');
const Room = require('../models/Room');
const Project = require('../models/Project');
const CodeVersion = require('../models/CodeVersion');
const ChatMessage = require('../models/ChatMessage');
const CollaborationSession = require('../models/CollaborationSession');

const DATA_DIR = path.resolve(__dirname, '../../data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

const EMPTY_DATA = {
  users: [],
  rooms: [],
  projects: [],
  codeVersions: [],
  chatMessages: [],
  collaborationSessions: [],
};

let memoryStore = null;

function genId() {
  return crypto.randomBytes(12).toString('hex');
}

function loadFileStore() {
  if (memoryStore) return memoryStore;
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      memoryStore = { ...EMPTY_DATA, ...JSON.parse(raw) };
    } else {
      memoryStore = JSON.parse(JSON.stringify(EMPTY_DATA));
      persistFileStore();
    }
  } catch (err) {
    console.warn('[store] Could not read local store, initializing empty:', err.message);
    memoryStore = JSON.parse(JSON.stringify(EMPTY_DATA));
  }
  return memoryStore;
}

let writeTimer = null;
function persistFileStore() {
  if (writeTimer) clearTimeout(writeTimer);
  writeTimer = setTimeout(() => {
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(STORE_PATH, JSON.stringify(memoryStore, null, 2), 'utf8');
    } catch (err) {
      console.error('[store] Failed to persist local JSON store:', err.message);
    }
  }, 150);
}

function normalizeUser(doc) {
  if (!doc) return null;
  const obj = doc.toObject ? doc.toObject() : doc;
  return {
    id: String(obj._id || obj.id),
    name: obj.name,
    email: obj.email,
    passwordHash: obj.passwordHash,
    avatarColor: obj.avatarColor || '#007ACC',
    createdAt: obj.createdAt,
  };
}

function publicUser(user) {
  if (!user) return null;
  const { passwordHash, ...rest } = user;
  return rest;
}

function normalizeDoc(doc) {
  if (!doc) return null;
  const obj = doc.toObject ? doc.toObject() : doc;
  return { ...obj, id: String(obj._id || obj.id) };
}

const STARTER_CODE = {
  python: `# Welcome to CollaborativeCode!
# Try running this code to test live execution & AI Error Explanation:

a = 10
b = 0
print(a / b)
`,
  javascript: `// Welcome to CollaborativeCode!
// Click "Run Code" to execute this JavaScript snippet.

function greet(name) {
  return \`Hello, \${name}! Welcome to real-time coding.\`;
}

console.log(greet("Team"));
`,
  c: `#include <stdio.h>

int main() {
    printf("Hello from CollaborativeCode (C)!\\n");
    return 0;
}
`,
  cpp: `#include <iostream>
using namespace std;

int main() {
    cout << "Hello from CollaborativeCode (C++)!" << endl;
    return 0;
}
`,
  java: `public class Main {
    public static void main(String[] args) {
        System.out.println("Hello from CollaborativeCode (Java)!");
    }
}
`,
};

const store = {
  STARTER_CODE,
  publicUser,

  backendMode() {
    return isMongoConnected() ? 'mongodb' : 'local-json';
  },

  // --- USERS ---
  async findUserByEmail(email) {
    const clean = String(email).toLowerCase().trim();
    if (isMongoConnected()) {
      const doc = await User.findOne({ email: clean });
      return normalizeUser(doc);
    }
    const db = loadFileStore();
    return normalizeUser(db.users.find((u) => u.email === clean) || null);
  },

  async findUserById(id) {
    if (!id) return null;
    if (isMongoConnected()) {
      try {
        const doc = await User.findById(id);
        return normalizeUser(doc);
      } catch {
        return null;
      }
    }
    const db = loadFileStore();
    return normalizeUser(db.users.find((u) => String(u.id) === String(id)) || null);
  },

  async createUser({ name, email, passwordHash, avatarColor }) {
    const cleanEmail = String(email).toLowerCase().trim();
    if (isMongoConnected()) {
      const doc = await User.create({ name, email: cleanEmail, passwordHash, avatarColor });
      return normalizeUser(doc);
    }
    const db = loadFileStore();
    const user = {
      id: genId(),
      name,
      email: cleanEmail,
      passwordHash,
      avatarColor: avatarColor || '#007ACC',
      createdAt: new Date().toISOString(),
    };
    db.users.push(user);
    persistFileStore();
    return normalizeUser(user);
  },

  // --- ROOMS ---
  async createRoom({ roomId, name, description, language, owner, defaultJoinRole = 'editor' }) {
    const participant = {
      userId: owner.id,
      name: owner.name,
      email: owner.email,
      role: 'owner',
      joinedAt: new Date().toISOString(),
    };
    if (isMongoConnected()) {
      const doc = await Room.create({
        roomId,
        name,
        description: description || '',
        language: language || 'python',
        ownerId: owner.id,
        ownerName: owner.name,
        defaultJoinRole,
        participants: [participant],
        isActive: true,
      });
      return normalizeDoc(doc);
    }
    const db = loadFileStore();
    const now = new Date().toISOString();
    const room = {
      id: genId(),
      roomId,
      name,
      description: description || '',
      language: language || 'python',
      ownerId: owner.id,
      ownerName: owner.name,
      defaultJoinRole,
      participants: [participant],
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    db.rooms.push(room);
    persistFileStore();
    return normalizeDoc(room);
  },

  async findRoomByRoomId(roomId) {
    if (isMongoConnected()) {
      const doc = await Room.findOne({ roomId });
      return normalizeDoc(doc);
    }
    const db = loadFileStore();
    return normalizeDoc(db.rooms.find((r) => r.roomId === roomId) || null);
  },

  async listRoomsForUser(userId) {
    if (isMongoConnected()) {
      const docs = await Room.find({
        $or: [{ ownerId: userId }, { 'participants.userId': userId }],
      })
        .sort({ updatedAt: -1 })
        .limit(50);
      return docs.map(normalizeDoc);
    }
    const db = loadFileStore();
    return db.rooms
      .filter(
        (r) =>
          String(r.ownerId) === String(userId) ||
          (r.participants || []).some((p) => String(p.userId) === String(userId))
      )
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
      .map(normalizeDoc);
  },

  async updateRoom(roomId, updates) {
    if (isMongoConnected()) {
      const doc = await Room.findOneAndUpdate(
        { roomId },
        { $set: updates },
        { new: true }
      );
      return normalizeDoc(doc);
    }
    const db = loadFileStore();
    const idx = db.rooms.findIndex((r) => r.roomId === roomId);
    if (idx === -1) return null;
    db.rooms[idx] = { ...db.rooms[idx], ...updates, updatedAt: new Date().toISOString() };
    persistFileStore();
    return normalizeDoc(db.rooms[idx]);
  },

  async deleteRoom(roomId) {
    if (isMongoConnected()) {
      await Room.deleteOne({ roomId });
      await Project.deleteOne({ roomId });
      await CodeVersion.deleteMany({ roomId });
      await ChatMessage.deleteMany({ roomId });
      await CollaborationSession.deleteMany({ roomId });
      return true;
    }
    const db = loadFileStore();
    db.rooms = db.rooms.filter((r) => r.roomId !== roomId);
    db.projects = db.projects.filter((p) => p.roomId !== roomId);
    db.codeVersions = db.codeVersions.filter((v) => v.roomId !== roomId);
    db.chatMessages = db.chatMessages.filter((m) => m.roomId !== roomId);
    db.collaborationSessions = db.collaborationSessions.filter((s) => s.roomId !== roomId);
    persistFileStore();
    return true;
  },

  async upsertRoomParticipant(roomId, user, requestedRole) {
    const room = await this.findRoomByRoomId(roomId);
    if (!room) return null;
    const participants = [...(room.participants || [])];
    const existing = participants.find((p) => String(p.userId) === String(user.id));
    if (existing) {
      existing.name = user.name;
      existing.email = user.email;
    } else {
      participants.push({
        userId: user.id,
        name: user.name,
        email: user.email,
        role:
          String(room.ownerId) === String(user.id)
            ? 'owner'
            : requestedRole || room.defaultJoinRole || 'editor',
        joinedAt: new Date().toISOString(),
      });
    }
    return this.updateRoom(roomId, { participants });
  },

  async updateParticipantRole(roomId, targetUserId, newRole) {
    const room = await this.findRoomByRoomId(roomId);
    if (!room) return null;
    const participants = (room.participants || []).map((p) => {
      if (String(p.userId) === String(targetUserId) && p.role !== 'owner') {
        return { ...p, role: newRole };
      }
      return p;
    });
    return this.updateRoom(roomId, { participants });
  },

  async removeParticipant(roomId, targetUserId) {
    const room = await this.findRoomByRoomId(roomId);
    if (!room) return null;
    const participants = (room.participants || []).filter(
      (p) => String(p.userId) !== String(targetUserId) || p.role === 'owner'
    );
    return this.updateRoom(roomId, { participants });
  },

  getUserRoleInRoom(room, userId) {
    if (!room || !userId) return null;
    if (String(room.ownerId) === String(userId)) return 'owner';
    const participant = (room.participants || []).find(
      (p) => String(p.userId) === String(userId)
    );
    return participant ? participant.role : null;
  },

  // --- PROJECTS ---
  async createProject({ roomId, title, language, code, lastEditedBy, lastEditedByName }) {
    const initialCode = code !== undefined ? code : STARTER_CODE[language] || STARTER_CODE.python;
    if (isMongoConnected()) {
      const doc = await Project.create({
        roomId,
        title,
        language: language || 'python',
        code: initialCode,
        stdin: '',
        lastEditedBy: lastEditedBy || null,
        lastEditedByName: lastEditedByName || null,
      });
      return normalizeDoc(doc);
    }
    const db = loadFileStore();
    const now = new Date().toISOString();
    const project = {
      id: genId(),
      roomId,
      title,
      language: language || 'python',
      code: initialCode,
      stdin: '',
      lastEditedBy: lastEditedBy || null,
      lastEditedByName: lastEditedByName || null,
      createdAt: now,
      updatedAt: now,
    };
    db.projects.push(project);
    persistFileStore();
    return normalizeDoc(project);
  },

  async findProjectByRoomId(roomId) {
    if (isMongoConnected()) {
      const doc = await Project.findOne({ roomId });
      return normalizeDoc(doc);
    }
    const db = loadFileStore();
    return normalizeDoc(db.projects.find((p) => p.roomId === roomId) || null);
  },

  async updateProject(roomId, updates) {
    if (isMongoConnected()) {
      const doc = await Project.findOneAndUpdate(
        { roomId },
        { $set: updates },
        { new: true, upsert: true }
      );
      return normalizeDoc(doc);
    }
    const db = loadFileStore();
    const idx = db.projects.findIndex((p) => p.roomId === roomId);
    if (idx === -1) {
      const now = new Date().toISOString();
      const created = { id: genId(), roomId, code: '', language: 'python', title: roomId, stdin: '', ...updates, createdAt: now, updatedAt: now };
      db.projects.push(created);
      persistFileStore();
      return normalizeDoc(created);
    }
    db.projects[idx] = { ...db.projects[idx], ...updates, updatedAt: new Date().toISOString() };
    persistFileStore();
    return normalizeDoc(db.projects[idx]);
  },

  // --- CODE VERSIONS ---
  async createVersion({ roomId, code, language, label, createdBy, createdByName, isAutoSave = false }) {
    const existing = await this.listVersions(roomId, 1);
    const versionNumber = existing.length ? existing[0].versionNumber + 1 : 1;
    if (isMongoConnected()) {
      const doc = await CodeVersion.create({
        roomId,
        versionNumber,
        label: label || (isAutoSave ? 'Auto-save' : `Version ${versionNumber}`),
        code,
        language,
        createdBy,
        createdByName,
        isAutoSave,
      });
      return normalizeDoc(doc);
    }
    const db = loadFileStore();
    const now = new Date().toISOString();
    const version = {
      id: genId(),
      roomId,
      versionNumber,
      label: label || (isAutoSave ? 'Auto-save' : `Version ${versionNumber}`),
      code,
      language,
      createdBy,
      createdByName,
      isAutoSave,
      createdAt: now,
      updatedAt: now,
    };
    db.codeVersions.push(version);
    persistFileStore();
    return normalizeDoc(version);
  },

  async listVersions(roomId, limit = 50) {
    if (isMongoConnected()) {
      const docs = await CodeVersion.find({ roomId }).sort({ createdAt: -1 }).limit(limit);
      return docs.map(normalizeDoc);
    }
    const db = loadFileStore();
    return db.codeVersions
      .filter((v) => v.roomId === roomId)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, limit)
      .map(normalizeDoc);
  },

  async findVersionById(roomId, versionId) {
    if (isMongoConnected()) {
      try {
        const doc = await CodeVersion.findOne({ _id: versionId, roomId });
        return normalizeDoc(doc);
      } catch {
        return null;
      }
    }
    const db = loadFileStore();
    return normalizeDoc(
      db.codeVersions.find((v) => v.roomId === roomId && String(v.id) === String(versionId)) || null
    );
  },

  // --- CHAT MESSAGES ---
  async createMessage({ roomId, senderId, senderName, senderColor, content, type = 'text' }) {
    if (isMongoConnected()) {
      const doc = await ChatMessage.create({
        roomId,
        senderId,
        senderName,
        senderColor: senderColor || '#007ACC',
        content,
        type,
      });
      return normalizeDoc(doc);
    }
    const db = loadFileStore();
    const now = new Date().toISOString();
    const msg = {
      id: genId(),
      roomId,
      senderId,
      senderName,
      senderColor: senderColor || '#007ACC',
      content,
      type,
      createdAt: now,
      updatedAt: now,
    };
    db.chatMessages.push(msg);
    persistFileStore();
    return normalizeDoc(msg);
  },

  async listMessages(roomId, limit = 150) {
    if (isMongoConnected()) {
      const docs = await ChatMessage.find({ roomId }).sort({ createdAt: 1 }).limit(limit);
      return docs.map(normalizeDoc);
    }
    const db = loadFileStore();
    return db.chatMessages
      .filter((m) => m.roomId === roomId)
      .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
      .slice(-limit)
      .map(normalizeDoc);
  },

  // --- COLLABORATION SESSIONS ---
  async createSession({ roomId, userId, userName, socketId, role }) {
    if (isMongoConnected()) {
      const doc = await CollaborationSession.create({
        roomId,
        userId,
        userName,
        socketId,
        role,
        joinedAt: new Date(),
        voiceJoined: false,
      });
      return normalizeDoc(doc);
    }
    const db = loadFileStore();
    const session = {
      id: genId(),
      roomId,
      userId,
      userName,
      socketId,
      role,
      joinedAt: new Date().toISOString(),
      leftAt: null,
      voiceJoined: false,
    };
    db.collaborationSessions.push(session);
    persistFileStore();
    return normalizeDoc(session);
  },

  async closeSessionBySocket(socketId) {
    if (isMongoConnected()) {
      await CollaborationSession.updateMany(
        { socketId, leftAt: null },
        { $set: { leftAt: new Date(), voiceJoined: false } }
      );
      return;
    }
    const db = loadFileStore();
    for (const s of db.collaborationSessions) {
      if (s.socketId === socketId && !s.leftAt) {
        s.leftAt = new Date().toISOString();
        s.voiceJoined = false;
      }
    }
    persistFileStore();
  },

  async updateSessionVoice(socketId, voiceJoined) {
    if (isMongoConnected()) {
      await CollaborationSession.updateMany(
        { socketId, leftAt: null },
        { $set: { voiceJoined } }
      );
      return;
    }
    const db = loadFileStore();
    for (const s of db.collaborationSessions) {
      if (s.socketId === socketId && !s.leftAt) {
        s.voiceJoined = voiceJoined;
      }
    }
    persistFileStore();
  },
};

module.exports = store;
