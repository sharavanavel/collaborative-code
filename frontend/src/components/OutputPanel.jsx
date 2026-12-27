import React, { useState } from 'react';
import {
  Terminal,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  Sparkles,
  Trash2,
} from 'lucide-react';

export default function OutputPanel({
  result,
  running,
  stdin,
  onStdinChange,
  onExplainError,
  explaining,
  onClear,
}) {
  const [tab, setTab] = useState('output'); // output | input

  const hasError = Boolean(result?.hasError || result?.errorOutput);

  return (
    <div className="flex h-full flex-col border-t border-[#3c3c3c] bg-[#1a1a1b]">
      {/* Tab header */}
      <div className="flex h-8 shrink-0 items-center justify-between border-b border-[#323234] bg-[#252526] px-2">
        <div className="flex h-full items-center gap-1">
          <button
            onClick={() => setTab('output')}
            className={`flex h-full items-center gap-1.5 border-b-2 px-3 text-[11px] font-medium transition ${
              tab === 'output'
                ? 'border-[#007acc] text-white'
                : 'border-transparent text-[#9d9d9d] hover:text-white'
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
            Output
            {hasError && <span className="h-1.5 w-1.5 rounded-full bg-red-400" />}
          </button>
          <button
            onClick={() => setTab('input')}
            className={`flex h-full items-center gap-1.5 border-b-2 px-3 text-[11px] font-medium transition ${
              tab === 'input'
                ? 'border-[#007acc] text-white'
                : 'border-transparent text-[#9d9d9d] hover:text-white'
            }`}
          >
            Input (stdin)
          </button>
        </div>

        <div className="flex items-center gap-2">
          {result && (
            <div className="hidden items-center gap-3 text-[10px] text-[#9d9d9d] sm:flex">
              <span
                className={`inline-flex items-center gap-1 font-medium ${
                  hasError ? 'text-red-400' : 'text-emerald-400'
                }`}
              >
                {hasError ? (
                  <AlertTriangle className="h-3 w-3" />
                ) : (
                  <CheckCircle2 className="h-3 w-3" />
                )}
                {result.status}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3" /> {result.time}
              </span>
              <span className="inline-flex items-center gap-1">
                <Cpu className="h-3 w-3" /> {result.memory}
              </span>
              <span className="rounded bg-[#333] px-1.5 py-0.5 uppercase text-[9px] text-[#bbb]">
                {result.provider === 'judge0' ? 'Judge0' : 'Local Sandbox'}
              </span>
            </div>
          )}

          {hasError && (
            <button
              onClick={onExplainError}
              disabled={explaining}
              className="flex h-6 items-center gap-1 rounded bg-[#007acc] px-2 text-[11px] font-medium text-white hover:bg-[#1f8ad2] disabled:opacity-60 transition"
            >
              <Sparkles className="h-3 w-3" />
              {explaining ? 'Analyzing...' : 'Explain Error'}
            </button>
          )}

          {result && (
            <button
              onClick={onClear}
              className="rounded p-1 text-[#8e8e8e] hover:bg-[#383838] hover:text-white"
              title="Clear output"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-auto p-3 font-mono text-xs leading-relaxed">
        {tab === 'input' ? (
          <textarea
            value={stdin}
            onChange={(e) => onStdinChange(e.target.value)}
            placeholder="Enter program standard input (stdin) here..."
            className="h-full w-full resize-none rounded border border-[#3c3c3c] bg-[#1e1e1e] p-2.5 text-xs text-[#d4d4d4] outline-none focus:border-[#007acc]"
          />
        ) : running ? (
          <div className="flex items-center gap-2 text-[#9d9d9d]">
            <span className="h-3 w-3 animate-spin rounded-full border-2 border-[#007acc] border-t-transparent" />
            Executing program in isolated environment...
          </div>
        ) : !result ? (
          <div className="text-[#6e6e6e]">
            Click <span className="text-emerald-400 font-semibold">Run</span> (or press{' '}
            <kbd className="rounded bg-[#2d2d30] px-1.5 py-0.5 text-[10px] text-[#bbb]">
              Ctrl+Enter
            </kbd>
            ) to execute your code and inspect output, runtime metrics, or errors.
          </div>
        ) : (
          <div className="space-y-2">
            {result.stdout && (
              <div>
                <div className="mb-1 text-[10px] font-sans uppercase tracking-wider text-emerald-400">
                  Stdout
                </div>
                <pre className="whitespace-pre-wrap text-[#e0e0e0]">{result.stdout}</pre>
              </div>
            )}

            {result.compileOutput && (
              <div>
                <div className="mb-1 text-[10px] font-sans uppercase tracking-wider text-amber-400">
                  Compilation Output
                </div>
                <pre className="whitespace-pre-wrap rounded border border-amber-500/30 bg-amber-500/10 p-2 text-amber-200">
                  {result.compileOutput}
                </pre>
              </div>
            )}

            {result.stderr && (
              <div>
                <div className="mb-1 text-[10px] font-sans uppercase tracking-wider text-red-400">
                  Error / Traceback
                </div>
                <pre className="whitespace-pre-wrap rounded border border-red-500/30 bg-red-500/10 p-2 text-red-300">
                  {result.stderr}
                </pre>
              </div>
            )}

            {!result.stdout && !result.stderr && !result.compileOutput && (
              <div className="text-[#8e8e8e]">Program finished with no output.</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
