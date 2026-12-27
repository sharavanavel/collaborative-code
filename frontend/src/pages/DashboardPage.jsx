import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Code2,
  Plus,
  LogIn,
  LogOut,
  Users,
  Trash2,
  ArrowRight,
  Clock,
  Database,
  Cpu,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import Toast from '../components/Toast';

export default function DashboardPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [health, setHealth] = useState(null);
  const [toast, setToast] = useState(null);

  // Create room form
  const [showCreate, setShowCreate] = useState(false);
  const [roomName, setRoomName] = useState('');
  const [roomDesc, setRoomDesc] = useState('');
  const [language, setLanguage] = useState('python');
  const [defaultJoinRole, setDefaultJoinRole] = useState('editor');
  const [creating, setCreating] = useState(false);

  // Join room form
  const [joinId, setJoinId] = useState('');
  const [joining, setJoining] = useState(false);

  const showToast = (message, type = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    Promise.all([api.listRooms(), api.health().catch(() => null)])
      .then(([roomsRes, healthRes]) => {
        setRooms(roomsRes.rooms || []);
        setHealth(healthRes);
      })
      .catch((err) => showToast(err.message, 'error'))
      .finally(() => setLoading(false));
  }, []);

  const handleCreateRoom = async (e) => {
    e.preventDefault();
    if (!roomName.trim()) return;
    setCreating(true);
    try {
      const res = await api.createRoom({
        name: roomName.trim(),
        description: roomDesc.trim(),
        language,
        defaultJoinRole,
      });
      navigate(`/room/${res.room.roomId}`);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleJoinRoom = async (e) => {
    e.preventDefault();
    const cleaned = joinId.trim().toUpperCase();
    if (!cleaned) return;
    setJoining(true);
    try {
      const res = await api.joinRoom(cleaned);
      navigate(`/room/${res.room.roomId}`);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setJoining(false);
    }
  };

  const handleDeleteRoom = async (e, roomId) => {
    e.stopPropagation();
    if (!window.confirm(`Delete room ${roomId}? This cannot be undone.`)) return;
    try {
      await api.deleteRoom(roomId);
      setRooms((prev) => prev.filter((r) => r.roomId !== roomId));
      showToast('Room deleted.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="flex h-screen flex-col overflow-y-auto bg-[#1a1a1c] text-[#d4d4d4]">
      {/* Top Navbar */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-[#323236] bg-[#252526] px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#007acc]">
            <Code2 className="h-4.5 w-4.5 text-white" />
          </div>
          <span className="font-semibold tracking-tight text-white">CollaborativeCode</span>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2.5 text-xs">
            <div
              className="flex h-7 w-7 items-center justify-center rounded-full font-semibold text-white"
              style={{ backgroundColor: user?.avatarColor || '#007acc' }}
            >
              {(user?.name || '?')[0].toUpperCase()}
            </div>
            <div className="hidden sm:block">
              <div className="font-medium text-white">{user?.name}</div>
              <div className="text-[10px] text-[#9d9d9d]">{user?.email}</div>
            </div>
          </div>
          <button
            onClick={logout}
            className="flex items-center gap-1.5 rounded-md border border-[#3c3c40] bg-[#2d2d30] px-3 py-1.5 text-xs text-[#e0e0e0] hover:bg-[#3e3e42]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 p-6 space-y-8">
        {/* Welcome & System Status */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-2xl font-bold text-white">Welcome back, {user?.name}</h1>
            <p className="mt-1 text-sm text-[#9d9d9d]">
              Create a new coding room or join teammates using a Room ID.
            </p>
          </div>
          {health && (
            <div className="flex flex-wrap items-center gap-2 text-[10px]">
              <span className="inline-flex items-center gap-1 rounded-full border border-[#3c3c40] bg-[#252526] px-2.5 py-1 text-[#b5b5b5]">
                <Database className="h-3 w-3 text-emerald-400" />
                DB: {health.database === 'mongodb' ? 'MongoDB' : 'Local Store'}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#3c3c40] bg-[#252526] px-2.5 py-1 text-[#b5b5b5]">
                <Cpu className="h-3 w-3 text-sky-400" />
                Exec: {health.executionProvider === 'judge0' ? 'Judge0' : 'Local Sandbox'}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#3c3c40] bg-[#252526] px-2.5 py-1 text-[#b5b5b5]">
                <Sparkles className="h-3 w-3 text-purple-400" />
                AI: {health.aiProvider === 'llm' ? 'LLM API' : 'Built-in'}
              </span>
            </div>
          )}
        </div>

        {/* Action Cards */}
        <div className="grid gap-4 md:grid-cols-2">
          {/* Create Room */}
          <div className="rounded-xl border border-[#323236] bg-[#222225] p-5 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-semibold text-white">Create Coding Room</h2>
                <p className="mt-0.5 text-xs text-[#9d9d9d]">
                  Start a shared workspace with Monaco Editor, AI debug, and voice.
                </p>
              </div>
              <button
                onClick={() => setShowCreate((v) => !v)}
                className="flex items-center gap-1.5 rounded-md bg-[#007acc] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1f8ad2]"
              >
                <Plus className="h-3.5 w-3.5" />
                {showCreate ? 'Close' : 'New Room'}
              </button>
            </div>

            {showCreate && (
              <form onSubmit={handleCreateRoom} className="space-y-3 border-t border-[#323236] pt-4">
                <input
                  type="text"
                  required
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  placeholder="Room title (e.g., DSA Interview Prep)"
                  className="h-9 w-full rounded-md border border-[#3c3c40] bg-[#1a1a1c] px-3 text-xs text-white outline-none focus:border-[#007acc]"
                />
                <input
                  type="text"
                  value={roomDesc}
                  onChange={(e) => setRoomDesc(e.target.value)}
                  placeholder="Short description (optional)"
                  className="h-9 w-full rounded-md border border-[#3c3c40] bg-[#1a1a1c] px-3 text-xs text-white outline-none focus:border-[#007acc]"
                />
                <div className="grid grid-cols-2 gap-2.5">
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="h-9 rounded-md border border-[#3c3c40] bg-[#1a1a1c] px-2.5 text-xs text-white outline-none focus:border-[#007acc]"
                  >
                    <option value="python">Python</option>
                    <option value="javascript">JavaScript</option>
                    <option value="c">C</option>
                    <option value="cpp">C++</option>
                    <option value="java">Java</option>
                  </select>
                  <select
                    value={defaultJoinRole}
                    onChange={(e) => setDefaultJoinRole(e.target.value)}
                    className="h-9 rounded-md border border-[#3c3c40] bg-[#1a1a1c] px-2.5 text-xs text-white outline-none focus:border-[#007acc]"
                  >
                    <option value="editor">Invitees: Editor</option>
                    <option value="viewer">Invitees: Viewer</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={creating}
                  className="flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
                >
                  {creating ? 'Creating...' : 'Create & Enter Room'}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </form>
            )}
          </div>

          {/* Join Existing Room */}
          <div className="rounded-xl border border-[#323236] bg-[#222225] p-5 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-white">Join Existing Room</h2>
              <p className="mt-0.5 text-xs text-[#9d9d9d]">
                Enter an 8-character Room ID shared by your teammate.
              </p>
            </div>
            <form onSubmit={handleJoinRoom} className="flex gap-2">
              <input
                type="text"
                required
                value={joinId}
                onChange={(e) => setJoinId(e.target.value.toUpperCase())}
                placeholder="e.g. A1B2-C3D4"
                className="h-9 flex-1 rounded-md border border-[#3c3c40] bg-[#1a1a1c] px-3 font-mono text-xs text-white uppercase tracking-wider outline-none focus:border-[#007acc]"
              />
              <button
                type="submit"
                disabled={joining}
                className="flex h-9 items-center gap-1.5 rounded-md bg-[#007acc] px-4 text-xs font-semibold text-white hover:bg-[#1f8ad2] disabled:opacity-60"
              >
                <LogIn className="h-3.5 w-3.5" />
                {joining ? 'Joining...' : 'Join'}
              </button>
            </form>
          </div>
        </div>

        {/* Rooms List */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[#9d9d9d]">
            Your Coding Rooms ({rooms.length})
          </h2>

          {loading ? (
            <div className="rounded-xl border border-[#323236] bg-[#222225] p-8 text-center text-xs text-[#8e8e8e]">
              Loading your rooms...
            </div>
          ) : rooms.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#3c3c40] bg-[#202023] p-10 text-center space-y-2">
              <Code2 className="mx-auto h-8 w-8 text-[#555]" />
              <div className="text-sm font-medium text-white">No rooms yet</div>
              <p className="text-xs text-[#8e8e8e]">
                Click <strong>New Room</strong> above to start your first collaborative session.
              </p>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {rooms.map((room) => (
                <div
                  key={room.roomId}
                  onClick={() => navigate(`/room/${room.roomId}`)}
                  className="group cursor-pointer rounded-xl border border-[#323236] bg-[#222225] p-4 transition hover:border-[#007acc] hover:bg-[#26262a] space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate font-semibold text-white group-hover:text-sky-300">
                        {room.name}
                      </h3>
                      <div className="mt-0.5 font-mono text-[10px] text-[#8e8e8e]">
                        {room.roomId}
                      </div>
                    </div>
                    <span className="shrink-0 rounded border border-[#3c3c40] bg-[#1a1a1c] px-1.5 py-0.5 text-[10px] uppercase text-[#bbb]">
                      {room.language}
                    </span>
                  </div>

                  {room.description && (
                    <p className="line-clamp-2 text-xs text-[#9d9d9d]">{room.description}</p>
                  )}

                  <div className="flex items-center justify-between border-t border-[#323236] pt-2.5 text-[11px] text-[#8e8e8e]">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3 w-3" /> {room.participants?.length || 1}
                      </span>
                      <span className="capitalize text-sky-300/90">{room.myRole}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-[10px]">
                        <Clock className="h-3 w-3" />
                        {new Date(room.lastEditedAt || room.updatedAt).toLocaleDateString()}
                      </span>
                      {room.myRole === 'owner' && (
                        <button
                          onClick={(e) => handleDeleteRoom(e, room.roomId)}
                          className="rounded p-1 text-[#777] hover:bg-red-500/20 hover:text-red-400"
                          title="Delete room"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
