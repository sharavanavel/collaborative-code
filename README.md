# CollaborativeCode

**An AI-Powered Real-Time Collaborative Code Editor with Voice Communication**

A VS Code-inspired web coding platform where multiple developers can join a shared room, edit code simultaneously with zero conflicts (Yjs CRDT + Monaco Editor), execute code in isolated environments (Judge0 API / local dev worker), talk via peer-to-peer WebRTC voice, chat in real time, manage versions and role permissions, and get beginner-friendly AI error explanations with interactive suggested fixes.

---

## Quick Start (Localhost)

### Option 1: One-Click Launcher (Windows)
Double-click **`start-dev.bat`** in the project root. It automatically installs dependencies (if needed) and starts:
- **Backend API & Socket.IO**: http://localhost:5000
- **Frontend (Vite + React)**: http://localhost:5173

### Option 2: Manual Commands
```bash
# 1. Install backend & frontend dependencies
npm install --prefix backend
npm install --prefix frontend

# 2. Start Backend (Terminal 1)
cd backend
npm start

# 3. Start Frontend (Terminal 2)
cd frontend
npm run dev
```
Open **http://localhost:5173** in your browser.

---

## Environment Variables (`backend/.env`)

Copy `backend/.env.example` to `backend/.env` (a ready-to-run local `.env` is already included):

| Variable | Description | Default / Behavior |
|---|---|---|
| `PORT` | Backend server port | `5000` |
| `CLIENT_URL` | Allowed frontend CORS origin | `http://localhost:5173` |
| `MONGO_URI` | MongoDB connection string | `mongodb://127.0.0.1:27017/collaborative_code` (auto-falls back to local persistent JSON store `backend/data/store.json` if MongoDB isn't running) |
| `JWT_SECRET` | Secret key for signing JWT tokens | **Change in production** |
| `EXECUTION_MODE` | `auto`, `judge0`, or `local-worker` | `auto` uses Judge0 if `JUDGE0_API_URL` is set, else isolated local subprocess for localhost dev |
| `JUDGE0_API_URL` | Judge0 base URL (e.g. `https://judge0-ce.p.rapidapi.com`) | Optional for localhost dev |
| `JUDGE0_API_KEY` | RapidAPI / Judge0 key | Optional for localhost dev |
| `OPENAI_API_KEY` | OpenAI-compatible API key for AI Error Explanation | Optional — falls back to built-in beginner-friendly diagnostic analyzer when blank |
| `OPENAI_BASE_URL` | OpenAI-compatible base URL | `https://api.openai.com/v1` |
| `OPENAI_MODEL` | Model name | `gpt-4o-mini` |
| `ICE_SERVERS` | JSON array of STUN/TURN servers for WebRTC | Google public STUN servers |

> **Security Note:** For production deployments, always set `EXECUTION_MODE=judge0`, configure a strong `JWT_SECRET`, enable HTTPS (required for WebRTC microphone on non-localhost origins), and add a TURN server in `ICE_SERVERS`.

---

## Core Modules Included

1. **Authentication** — Register, login, bcrypt password hashing, JWT verification for REST & WebSockets, logout.
2. **Coding Room Management** — Create rooms, unique `XXXX-XXXX` Room IDs, join by ID or invite link, owner controls, delete rooms.
3. **Collaborative Monaco Editor** — Python, JavaScript, C, C++, Java syntax highlighting, auto-indent, suggestions, line numbers, locally bundled Monaco workers (works offline!).
4. **Real-Time CRDT Sync** — Yjs + `y-monaco` + `y-protocols/awareness` over authenticated Socket.IO with live colored remote cursors & username tags.
5. **Code Execution** — Judge0 API integration (Python 71, C 50, C++ 54, Java 62, JS 63) + isolated temp-dir subprocess fallback for localhost testing with strict timeouts and scrubbed env vars.
6. **AI Error Explanation** — Separate AI Debug panel, `Explain Error` & `Suggest Fix`, error line highlighting in Monaco, step-by-step debugging, `Accept Fix` / `Reject` (never auto-modifies code), follow-up Q&A, rate limiting, and built-in fallback analyzer.
7. **WebRTC Voice Collaboration** — Join/leave room-isolated audio, mute/unmute, real-time speaking indicator (Web Audio API VAD), connection status, auto-disconnect on room exit. No audio is recorded.
8. **Room Chat** — Instant Socket.IO messaging with sender color, timestamps, and persisted history.
9. **Version History** — Manual & automatic snapshots, preview code, timestamps, one-click restore synced to all users via Yjs CRDT.
10. **Role-Based Access Control (RBAC)** — `owner`, `editor`, `viewer`. Enforced both in the UI (read-only Monaco) and on the backend (`yjs:update` and REST routes reject viewers).

---

## Testing Multi-User Collaboration on Localhost

1. Open **http://localhost:5173** in a normal browser window. Register as **Alice** and create a Python room.
2. Copy the **Invite** link from the top navbar.
3. Open an **Incognito / Private** window (or second browser) and paste the link. Register as **Bob**.
4. Type simultaneously in both windows — watch Yjs sync every keystroke with live remote cursors and zero conflicts!
5. Click **Run** on the starter Python code (`a = 10; b = 0; print(a / b)`) to see `ZeroDivisionError: division by zero`.
6. Click **Explain Error** to highlight line 6 in red, read the beginner-friendly explanation, and click **Accept Fix**.
7. Open the **Voice** tab in both windows, click **Join Voice**, and allow microphone access (use headphones to prevent echo).
8. Open the **Team** tab as Alice (owner) and switch Bob between **Editor** and **Viewer** to verify RBAC enforcement.

See [ARCHITECTURE.md](./ARCHITECTURE.md) for complete MongoDB schemas, REST API specs, Socket.IO events, WebRTC notes, and production deployment instructions.
