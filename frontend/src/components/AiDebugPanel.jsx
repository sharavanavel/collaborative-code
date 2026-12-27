import React, { useState } from 'react';
import {
  Sparkles,
  Check,
  X,
  Send,
  Lightbulb,
  Wrench,
  AlertCircle,
  Loader2,
  MapPin,
} from 'lucide-react';

export default function AiDebugPanel({
  analysis,
  explaining,
  hasError,
  onExplainError,
  onSuggestFix,
  onAcceptFix,
  onRejectFix,
  onJumpToLine,
  followUps,
  onAskFollowUp,
  askingFollowUp,
  canEdit,
  onClose,
}) {
  const [question, setQuestion] = useState('');
  const [showDiffCode, setShowDiffCode] = useState(true);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!question.trim() || askingFollowUp) return;
    onAskFollowUp(question.trim());
    setQuestion('');
  };

  return (
    <aside className="flex h-full w-full flex-col border-l border-[#3c3c3c] bg-[#1e1e20]">
      {/* Header */}
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#3c3c3c] bg-[#252526] px-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-white">
          <Sparkles className="h-3.5 w-3.5 text-sky-400" />
          <span>AI Debug Assistant</span>
          {analysis?.provider && (
            <span className="rounded bg-[#007acc]/20 px-1.5 py-0.5 text-[9px] font-medium text-sky-300">
              {analysis.provider === 'llm' ? analysis.model || 'LLM' : 'Built-in'}
            </span>
          )}
        </div>
        <button
          onClick={onClose}
          className="rounded p-1 text-[#9d9d9d] hover:bg-[#383838] hover:text-white"
          title="Close AI panel"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Action Buttons */}
      <div className="flex shrink-0 gap-2 border-b border-[#323234] p-2.5">
        <button
          onClick={onExplainError}
          disabled={!hasError || explaining}
          className="flex flex-1 items-center justify-center gap-1.5 rounded bg-[#007acc] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#1f8ad2] disabled:cursor-not-allowed disabled:opacity-45 transition"
        >
          {explaining ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
          Explain Error
        </button>
        <button
          onClick={onSuggestFix}
          disabled={!hasError || explaining}
          className="flex flex-1 items-center justify-center gap-1.5 rounded border border-[#454545] bg-[#2d2d30] px-2.5 py-1.5 text-xs font-medium text-[#e0e0e0] hover:bg-[#3a3a3d] disabled:cursor-not-allowed disabled:opacity-45 transition"
        >
          <Wrench className="h-3.5 w-3.5 text-emerald-400" />
          Suggest Fix
        </button>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
        {explaining && (
          <div className="flex flex-col items-center justify-center gap-2 py-10 text-center text-[#9d9d9d]">
            <Loader2 className="h-6 w-6 animate-spin text-sky-400" />
            <p>Analyzing error message, traceback, and source code...</p>
          </div>
        )}

        {!explaining && !analysis && (
          <div className="flex flex-col items-center justify-center gap-2.5 py-10 text-center text-[#8e8e8e]">
            <Sparkles className="h-8 w-8 text-[#007acc]/70" />
            <p className="max-w-[240px] leading-relaxed">
              {hasError
                ? 'An error was detected in your last run. Click Explain Error to get a beginner-friendly explanation and suggested fix.'
                : 'Run your code first. Whenever a compilation or runtime error occurs, I will explain it in plain English and suggest a safe fix without touching your code automatically.'}
            </p>
          </div>
        )}

        {!explaining && analysis && (
          <>
            {/* Summary */}
            <div className="rounded-md border border-red-500/30 bg-red-500/10 p-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold text-red-300">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{analysis.summary}</span>
                </div>
                {analysis.errorLine && (
                  <button
                    onClick={() => onJumpToLine(analysis.errorLine)}
                    className="inline-flex shrink-0 items-center gap-1 rounded bg-red-500/20 px-1.5 py-0.5 font-mono text-[10px] text-red-200 hover:bg-red-500/30"
                    title="Jump to error line"
                  >
                    <MapPin className="h-2.5 w-2.5" />L{analysis.errorLine}
                  </button>
                )}
              </div>
            </div>

            {/* Beginner Explanation */}
            <section className="rounded-md border border-[#323234] bg-[#252526] p-2.5 space-y-1.5">
              <h4 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-sky-300">
                <Lightbulb className="h-3.5 w-3.5" /> Explanation
              </h4>
              <p className="whitespace-pre-wrap leading-relaxed text-[#d4d4d4]">
                {analysis.explanation}
              </p>
              {analysis.possibleCause && (
                <p className="border-t border-[#363638] pt-1.5 text-[11px] text-[#b0b0b0]">
                  <span className="font-semibold text-amber-300">Possible cause: </span>
                  {analysis.possibleCause}
                </p>
              )}
            </section>

            {/* Debugging Steps */}
            {analysis.debuggingSteps?.length > 0 && (
              <section className="rounded-md border border-[#323234] bg-[#252526] p-2.5 space-y-1.5">
                <h4 className="text-[11px] font-semibold uppercase tracking-wide text-emerald-300">
                  Debugging Steps
                </h4>
                <ol className="list-decimal space-y-1 pl-4 text-[#cfcfcf] leading-relaxed">
                  {analysis.debuggingSteps.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              </section>
            )}

            {/* Suggested Fix (never auto-applied!) */}
            {analysis.suggestedCode && (
              <section className="rounded-md border border-emerald-500/30 bg-[#182420] p-2.5 space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-300">
                    <Wrench className="h-3.5 w-3.5" /> Suggested Correction
                  </h4>
                  <button
                    onClick={() => setShowDiffCode((v) => !v)}
                    className="text-[10px] text-[#9d9d9d] hover:text-white"
                  >
                    {showDiffCode ? 'Hide' : 'Show'}
                  </button>
                </div>

                {showDiffCode && (
                  <pre className="max-h-48 overflow-auto rounded border border-[#2d3e37] bg-[#141917] p-2 font-mono text-[11px] text-emerald-100">
                    {analysis.suggestedCode}
                  </pre>
                )}

                <div className="flex gap-2">
                  <button
                    onClick={() => onAcceptFix(analysis.suggestedCode)}
                    disabled={!canEdit}
                    className="flex flex-1 items-center justify-center gap-1 rounded bg-emerald-600 px-2 py-1.5 text-[11px] font-medium text-white hover:bg-emerald-500 disabled:opacity-45 transition"
                    title={canEdit ? 'Apply suggested fix to editor' : 'Viewers cannot edit code'}
                  >
                    <Check className="h-3.5 w-3.5" />
                    Accept Fix
                  </button>
                  <button
                    onClick={onRejectFix}
                    className="flex flex-1 items-center justify-center gap-1 rounded border border-[#454545] bg-[#2d2d30] px-2 py-1.5 text-[11px] font-medium text-[#d4d4d4] hover:bg-[#3e3e42] transition"
                  >
                    <X className="h-3.5 w-3.5" />
                    Reject
                  </button>
                </div>
              </section>
            )}

            {/* Follow-up Q&A */}
            <section className="space-y-2 border-t border-[#323234] pt-2.5">
              <h4 className="text-[11px] font-semibold uppercase tracking-wide text-[#9d9d9d]">
                Follow-up Questions
              </h4>
              {followUps.map((item, idx) => (
                <div
                  key={idx}
                  className={`rounded-md px-2.5 py-2 leading-relaxed ${
                    item.role === 'user'
                      ? 'ml-4 bg-[#007acc]/25 text-sky-100'
                      : 'mr-2 border border-[#323234] bg-[#252526] text-[#d4d4d4]'
                  }`}
                >
                  <div className="mb-0.5 text-[9px] uppercase tracking-wider opacity-60">
                    {item.role === 'user' ? 'You' : 'AI Assistant'}
                  </div>
                  <p className="whitespace-pre-wrap">{item.content}</p>
                </div>
              ))}
              {askingFollowUp && (
                <div className="flex items-center gap-1.5 text-[11px] text-[#9d9d9d]">
                  <Loader2 className="h-3 w-3 animate-spin" /> Thinking...
                </div>
              )}
            </section>
          </>
        )}
      </div>

      {/* Follow-up input */}
      <form
        onSubmit={handleSubmit}
        className="flex shrink-0 items-center gap-1.5 border-t border-[#3c3c3c] bg-[#252526] p-2"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          disabled={!hasError || askingFollowUp}
          placeholder={hasError ? 'Ask a follow-up question...' : 'Run code with error first...'}
          className="h-8 flex-1 rounded border border-[#3c3c3c] bg-[#1e1e1e] px-2.5 text-xs text-white outline-none focus:border-[#007acc] disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={!hasError || !question.trim() || askingFollowUp}
          className="flex h-8 w-8 items-center justify-center rounded bg-[#007acc] text-white hover:bg-[#1f8ad2] disabled:opacity-40"
          title="Send question"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>
    </aside>
  );
}
