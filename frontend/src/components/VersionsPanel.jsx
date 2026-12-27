import React, { useState } from 'react';
import { History, RotateCcw, Save, Eye } from 'lucide-react';

function formatDateTime(iso) {
  try {
    return new Date(iso).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export default function VersionsPanel({ versions, canEdit, onSaveSnapshot, onRestore }) {
  const [label, setLabel] = useState('');
  const [previewId, setPreviewId] = useState(null);

  const handleSave = (e) => {
    e.preventDefault();
    onSaveSnapshot(label.trim() || undefined);
    setLabel('');
  };

  return (
    <div className="flex h-full flex-col overflow-hidden text-xs">
      {canEdit && (
        <form onSubmit={handleSave} className="shrink-0 space-y-2 border-b border-[#323234] p-3">
          <div className="flex gap-1.5">
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Snapshot label (optional)"
              maxLength={80}
              className="h-7 flex-1 rounded border border-[#3c3c3c] bg-[#1e1e1e] px-2 text-xs text-white outline-none focus:border-[#007acc]"
            />
            <button
              type="submit"
              className="flex h-7 items-center gap-1 rounded bg-[#007acc] px-2.5 text-[11px] font-medium text-white hover:bg-[#1f8ad2]"
            >
              <Save className="h-3 w-3" /> Save
            </button>
          </div>
        </form>
      )}

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {versions.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-[#7e7e7e]">
            <History className="h-7 w-7 opacity-40" />
            <p>No snapshots saved yet.</p>
          </div>
        ) : (
          versions.map((v) => {
            const expanded = previewId === v.id;
            return (
              <div
                key={v.id}
                className="rounded-md border border-[#323234] bg-[#242426] p-2.5 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-medium text-white">
                      <span className="rounded bg-[#007acc]/25 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
                        v{v.versionNumber}
                      </span>
                      <span className="truncate">{v.label}</span>
                    </div>
                    <div className="mt-0.5 text-[10px] text-[#8e8e8e]">
                      {v.createdByName} · {formatDateTime(v.createdAt)} ·{' '}
                      <span className="uppercase">{v.language}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 pt-1">
                  <button
                    onClick={() => setPreviewId(expanded ? null : v.id)}
                    className="flex items-center gap-1 rounded border border-[#454545] bg-[#2d2d30] px-2 py-1 text-[10px] text-[#d4d4d4] hover:bg-[#3a3a3d]"
                  >
                    <Eye className="h-3 w-3" /> {expanded ? 'Hide' : 'Preview'}
                  </button>
                  {canEdit && (
                    <button
                      onClick={() => onRestore(v.id)}
                      className="flex items-center gap-1 rounded bg-emerald-600/80 px-2 py-1 text-[10px] font-medium text-white hover:bg-emerald-600"
                    >
                      <RotateCcw className="h-3 w-3" /> Restore
                    </button>
                  )}
                </div>

                {expanded && (
                  <pre className="mt-1.5 max-h-40 overflow-auto rounded border border-[#3c3c3c] bg-[#1a1a1b] p-2 font-mono text-[10px] text-[#cfcfcf]">
                    {v.code}
                  </pre>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
