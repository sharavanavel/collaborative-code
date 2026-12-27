import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export default function Toast({ toast, onClose }) {
  if (!toast) return null;
  const styles = {
    success: 'border-emerald-500/40 bg-[#182923] text-emerald-200',
    error: 'border-red-500/40 bg-[#2d1a1a] text-red-200',
    info: 'border-[#007acc]/50 bg-[#162633] text-sky-200',
  };
  const icons = {
    success: <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />,
    error: <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />,
    info: <Info className="h-4 w-4 shrink-0 text-sky-400" />,
  };

  return (
    <div
      className={`fixed bottom-4 right-4 z-50 flex max-w-sm items-center gap-2.5 rounded-md border px-3.5 py-2.5 text-xs shadow-2xl ${
        styles[toast.type] || styles.info
      }`}
    >
      {icons[toast.type] || icons.info}
      <span className="flex-1">{toast.message}</span>
      <button onClick={onClose} className="opacity-70 hover:opacity-100">
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
