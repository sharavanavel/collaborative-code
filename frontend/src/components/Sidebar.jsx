import React, { useState } from 'react';
import { Users, MessageSquare, Mic, History, Info, Copy } from 'lucide-react';
import ParticipantsPanel from './ParticipantsPanel';
import ChatPanel from './ChatPanel';
import VoicePanel from './VoicePanel';
import VersionsPanel from './VersionsPanel';

const TABS = [
  { id: 'participants', label: 'Team', icon: Users },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'voice', label: 'Voice', icon: Mic },
  { id: 'versions', label: 'History', icon: History },
  { id: 'info', label: 'Info', icon: Info },
];

export default function Sidebar({
  room,
  activeUsers,
  messages,
  versions,
  myRole,
  currentUserId,
  voice,
  onSendChat,
  onSaveSnapshot,
  onRestoreVersion,
  onRoleChange,
  onRemoveParticipant,
  onCopyInvite,
}) {
  const [activeTab, setActiveTab] = useState('participants');

  const canEdit = myRole === 'owner' || myRole === 'editor';

  return (
    <aside className="flex h-full w-full flex-col border-l border-[#3c3c3c] bg-[#252526]">
      {/* Tab bar */}
      <div className="flex h-9 shrink-0 items-center border-b border-[#3c3c3c] bg-[#2d2d30]">
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`relative flex h-full flex-1 flex-col items-center justify-center gap-0.5 text-[10px] transition ${
                active
                  ? 'border-b-2 border-[#007acc] bg-[#252526] text-white'
                  : 'text-[#9d9d9d] hover:bg-[#343437] hover:text-white'
              }`}
              title={label}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="leading-none">{label}</span>
              {id === 'voice' && voice.joined && (
                <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-emerald-400" />
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-hidden">
        {activeTab === 'participants' && (
          <ParticipantsPanel
            room={room}
            activeUsers={activeUsers}
            myRole={myRole}
            currentUserId={currentUserId}
            onRoleChange={onRoleChange}
            onRemoveParticipant={onRemoveParticipant}
          />
        )}
        {activeTab === 'chat' && (
          <ChatPanel messages={messages} currentUserId={currentUserId} onSend={onSendChat} />
        )}
        {activeTab === 'voice' && (
          <VoicePanel voice={voice} activeUsers={activeUsers} currentUserId={currentUserId} />
        )}
        {activeTab === 'versions' && (
          <VersionsPanel
            versions={versions}
            canEdit={canEdit}
            onSaveSnapshot={onSaveSnapshot}
            onRestore={onRestoreVersion}
          />
        )}
        {activeTab === 'info' && (
          <div className="p-3 space-y-3 text-xs">
            <div className="rounded-md border border-[#323234] bg-[#2a2a2d] p-3 space-y-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9d9d9d]">
                Room Details
              </div>
              <div className="text-sm font-semibold text-white">{room?.name}</div>
              {room?.description && <p className="text-[#b0b0b0]">{room.description}</p>}
              <div className="space-y-1 border-t border-[#363638] pt-2 text-[11px] text-[#9d9d9d]">
                <div className="flex justify-between">
                  <span>Room ID</span>
                  <span className="font-mono text-white">{room?.roomId}</span>
                </div>
                <div className="flex justify-between">
                  <span>Owner</span>
                  <span className="text-white">{room?.ownerName}</span>
                </div>
                <div className="flex justify-between">
                  <span>Your Role</span>
                  <span className="capitalize text-sky-300">{myRole}</span>
                </div>
                <div className="flex justify-between">
                  <span>Default Join Role</span>
                  <span className="capitalize text-white">{room?.defaultJoinRole || 'editor'}</span>
                </div>
              </div>
              <button
                onClick={onCopyInvite}
                className="mt-2 flex w-full items-center justify-center gap-1.5 rounded bg-[#007acc] py-1.5 text-xs font-medium text-white hover:bg-[#1f8ad2]"
              >
                <Copy className="h-3.5 w-3.5" /> Copy Invitation Link
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
