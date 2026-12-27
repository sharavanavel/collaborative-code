const API_BASE = import.meta.env.VITE_API_URL || '';

export function getStoredToken() {
  return localStorage.getItem('cc_token') || '';
}

export function setStoredToken(token) {
  if (token) localStorage.setItem('cc_token', token);
  else localStorage.removeItem('cc_token');
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  // System health
  health: () => request('/api/health'),

  // Auth
  register: (payload) =>
    request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload) =>
    request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  me: () => request('/api/auth/me'),
  logout: () => request('/api/auth/logout', { method: 'POST' }),

  // Rooms
  listRooms: () => request('/api/rooms'),
  createRoom: (payload) =>
    request('/api/rooms', { method: 'POST', body: JSON.stringify(payload) }),
  joinRoom: (roomId) =>
    request(`/api/rooms/${encodeURIComponent(roomId)}/join`, { method: 'POST' }),
  getRoom: (roomId) => request(`/api/rooms/${encodeURIComponent(roomId)}`),
  updateLanguage: (roomId, language) =>
    request(`/api/rooms/${encodeURIComponent(roomId)}/language`, {
      method: 'PATCH',
      body: JSON.stringify({ language }),
    }),
  updateParticipantRole: (roomId, userId, role) =>
    request(`/api/rooms/${encodeURIComponent(roomId)}/participants/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),
  removeParticipant: (roomId, userId) =>
    request(`/api/rooms/${encodeURIComponent(roomId)}/participants/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
    }),
  deleteRoom: (roomId) =>
    request(`/api/rooms/${encodeURIComponent(roomId)}`, { method: 'DELETE' }),

  // Execution
  executeCode: (payload) =>
    request('/api/execute', { method: 'POST', body: JSON.stringify(payload) }),

  // AI Error Explanation
  explainError: (payload) =>
    request('/api/ai/explain', { method: 'POST', body: JSON.stringify(payload) }),
  askFollowUp: (payload) =>
    request('/api/ai/followup', { method: 'POST', body: JSON.stringify(payload) }),

  // Version History
  listVersions: (roomId) =>
    request(`/api/rooms/${encodeURIComponent(roomId)}/versions`),
  saveVersion: (roomId, payload) =>
    request(`/api/rooms/${encodeURIComponent(roomId)}/versions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  restoreVersion: (roomId, versionId) =>
    request(`/api/rooms/${encodeURIComponent(roomId)}/versions/${encodeURIComponent(versionId)}/restore`, {
      method: 'POST',
    }),

  // Chat
  listMessages: (roomId) =>
    request(`/api/rooms/${encodeURIComponent(roomId)}/messages`),
};
