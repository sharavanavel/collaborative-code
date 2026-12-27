import React from 'react';
import { Link } from 'react-router-dom';
import {
  Code2,
  Play,
  Save,
  Share2,
  LogOut,
  Sparkles,
  Loader2,
  ArrowLeft,
  Shield,
  Mic,
  MicOff,
} from 'lucide-react';

const LANGUAGES = [
  { value: 'python', label: 'Python' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'c', label: 'C' },
  { value: 'cpp', label: 'C++' },
  { value: 'java', label: 'Java' },
];

export default function Navbar({
  room,
  language,
  onLanguageChange,
  onRun,
  running,
  onSave,
  saving,
  onCopyInvite,
  onToggleAiPanel,
  showAiPanel,
  myRole,
  onlineCount,
  voiceJoined,
  voiceMuted,
  onQuickVoiceToggle,
  user,
  onLogout,
  connected,
}) {
  const canEdit = myRole === 'owner' || myRole === 'editor';

  const roleColors = {
    owner: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    editor: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    viewer: 'bg-zinc-500/15 text-zinc-300 border-zinc-500/30',
  };

  return (
    <header className="flex h-12 shrink-0 items-center justify-between border-b border-[#3c3c3c] bg-[#2d2d30] px-3 select-none">
      {/* Left: Brand + Room */}
      <div className="flex min-w-0 items-center gap-2.5">
        <Link
          to="/"
          className="flex items-center gap-1.5 rounded px-2 py-1 text-xs text-[#c5c5c5] hover:bg-[#3e3e42] hover:text-white transition"
          title="Back to Dashboard"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <Code2 className="h-4 w-4 text-[#007acc]" />
          <span className="hidden font-semibold tracking-tight text-white sm:inline">
            CollaborativeCode
          </span>
        </Link>

        <span className="text-[#555]">/</span>

        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-xs font-medium text-white max-w-[160px]" title={room?.name}>
            {room?.name || 'Room'}
          </span>
          <span className="hidden rounded border border-[#454545] bg-[#1e1e1e] px-1.5 py-0.5 font-mono text-[10px] text-[#9d9d9d] md:inline">
            {room?.roomId}
          </span>
          <span
            className={`hidden items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium capitalize sm:inline-flex ${
              roleColors[myRole] || roleColors.viewer
            }`}
          >
            <Shield className="h-2.5 w-2.5" />
            {myRole || 'viewer'}
          </span>
          <span
            className={`h-2 w-2 rounded-full ${connected ? 'bg-emerald-400' : 'bg-red-400'}`}
            title={connected ? `Connected · ${onlineCount} online` : 'Reconnecting...'}
          />
        </div>
      </div>

      {/* Center: Language + Run + Save + AI */}
      <div className="flex items-center gap-2">
        <select
          value={language}
          onChange={(e) => onLanguageChange(e.target.value)}
          disabled={!canEdit}
          className="h-7 rounded border border-[#454545] bg-[#1e1e1e] px-2 text-xs text-[#d4d4d4] outline-none focus:border-[#007acc] disabled:opacity-50"
          title="Select programming language"
        >
          {LANGUAGES.map((l) => (
            <option key={l.value} value={l.value}>
              {l.label}
            </option>
          ))}
        </select>

        <button
          onClick={onRun}
          disabled={running}
          className="flex h-7 items-center gap-1.5 rounded bg-emerald-600 px-3 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-60 transition"
          title="Run Code (Ctrl+Enter)"
        >
          {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5 fill-current" />}
          <span>{running ? 'Running' : 'Run'}</span>
        </button>

        {canEdit && (
          <button
            onClick={onSave}
            disabled={saving}
            className="hidden h-7 items-center gap-1 rounded border border-[#454545] bg-[#383838] px-2.5 text-xs text-[#e0e0e0] hover:bg-[#444] disabled:opacity-60 transition sm:flex"
            title="Save version snapshot (Ctrl+S)"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? 'Saving' : 'Save'}</span>
          </button>
        )}

        <button
          onClick={onToggleAiPanel}
          className={`flex h-7 items-center gap-1.5 rounded border px-2.5 text-xs font-medium transition ${
            showAiPanel
              ? 'border-[#007acc] bg-[#007acc]/25 text-sky-200'
              : 'border-[#454545] bg-[#383838] text-[#e0e0e0] hover:bg-[#444]'
          }`}
          title="Toggle AI Error Explanation Panel"
        >
          <Sparkles className="h-3.5 w-3.5 text-sky-400" />
          <span className="hidden md:inline">AI Debug</span>
        </button>
      </div>

      {/* Right: Voice quick mute + Share + User */}
      <div className="flex items-center gap-2">
        {voiceJoined && (
          <button
            onClick={onQuickVoiceToggle}
            className={`flex h-7 items-center gap-1 rounded border px-2 text-xs transition ${
              voiceMuted
                ? 'border-red-500/40 bg-red-500/15 text-red-300'
                : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
            }`}
            title={voiceMuted ? 'Unmute microphone' : 'Mute microphone'}
          >
            {voiceMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
          </button>
        )}

        <button
          onClick={onCopyInvite}
          className="flex h-7 items-center gap-1 rounded bg-[#007acc] px-2.5 text-xs font-medium text-white hover:bg-[#1f8ad2] transition"
          title="Copy room invitation link"
        >
          <Share2 className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Invite</span>
        </button>

        <div className="hidden items-center gap-2 border-l border-[#454545] pl-2 lg:flex">
          <div
            className="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold text-white"
            style={{ backgroundColor: user?.avatarColor || '#007acc' }}
            title={user?.email}
          >
            {(user?.name || '?')[0].toUpperCase()}
          </div>
          <button
            onClick={onLogout}
            className="rounded p-1 text-[#9d9d9d] hover:bg-[#3e3e42] hover:text-white transition"
            title="Log out"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
}
