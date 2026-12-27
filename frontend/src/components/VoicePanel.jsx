import React from 'react';
import {
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Volume2,
  Radio,
  AlertCircle,
  ShieldCheck,
} from 'lucide-react';

export default function VoicePanel({ voice, activeUsers, currentUserId }) {
  const voiceUsers = activeUsers.filter((u) => u.voiceJoined);

  const statusMeta = {
    disconnected: { label: 'Disconnected', color: 'text-zinc-400', dot: 'bg-zinc-500' },
    connecting: { label: 'Connecting...', color: 'text-amber-300', dot: 'bg-amber-400 animate-pulse' },
    connected: { label: 'Connected (WebRTC Audio)', color: 'text-emerald-300', dot: 'bg-emerald-400' },
    error: { label: 'Connection Error', color: 'text-red-300', dot: 'bg-red-400' },
  };
  const meta = statusMeta[voice.status] || statusMeta.disconnected;

  return (
    <div className="flex h-full flex-col overflow-y-auto p-3 space-y-4 text-xs">
      {/* Connection Status Card */}
      <div className="rounded-md border border-[#323234] bg-[#2a2a2d] p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-white">
            <Radio className="h-3.5 w-3.5 text-sky-400" />
            <span>Room Voice Channel</span>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[10px]">
            <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
            <span className={meta.color}>{meta.label}</span>
          </span>
        </div>

        <p className="text-[11px] leading-relaxed text-[#9d9d9d]">
          Peer-to-peer WebRTC voice audio restricted to members inside this coding room. No call audio is recorded or stored.
        </p>

        {voice.error && (
          <div className="flex items-start gap-2 rounded border border-red-500/40 bg-red-500/10 p-2 text-[11px] text-red-200">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
            <span>{voice.error}</span>
          </div>
        )}

        <div className="flex gap-2">
          {!voice.joined ? (
            <button
              onClick={voice.joinVoice}
              disabled={voice.status === 'connecting'}
              className="flex flex-1 items-center justify-center gap-1.5 rounded bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50 transition"
            >
              <PhoneCall className="h-3.5 w-3.5" />
              {voice.status === 'connecting' ? 'Joining...' : 'Join Voice'}
            </button>
          ) : (
            <>
              <button
                onClick={voice.toggleMute}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded border px-3 py-2 text-xs font-medium transition ${
                  voice.muted
                    ? 'border-red-500/40 bg-red-500/20 text-red-200 hover:bg-red-500/30'
                    : 'border-[#454545] bg-[#383838] text-white hover:bg-[#444]'
                }`}
              >
                {voice.muted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                {voice.muted ? 'Unmute' : 'Mute'}
              </button>
              <button
                onClick={voice.leaveVoice}
                className="flex items-center justify-center gap-1.5 rounded bg-red-600 px-3 py-2 text-xs font-medium text-white hover:bg-red-500 transition"
              >
                <PhoneOff className="h-3.5 w-3.5" />
                Leave
              </button>
            </>
          )}
        </div>
      </div>

      {/* Active Speakers */}
      <section>
        <div className="mb-2 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#9d9d9d]">
          <span>In Voice Session</span>
          <span>{voiceUsers.length}</span>
        </div>

        {voiceUsers.length === 0 ? (
          <div className="rounded-md border border-dashed border-[#3c3c3c] p-4 text-center text-[#7e7e7e]">
            No one is in voice right now. Click <strong>Join Voice</strong> to start talking.
          </div>
        ) : (
          <div className="space-y-1.5">
            {voiceUsers.map((u) => {
              const isSelf = String(u.userId) === String(currentUserId);
              const isSpeaking = isSelf ? voice.speaking && !voice.muted : u.speaking;
              const isMuted = isSelf ? voice.muted : u.muted;

              return (
                <div
                  key={u.socketId}
                  className={`flex items-center justify-between rounded-md border px-2.5 py-2 transition ${
                    isSpeaking
                      ? 'border-emerald-500/70 bg-emerald-500/15'
                      : 'border-[#323234] bg-[#242426]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <div
                      className={`flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-semibold text-white ${
                        isSpeaking ? 'speaking-indicator' : ''
                      }`}
                      style={{ backgroundColor: u.avatarColor || '#007acc' }}
                    >
                      {(u.name || '?')[0].toUpperCase()}
                    </div>
                    <div>
                      <div className="font-medium text-white">
                        {u.name} {isSelf && <span className="text-[10px] text-[#8e8e8e]">(you)</span>}
                      </div>
                      <div className="text-[10px] text-[#9d9d9d]">
                        {isMuted ? 'Muted' : isSpeaking ? 'Speaking...' : 'Listening'}
                      </div>
                    </div>
                  </div>
                  {isMuted ? (
                    <MicOff className="h-4 w-4 text-red-400" />
                  ) : isSpeaking ? (
                    <Volume2 className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <Mic className="h-4 w-4 text-sky-400" />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="mt-auto flex items-center gap-1.5 rounded border border-[#323234] bg-[#1e1e1e] p-2 text-[10px] text-[#8e8e8e]">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
        <span>
          Audio automatically disconnects when you leave this room. Peers connected:{' '}
          {voice.connectedPeers.length}.
        </span>
      </div>
    </div>
  );
}
