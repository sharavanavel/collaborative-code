# CollaborativeCode — Architecture & API Documentation

## 1. Folder Structure
```text
collaborative-code/
├── backend/
│   ├── .env.example
│   ├── package.json
│   └── src/
│       ├── config/         (env.js, db.js)
│       ├── middleware/     (auth.js, rbac.js, rateLimiter.js)
│       ├── models/         (User, Room, Project, CodeVersion, ChatMessage, CollaborationSession)
│       ├── routes/         (auth, rooms, execution, ai, versions, chat)
│       ├── services/       (store.js, executionService.js, aiService.js, yjsManager.js)
│       ├── sockets/        (socketHandler.js)
│       └── server.js
├── frontend/
│   ├── index.html
│   ├── package.json
│   ├── tailwind.config.js
│   ├── vite.config.js
│   └── src/
│       ├── components/     (Navbar, CodeEditorPanel, OutputPanel, AiDebugPanel, Sidebar,
│       │                    ParticipantsPanel, ChatPanel, VoicePanel, VersionsPanel, Toast)
│       ├── context/        (AuthContext.jsx)
│       ├── hooks/          (useVoiceChat.js)
│       ├── pages/          (AuthPage, DashboardPage, WorkspacePage)
│       └── services/       (api.js, socket.js)
├── scripts/start-all.js
├── start-dev.bat
├── start-dev.sh
└── README.md
```

## 2. MongoDB Collections (Mongoose Schemas)

1. **`users`**: `name`, `email` (unique), `passwordHash`, `avatarColor`, `timestamps`
2. **`rooms`**: `roomId` (unique), `name`, `description`, `language`, `ownerId`, `ownerName`, `defaultJoinRole`, `participants[]` (`userId`, `name`, `email`, `role`, `joinedAt`), `isActive`, `timestamps`
3. **`projects`**: `roomId` (unique), `title`, `language`, `code`, `stdin`, `lastEditedBy`, `lastEditedByName`, `timestamps`
4. **`codeversions`**: `roomId`, `versionNumber`, `label`, `code`, `language`, `createdBy`, `createdByName`, `isAutoSave`, `timestamps`
5. **`chatmessages`**: `roomId`, `senderId`, `senderName`, `senderColor`, `content`, `type`, `timestamps`
6. **`collaborationsessions`**: `roomId`, `userId`, `userName`, `socketId`, `role`, `joinedAt`, `leftAt`, `voiceJoined`, `timestamps`

## 3. REST API Endpoints

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | Server, DB, execution, and AI engine status |
| `POST` | `/api/auth/register` | Public | Register a new user, returns `{ token, user }` |
| `POST` | `/api/auth/login` | Public | Authenticate user, returns `{ token, user }` |
| `GET` | `/api/auth/me` | JWT | Fetch authenticated user profile |
| `POST` | `/api/auth/logout` | Public | Acknowledge logout |
| `GET` | `/api/rooms` | JWT | List rooms owned or joined by user |
| `POST` | `/api/rooms` | JWT | Create room, initial project, and v1 snapshot |
| `POST` | `/api/rooms/:roomId/join` | JWT | Join a room by Room ID |
| `GET` | `/api/rooms/:roomId` | JWT | Get room, current Yjs code, and WebRTC `iceServers` |
| `PATCH` | `/api/rooms/:roomId/language` | Owner/Editor | Change active programming language |
| `PATCH` | `/api/rooms/:roomId/participants/:userId` | Owner | Update participant role (`editor` / `viewer`) |
| `DELETE` | `/api/rooms/:roomId/participants/:userId` | Owner | Remove participant from room |
| `DELETE` | `/api/rooms/:roomId` | Owner | Delete room and all related records |
| `POST` | `/api/execute` | JWT | Execute code (rate-limited) via Judge0 or local worker |
| `GET` | `/api/execute/status` | JWT | Active execution provider and languages |
| `POST` | `/api/ai/explain` | JWT | AI error explanation JSON (rate-limited) |
| `POST` | `/api/ai/followup` | JWT | AI follow-up Q&A on current error (rate-limited) |
| `GET` | `/api/rooms/:roomId/versions` | Member | List version snapshots |
| `POST` | `/api/rooms/:roomId/versions` | Owner/Editor | Save manual version snapshot |
| `POST` | `/api/rooms/:roomId/versions/:versionId/restore` | Owner/Editor | Restore snapshot and sync to room via Yjs |
| `GET` | `/api/rooms/:roomId/messages` | Member | Fetch chat history |

## 4. Socket.IO Events

Authenticated during handshake via `auth: { token }`.

| Direction | Event | Payload | Purpose |
|---|---|---|---|
| C -> S | `room:join` | `{ roomId }` | Join room, register presence, trigger Yjs sync |
| C -> S | `room:leave` | — | Leave room and tear down voice |
| S -> C | `presence:update` | `{ roomId, users[] }` | Updated active users, roles, voice & speaking state |
| S -> C | `yjs:sync-state` | `{ roomId, update }` | Full initial Yjs CRDT document state |
| C <-> S | `yjs:update` | `{ roomId, update }` | Incremental CRDT edit (server rejects `viewer` writes!) |
| C <-> S | `yjs:awareness-update` | `{ roomId, update }` | Live cursor & selection awareness |
| C -> S | `chat:send` | `{ roomId, content }` | Send persistent room chat message |
| S -> C | `chat:message` | `{ message }` | Broadcast new chat message |
| C -> S | `voice:join` / `voice:leave` | `{ roomId }` | Enter/exit room voice session |
| S -> C | `voice:peers` / `voice:peer-left` | `{ peers }` / `{ socketId }` | Manage peer connections |
| C <-> S | `voice:signal` | `{ roomId, targetSocketId, signal }` | WebRTC SDP Offer/Answer/ICE relay (room-isolated) |
| C -> S | `voice:state` | `{ roomId, muted, speaking }` | Broadcast mute/speaking status |
| S -> C | `room:role-updated` | `{ userId, role, participants }` | Live RBAC update |
| S -> C | `version:created` | `{ version }` | Notify room of saved/restored snapshot |

## 5. WebRTC Scaling Architecture
For small groups (2–6 users), peer-to-peer mesh works with low latency using the STUN/TURN servers configured in `ICE_SERVERS`. For larger classrooms/teams (6+ concurrent speakers), replace mesh signaling in `useVoiceChat.js` and `socketHandler.js` with an SFU such as **LiveKit** or **mediasoup**.

## 6. Deployment Guide
1. **Database**: Provision MongoDB Atlas and set `MONGO_URI`.
2. **Code Execution**: Host self-hosted Judge0 (Docker) or subscribe to Judge0 CE on RapidAPI. Set `EXECUTION_MODE=judge0`, `JUDGE0_API_URL`, and `JUDGE0_API_KEY`.
3. **AI Provider**: Set `OPENAI_API_KEY`, `OPENAI_BASE_URL`, and `OPENAI_MODEL` (supports OpenAI, Groq, Gemini OpenAI-compat, Azure, Ollama).
4. **Backend**: Deploy `backend/` on Render, Railway, Fly.io, or Docker with HTTPS and sticky WebSockets. Set `CLIENT_URL` to your frontend domain and a strong `JWT_SECRET`.
5. **Frontend**: Run `npm run build` in `frontend/` and deploy `dist/` to Vercel/Netlify. Set `VITE_API_URL` and `VITE_SOCKET_URL` to your backend HTTPS URL.
