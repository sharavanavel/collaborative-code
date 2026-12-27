import React from 'react';
import { Crown, Mic, MicOff, Trash2, Volume2 } from 'lucide-react';

export default function ParticipantsPanel({
  room,
  activeUsers,
  myRole,
  currentUserId,
  onRoleChange,
  onRemoveParticipant,
}) {
  const isOwner = myRole === 'owner';
  const activeById = new Map(activeUsers.map((u) => [String(u.userId), u]));
  const participants = room?.participants || [];

  return (
    <div className="flex h-full flex-col overflow-y-auto p-3 space-y-4 text-xs">
      {/* Online Now */}
      <section>
        <div className="mb-2 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#9d9d9d]">
          <span>Active Now</span>
          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-300">
            {activeUsers.length}
          </span>
        </div>

        <div className="space-y-1.5">
          {activeUsers.length === 0 ? (
            <p className="text-[#6e6e6e]">No active collaborators yet.</p>
          ) : (
            activeUsers.map((u) => (
              <div
                key={u.socketId}
                className={`flex items-center justify-between rounded-md border px-2.5 py-2 ${
                  u.speaking
                    ? 'border-emerald-500/60 bg-emerald-500/10'
                    : 'border-[#323234] bg-[#2a2a2d]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <div
                    className={`relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white ${
                      u.speaking ? 'speaking-indicator' : ''
                    }`}
                    style={{ backgroundColor: u.avatarColor || '#007acc' }}
                  >
                    {(u.name || '?')[0].toUpperCase()}
                    <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border border-[#2a2a2d] bg-emerald-400" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 truncate font-medium text-white">
                      <span className="truncate">{u.name}</span>
                      {String(u.userId) === String(currentUserId) && (
                        <span className="text-[9px] text-[#8e8e8e]">(you)</span>
                      )}
                      {u.role === 'owner' && <Crown className="h-3 w-3 shrink-0 text-amber-400" />}
                    </div>
                    <div className="text-[10px] capitalize text-[#9d9d9d]">{u.role}</div>
                  </div>
                </div>

                {u.voiceJoined && (
                  <div className="flex items-center gap-1" title={u.muted ? 'Muted' : 'In voice'}>
                    {u.muted ? (
                      <MicOff className="h-3.5 w-3.5 text-red-400" />
                    ) : u.speaking ? (
                      <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Mic className="h-3.5 w-3.5 text-sky-400" />
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      {/* All Room Members & RBAC */}
      <section className="border-t border-[#323234] pt-3">
        <div className="mb-2 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#9d9d9d]">
          <span>Room Members</span>
          <span>{participants.length}</span>
        </div>

        <div className="space-y-1.5">
          {participants.map((p) => {
            const online = activeById.has(String(p.userId));
            const isTargetOwner = p.role === 'owner';
            return (
              <div
                key={p.userId}
                className="flex items-center justify-between gap-2 rounded-md border border-[#323234] bg-[#222224] px-2.5 py-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        online ? 'bg-emerald-400' : 'bg-zinc-500'
                      }`}
                    />
                    <span className="truncate font-medium text-[#e0e0e0]">{p.name}</span>
                  </div>
                  <div className="truncate text-[10px] text-[#7e7e7e]">{p.email}</div>
                </div>

                {isOwner && !isTargetOwner ? (
                  <div className="flex items-center gap-1">
                    <select
                      value={p.role}
                      onChange={(e) => onRoleChange(p.userId, e.target.value)}
                      className="rounded border border-[#454545] bg-[#1e1e1e] px-1.5 py-0.5 text-[10px] text-[#d4d4d4] outline-none focus:border-[#007acc]"
                    >
                      <option value="editor">Editor</option>
                      <option value="viewer">Viewer</option>
                    </select>
                    <button
                      onClick={() => onRemoveParticipant(p.userId)}
                      className="rounded p-1 text-[#8e8e8e] hover:bg-red-500/20 hover:text-red-400"
                      title="Remove participant"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ) : (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] capitalize ${
                      isTargetOwner
                        ? 'bg-amber-500/15 text-amber-300'
                        : p.role === 'editor'
                        ? 'bg-sky-500/15 text-sky-300'
                        : 'bg-zinc-600/20 text-zinc-400'
                    }`}
                  >
                    {p.role}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
