import React, { useEffect, useRef, useState } from 'react';
import { Send, MessageSquare } from 'lucide-react';

function formatTime(iso) {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export default function ChatPanel({ messages, currentUserId, onSend }) {
  const [text, setText] = useState('');
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSend(text.trim());
    setText('');
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-[#7e7e7e]">
            <MessageSquare className="h-7 w-7 opacity-40" />
            <p>No messages yet. Say hello to your teammates!</p>
          </div>
        ) : (
          messages.map((msg) => {
            const mine = String(msg.senderId) === String(currentUserId);
            return (
              <div key={msg.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                <div className="mb-0.5 flex items-center gap-1.5 text-[10px] text-[#8e8e8e]">
                  <span
                    className="font-semibold"
                    style={{ color: mine ? '#7cc4fa' : msg.senderColor || '#d4d4d4' }}
                  >
                    {mine ? 'You' : msg.senderName}
                  </span>
                  <span>{formatTime(msg.createdAt)}</span>
                </div>
                <div
                  className={`max-w-[90%] break-words rounded-lg px-2.5 py-1.5 leading-relaxed ${
                    mine
                      ? 'bg-[#007acc] text-white'
                      : 'border border-[#363638] bg-[#2a2a2d] text-[#e0e0e0]'
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex shrink-0 items-center gap-1.5 border-t border-[#3c3c3c] bg-[#252526] p-2"
      >
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Message room..."
          maxLength={2000}
          className="h-8 flex-1 rounded border border-[#3c3c3c] bg-[#1e1e1e] px-2.5 text-xs text-white outline-none focus:border-[#007acc]"
        />
        <button
          type="submit"
          disabled={!text.trim()}
          className="flex h-8 w-8 items-center justify-center rounded bg-[#007acc] text-white hover:bg-[#1f8ad2] disabled:opacity-40"
          title="Send message"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>
    </div>
  );
}
