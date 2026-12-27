import React, { useEffect, useRef, useState } from 'react';
import Editor from '@monaco-editor/react';
import * as Y from 'yjs';
import { MonacoBinding } from 'y-monaco';
import {
  Awareness,
  encodeAwarenessUpdate,
  applyAwarenessUpdate,
} from 'y-protocols/awareness';
import { Lock } from 'lucide-react';

const MONACO_LANG_MAP = {
  python: 'python',
  javascript: 'javascript',
  c: 'c',
  cpp: 'cpp',
  java: 'java',
};

export default function CodeEditorPanel({
  roomId,
  language,
  initialCode,
  socket,
  user,
  canEdit,
  errorLine,
  onCodeChange,
  onEditorReady,
  onRunShortcut,
  onSaveShortcut,
}) {
  const editorRef = useRef(null);
  const monacoRef = useRef(null);
  const [editorInstance, setEditorInstance] = useState(null);
  const ydocRef = useRef(null);
  const ytextRef = useRef(null);
  const bindingRef = useRef(null);
  const awarenessRef = useRef(null);
  const decorationsRef = useRef([]);
  const styleTagRef = useRef(null);
  const canEditRef = useRef(canEdit);
  const onCodeChangeRef = useRef(onCodeChange);
  const onRunRef = useRef(onRunShortcut);
  const onSaveRef = useRef(onSaveShortcut);

  useEffect(() => {
    canEditRef.current = canEdit;
    editorRef.current?.updateOptions({ readOnly: !canEdit });
  }, [canEdit]);

  useEffect(() => {
    onCodeChangeRef.current = onCodeChange;
    onRunRef.current = onRunShortcut;
    onSaveRef.current = onSaveShortcut;
  }, [onCodeChange, onRunShortcut, onSaveShortcut]);

  // Inject dynamic CSS for each remote user's cursor color & username tag
  const refreshAwarenessStyles = (awareness) => {
    if (!styleTagRef.current) {
      const tag = document.createElement('style');
      tag.setAttribute('data-yjs-cursors', 'true');
      document.head.appendChild(tag);
      styleTagRef.current = tag;
    }
    const rules = [];
    awareness.getStates().forEach((state, clientId) => {
      if (clientId === awareness.clientID) return;
      const u = state?.user;
      if (!u) return;
      const color = u.color || '#3B82F6';
      const safeName = String(u.name || 'User').replace(/["'\\]/g, '');
      rules.push(`
        .yRemoteSelection-${clientId} {
          background-color: ${color}33;
        }
        .yRemoteSelectionHead-${clientId} {
          border-color: ${color};
        }
        .yRemoteSelectionHead-${clientId}::after {
          border-color: ${color};
        }
        .yRemoteSelectionHead-${clientId}::before {
          content: "${safeName}";
          position: absolute;
          top: -18px;
          left: -2px;
          background: ${color};
          color: #fff;
          font-family: Inter, sans-serif;
          font-size: 10px;
          font-weight: 600;
          line-height: 1;
          padding: 2px 5px;
          border-radius: 3px 3px 3px 0;
          white-space: nowrap;
          pointer-events: none;
          z-index: 30;
        }
      `);
    });
    styleTagRef.current.textContent = rules.join('\n');
  };

  // Highlight AI-identified error line inside Monaco
  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco) return;

    if (!errorLine || errorLine < 1) {
      decorationsRef.current = editor.deltaDecorations(decorationsRef.current, []);
      return;
    }

    const model = editor.getModel();
    const maxLine = model ? model.getLineCount() : errorLine;
    const targetLine = Math.min(errorLine, Math.max(1, maxLine));

    decorationsRef.current = editor.deltaDecorations(decorationsRef.current, [
      {
        range: new monaco.Range(targetLine, 1, targetLine, 1),
        options: {
          isWholeLine: true,
          className: 'cc-error-line',
          glyphMarginClassName: 'cc-error-glyph',
          hoverMessage: { value: `**AI Debugger**: Error detected on line ${targetLine}` },
        },
      },
    ]);
    editor.revealLineInCenterIfOutsideViewport(targetLine);
  }, [errorLine]);

  // Setup Yjs CRDT doc & Socket.IO sync as soon as BOTH socket and Monaco editor are mounted
  useEffect(() => {
    if (!socket || !editorInstance) return;

    const editor = editorInstance;
    const model = editor.getModel();
    if (!model) return;

    // Ensure editor starts empty so Yjs sync-state is the single source of truth (no duplicate text)
    if (model.getValue() !== '') {
      model.setValue('');
    }

    const ydoc = new Y.Doc();
    const ytext = ydoc.getText('monaco');
    const awareness = new Awareness(ydoc);

    awareness.setLocalStateField('user', {
      id: user?.id,
      name: user?.name || 'Developer',
      color: user?.avatarColor || '#3B82F6',
    });

    const binding = new MonacoBinding(ytext, model, new Set([editor]), awareness);

    ydocRef.current = ydoc;
    ytextRef.current = ytext;
    awarenessRef.current = awareness;
    bindingRef.current = binding;

    const handleDocUpdate = (update, origin) => {
      onCodeChangeRef.current?.(ytext.toString());
      if (origin === 'remote' || origin === 'sync') return;
      if (!canEditRef.current) return;
      socket.emit('yjs:update', {
        roomId,
        update: Array.from(update),
      });
    };

    const handleAwarenessChange = ({ added, updated, removed }, origin) => {
      refreshAwarenessStyles(awareness);
      if (origin === 'remote') return;
      const changedClients = added.concat(updated).concat(removed);
      const encoded = encodeAwarenessUpdate(awareness, changedClients);
      socket.emit('yjs:awareness-update', {
        roomId,
        update: Array.from(encoded),
      });
    };

    ydoc.on('update', handleDocUpdate);
    awareness.on('change', handleAwarenessChange);

    const onSyncState = ({ update }) => {
      if (!update) return;
      Y.applyUpdate(ydoc, new Uint8Array(update), 'sync');
      onCodeChangeRef.current?.(ytext.toString());
    };

    const onRemoteUpdate = ({ update }) => {
      if (!update) return;
      Y.applyUpdate(ydoc, new Uint8Array(update), 'remote');
      onCodeChangeRef.current?.(ytext.toString());
    };

    const onRemoteAwareness = ({ update }) => {
      if (!update) return;
      try {
        applyAwarenessUpdate(awareness, new Uint8Array(update), 'remote');
      } catch {}
    };

    const requestSync = () => {
      socket.emit('yjs:request-sync', { roomId });
      // Also announce our own cursor/awareness immediately to peers already in the room
      const encoded = encodeAwarenessUpdate(awareness, [awareness.clientID]);
      socket.emit('yjs:awareness-update', {
        roomId,
        update: Array.from(encoded),
      });
    };

    socket.on('yjs:sync-state', onSyncState);
    socket.on('yjs:update', onRemoteUpdate);
    socket.on('yjs:awareness-update', onRemoteAwareness);
    socket.on('connect', requestSync);

    // Immediately pull the latest CRDT doc state once listeners & MonacoBinding are ready
    requestSync();

    // Expose safe code setter (for Accept Suggested Fix & version restore)
    onEditorReady?.({
      replaceCode: (newCode) => {
        if (!canEditRef.current) return;
        ydoc.transact(() => {
          ytext.delete(0, ytext.length);
          if (newCode) ytext.insert(0, newCode);
        }, 'accept-fix');
      },
      getCode: () => ytext.toString(),
      focusLine: (line) => {
        editor.revealLineInCenter(line);
        editor.setPosition({ lineNumber: line, column: 1 });
        editor.focus();
      },
    });

    return () => {
      socket.off('yjs:sync-state', onSyncState);
      socket.off('yjs:update', onRemoteUpdate);
      socket.off('yjs:awareness-update', onRemoteAwareness);
      socket.off('connect', requestSync);
      ydoc.off('update', handleDocUpdate);
      awareness.off('change', handleAwarenessChange);
      binding.destroy();
      awareness.destroy();
      ydoc.destroy();
      ydocRef.current = null;
      ytextRef.current = null;
      awarenessRef.current = null;
      bindingRef.current = null;
      if (styleTagRef.current) {
        styleTagRef.current.remove();
        styleTagRef.current = null;
      }
    };
  }, [socket, editorInstance, roomId, user?.id, user?.name, user?.avatarColor]);

  function handleMount(editor, monaco) {
    editorRef.current = editor;
    monacoRef.current = monaco;
    setEditorInstance(editor);

    // Keyboard shortcuts: Ctrl+Enter = Run, Ctrl+S = Save version snapshot
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      onRunRef.current?.();
    });
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      onSaveRef.current?.();
    });

    onEditorReady?.({
      replaceCode: (newCode) => {
        if (!canEditRef.current) return;
        const ydoc = ydocRef.current;
        const ytext = ytextRef.current;
        if (ydoc && ytext) {
          ydoc.transact(() => {
            ytext.delete(0, ytext.length);
            if (newCode) ytext.insert(0, newCode);
          }, 'accept-fix');
        } else {
          editor.setValue(newCode);
        }
      },
      getCode: () => (ytextRef.current ? ytextRef.current.toString() : editor.getValue()),
      focusLine: (line) => {
        editor.revealLineInCenter(line);
        editor.setPosition({ lineNumber: line, column: 1 });
        editor.focus();
      },
    });
  }

  return (
    <div className="relative flex flex-1 flex-col overflow-hidden bg-[#1e1e1e]">
      {/* Editor tab bar */}
      <div className="flex h-8 shrink-0 items-center justify-between border-b border-[#3c3c3c] bg-[#252526] px-2">
        <div className="flex h-full items-center gap-2 border-t-2 border-[#007acc] bg-[#1e1e1e] px-3 text-xs text-white">
          <span className="h-2 w-2 rounded-full bg-[#007acc]" />
          <span className="font-mono">
            main.
            {language === 'python'
              ? 'py'
              : language === 'javascript'
              ? 'js'
              : language === 'java'
              ? 'java'
              : language === 'cpp'
              ? 'cpp'
              : 'c'}
          </span>
          {!canEdit && (
            <span className="inline-flex items-center gap-1 rounded bg-zinc-700/70 px-1.5 py-0.5 text-[10px] text-zinc-300">
              <Lock className="h-2.5 w-2.5" /> Read-only
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 text-[11px] text-[#8e8e8e]">
          <span>Ctrl+Enter Run</span>
          {canEdit && <span>Ctrl+S Save</span>}
          <span className="uppercase">{language}</span>
        </div>
      </div>

      <div className="relative flex-1 overflow-hidden">
        <Editor
          height="100%"
          theme="vs-dark"
          language={MONACO_LANG_MAP[language] || 'python'}
          onMount={handleMount}
          options={{
            readOnly: !canEdit,
            fontSize: 14,
            fontFamily: '"JetBrains Mono", Consolas, monospace',
            fontLigatures: true,
            lineNumbers: 'on',
            minimap: { enabled: true },
            automaticLayout: true,
            autoIndent: 'full',
            tabSize: language === 'python' ? 4 : 2,
            scrollBeyondLastLine: false,
            glyphMargin: true,
            wordWrap: 'off',
            smoothScrolling: true,
            cursorBlinking: 'smooth',
            suggestOnTriggerCharacters: true,
            padding: { top: 10 },
          }}
        />
      </div>
    </div>
  );
}
