const Y = require('yjs');
const store = require('./store');

// Map<roomId, { doc: Y.Doc, text: Y.Text, saveTimer: NodeJS.Timeout|null, lastEditor: {id,name}|null }>
const rooms = new Map();
// Deduplicate concurrent room loads so every user ALWAYS gets the exact same Y.Doc clientID
const pendingRooms = new Map();

async function getOrCreateDoc(roomId) {
  if (rooms.has(roomId)) {
    return rooms.get(roomId);
  }
  if (pendingRooms.has(roomId)) {
    return pendingRooms.get(roomId);
  }

  const loadPromise = (async () => {
    const project = await store.findProjectByRoomId(roomId);
    const initialCode = project ? project.code : store.STARTER_CODE.python;

    const doc = new Y.Doc();
    const text = doc.getText('monaco');
    if (initialCode) {
      text.insert(0, initialCode);
    }

    const entry = { doc, text, saveTimer: null, lastEditor: null, dirty: false };
    rooms.set(roomId, entry);
    return entry;
  })().finally(() => {
    pendingRooms.delete(roomId);
  });

  pendingRooms.set(roomId, loadPromise);
  return loadPromise;
}

async function getEncodedState(roomId) {
  const entry = await getOrCreateDoc(roomId);
  return Y.encodeStateAsUpdate(entry.doc);
}

async function applyRemoteUpdate(roomId, update, editorMeta) {
  const entry = await getOrCreateDoc(roomId);
  Y.applyUpdate(entry.doc, update instanceof Uint8Array ? update : new Uint8Array(update), 'remote');
  entry.dirty = true;
  if (editorMeta) entry.lastEditor = editorMeta;
  scheduleSave(roomId, entry);
}

function scheduleSave(roomId, entry) {
  if (entry.saveTimer) clearTimeout(entry.saveTimer);
  entry.saveTimer = setTimeout(async () => {
    await flushRoom(roomId);
  }, 1500);
}

async function flushRoom(roomId) {
  const entry = rooms.get(roomId);
  if (!entry || !entry.dirty) return;
  try {
    const code = entry.text.toString();
    await store.updateProject(roomId, {
      code,
      lastEditedBy: entry.lastEditor?.id || null,
      lastEditedByName: entry.lastEditor?.name || null,
    });
    entry.dirty = false;
  } catch (err) {
    console.error(`[yjs] Failed to persist room ${roomId}:`, err.message);
  }
}

async function replaceRoomCode(roomId, newCode, editorMeta) {
  const entry = await getOrCreateDoc(roomId);
  let capturedUpdate = null;
  const capture = (update) => {
    capturedUpdate = update;
  };
  entry.doc.once('update', capture);
  entry.doc.transact(() => {
    entry.text.delete(0, entry.text.length);
    if (newCode) entry.text.insert(0, newCode);
  }, 'server-replace');
  entry.doc.off('update', capture);

  entry.dirty = true;
  if (editorMeta) entry.lastEditor = editorMeta;
  await flushRoom(roomId);
  return capturedUpdate || Y.encodeStateAsUpdate(entry.doc);
}

async function getCurrentCode(roomId) {
  const entry = await getOrCreateDoc(roomId);
  return entry.text.toString();
}

function deleteRoomDoc(roomId) {
  pendingRooms.delete(roomId);
  const entry = rooms.get(roomId);
  if (!entry) return;
  if (entry.saveTimer) clearTimeout(entry.saveTimer);
  entry.doc.destroy();
  rooms.delete(roomId);
}

module.exports = {
  getOrCreateDoc,
  getEncodedState,
  applyRemoteUpdate,
  flushRoom,
  replaceRoomCode,
  getCurrentCode,
  deleteRoomDoc,
};
