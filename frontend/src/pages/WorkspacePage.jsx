import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { createSocket } from '../services/socket';
import { useVoiceChat } from '../hooks/useVoiceChat';

import Navbar from '../components/Navbar';
import CodeEditorPanel from '../components/CodeEditorPanel';
import OutputPanel from '../components/OutputPanel';
import AiDebugPanel from '../components/AiDebugPanel';
import Sidebar from '../components/Sidebar';
import Toast from '../components/Toast';

export default function WorkspacePage() {
  const { roomId: rawRoomId } = useParams();
  const roomId = String(rawRoomId || '').toUpperCase();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const [room, setRoom] = useState(null);
  const [myRole, setMyRole] = useState('viewer');
  const [language, setLanguage] = useState('python');
  const [initialCode, setInitialCode] = useState('');
  const [iceServers, setIceServers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [activeUsers, setActiveUsers] = useState([]);
  const [messages, setMessages] = useState([]);
  const [versions, setVersions] = useState([]);

  // Code execution state
  const [stdin, setStdin] = useState('');
  const [running, setRunning] = useState(false);
  const [execResult, setExecResult] = useState(null);
  const [saving, setSaving] = useState(false);

  // AI Debug Panel state (strictly decoupled from Yjs CRDT sync!)
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [explaining, setExplaining] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState(null);
  const [errorLine, setErrorLine] = useState(null);
  const [followUps, setFollowUps] = useState([]);
  const [askingFollowUp, setAskingFollowUp] = useState(false);

  const [toast, setToast] = useState(null);
  const codeRef = useRef('');
  const editorApiRef = useRef(null);

  const showToast = useCallback((message, type = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  }, []);

  const voice = useVoiceChat({ socket, roomId, iceServers });

  // Load room metadata, project, versions, and messages
  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');

    Promise.all([
      api.getRoom(roomId),
      api.listVersions(roomId).catch(() => ({ versions: [] })),
      api.listMessages(roomId).catch(() => ({ messages: [] })),
    ])
      .then(([roomRes, versionsRes, messagesRes]) => {
        if (!active) return;
        setRoom(roomRes.room);
        setMyRole(roomRes.room.myRole || 'viewer');
        setLanguage(roomRes.project?.language || roomRes.room.language || 'python');
        const code = roomRes.project?.code || '';
        setInitialCode(code);
        codeRef.current = code;
        setIceServers(roomRes.iceServers || []);
        setVersions(versionsRes.versions || []);
        setMessages(messagesRes.messages || []);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err.message || 'Could not load room.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [roomId]);

  // Connect Socket.IO once room is loaded
  useEffect(() => {
    if (!room) return;
    const s = createSocket();
    setSocket(s);

    s.on('connect', () => {
      setConnected(true);
      s.emit('room:join', { roomId });
    });

    s.on('disconnect', () => {
      setConnected(false);
    });

    s.on('presence:update', ({ users }) => {
      setActiveUsers(users || []);
    });

    s.on('chat:history', ({ messages: hist }) => {
      if (Array.isArray(hist)) setMessages(hist);
    });

    s.on('chat:message', ({ message }) => {
      setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
    });

    s.on('room:language-changed', ({ language: nextLang }) => {
      setLanguage(nextLang);
    });

    s.on('room:role-updated', ({ userId, role, participants }) => {
      setRoom((prev) => (prev ? { ...prev, participants } : prev));
      if (String(userId) === String(user?.id)) {
        setMyRole(role);
        showToast(`Your role was updated to ${role}.`, 'info');
      }
    });

    s.on('room:participant-removed', ({ userId, participants }) => {
      setRoom((prev) => (prev ? { ...prev, participants } : prev));
      if (String(userId) === String(user?.id)) {
        showToast('You were removed from this room by the owner.', 'error');
        navigate('/');
      }
    });

    s.on('room:deleted', () => {
      showToast('This room was deleted by the owner.', 'error');
      navigate('/');
    });

    s.on('version:created', ({ version }) => {
      setVersions((prev) => (prev.some((v) => v.id === version.id) ? prev : [version, ...prev]));
    });

    s.on('room:error', ({ error }) => {
      showToast(error, 'error');
    });

    return () => {
      s.emit('room:leave');
      s.disconnect();
      setSocket(null);
    };
  }, [room?.roomId, roomId, user?.id, navigate, showToast]);

  const canEdit = myRole === 'owner' || myRole === 'editor';

  const handleLanguageChange = async (nextLang) => {
    setLanguage(nextLang);
    try {
      await api.updateLanguage(roomId, nextLang);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleRun = useCallback(async () => {
    const code = editorApiRef.current?.getCode() ?? codeRef.current;
    setRunning(true);
    setErrorLine(null);
    try {
      const res = await api.executeCode({
        roomId,
        language,
        code,
        stdin,
      });
      setExecResult(res);
      if (res.hasError) {
        showToast('Execution finished with an error. Click Explain Error for help.', 'error');
      } else {
        setAiAnalysis(null);
        setFollowUps([]);
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setRunning(false);
    }
  }, [language, roomId, stdin, showToast]);

  const handleSaveSnapshot = useCallback(
    async (label) => {
      if (!canEdit) return;
      const code = editorApiRef.current?.getCode() ?? codeRef.current;
      setSaving(true);
      try {
        await api.saveVersion(roomId, {
          code,
          language,
          label: typeof label === 'string' ? label : undefined,
        });
        showToast('Version snapshot saved!', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setSaving(false);
      }
    },
    [canEdit, language, roomId, showToast]
  );

  const handleExplainError = async () => {
    const errText = execResult?.errorOutput || execResult?.stderr || execResult?.compileOutput;
    if (!errText) return;
    setShowAiPanel(true);
    setExplaining(true);
    try {
      const code = editorApiRef.current?.getCode() ?? codeRef.current;
      const res = await api.explainError({
        code,
        error: errText,
        language,
      });
      setAiAnalysis(res);
      setErrorLine(res.errorLine || null);
      setFollowUps([]);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setExplaining(false);
    }
  };

  const handleAcceptFix = (suggestedCode) => {
    if (!canEdit || !suggestedCode) return;
    editorApiRef.current?.replaceCode(suggestedCode);
    setErrorLine(null);
    showToast('Suggested fix applied to editor. Re-run to verify!', 'success');
  };

  const handleRejectFix = () => {
    setAiAnalysis((prev) => (prev ? { ...prev, suggestedCode: null } : prev));
    showToast('Suggested fix dismissed.', 'info');
  };

  const handleAskFollowUp = async (question) => {
    const errText = execResult?.errorOutput || execResult?.stderr || execResult?.compileOutput;
    if (!errText) return;
    const code = editorApiRef.current?.getCode() ?? codeRef.current;
    const nextHistory = [...followUps, { role: 'user', content: question }];
    setFollowUps(nextHistory);
    setAskingFollowUp(true);
    try {
      const res = await api.askFollowUp({
        code,
        error: errText,
        language,
        question,
        history: nextHistory,
      });
      setFollowUps((prev) => [...prev, { role: 'assistant', content: res.answer }]);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setAskingFollowUp(false);
    }
  };

  const handleSendChat = (content) => {
    socket?.emit('chat:send', { roomId, content });
  };

  const handleRestoreVersion = async (versionId) => {
    try {
      const res = await api.restoreVersion(roomId, versionId);
      setLanguage(res.language || language);
      setErrorLine(null);
      showToast(`Restored version snapshot.`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleRoleChange = async (targetUserId, role) => {
    try {
      const res = await api.updateParticipantRole(roomId, targetUserId, role);
      setRoom((prev) => ({ ...prev, participants: res.room.participants }));
      showToast(`Participant role updated to ${role}.`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleRemoveParticipant = async (targetUserId) => {
    if (!window.confirm('Remove this participant from the room?')) return;
    try {
      const res = await api.removeParticipant(roomId, targetUserId);
      setRoom((prev) => ({ ...prev, participants: res.room.participants }));
      showToast('Participant removed.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleCopyInvite = () => {
    const url = `${window.location.origin}/room/${roomId}`;
    navigator.clipboard
      ?.writeText(url)
      .then(() => showToast(`Invite link copied! Room ID: ${roomId}`, 'success'))
      .catch(() => showToast(`Share Room ID: ${roomId}`, 'info'));
  };

  const handleLogout = async () => {
    voice.leaveVoice();
    await logout();
    navigate('/auth');
  };

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#1e1e1e] text-[#9d9d9d]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#007acc] border-t-transparent" />
          <span className="text-xs">Opening coding room {roomId}...</span>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-4 bg-[#1e1e1e] p-6 text-center">
        <div className="text-lg font-semibold text-red-400">{loadError}</div>
        <button
          onClick={() => navigate('/')}
          className="rounded-md bg-[#007acc] px-4 py-2 text-xs font-medium text-white hover:bg-[#1f8ad2]"
        >
          Back to Dashboard
        </button>
      </div>
    );
  }

  const hasError = Boolean(execResult?.hasError || execResult?.errorOutput);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#1e1e1e]">
      <Navbar
        room={room}
        language={language}
        onLanguageChange={handleLanguageChange}
        onRun={handleRun}
        running={running}
        onSave={() => handleSaveSnapshot()}
        saving={saving}
        onCopyInvite={handleCopyInvite}
        onToggleAiPanel={() => setShowAiPanel((v) => !v)}
        showAiPanel={showAiPanel}
        myRole={myRole}
        onlineCount={activeUsers.length}
        voiceJoined={voice.joined}
        voiceMuted={voice.muted}
        onQuickVoiceToggle={voice.toggleMute}
        user={user}
        onLogout={handleLogout}
        connected={connected}
      />

      {/* Main VS Code Workspace Grid */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Editor + Bottom Output */}
        <div className="flex flex-1 min-w-0 flex-col overflow-hidden">
          <div className="flex flex-1 min-h-0 overflow-hidden">
            <CodeEditorPanel
              roomId={roomId}
              language={language}
              initialCode={initialCode}
              socket={socket}
              user={user}
              canEdit={canEdit}
              errorLine={errorLine}
              onCodeChange={(code) => {
                codeRef.current = code;
              }}
              onEditorReady={(apiObj) => {
                editorApiRef.current = apiObj;
              }}
              onRunShortcut={handleRun}
              onSaveShortcut={() => handleSaveSnapshot('Manual save')}
            />
          </div>

          <div className="h-[220px] shrink-0 overflow-hidden">
            <OutputPanel
              result={execResult}
              running={running}
              stdin={stdin}
              onStdinChange={setStdin}
              onExplainError={handleExplainError}
              explaining={explaining}
              onClear={() => {
                setExecResult(null);
                setErrorLine(null);
              }}
            />
          </div>
        </div>

        {/* Separate AI Debugging Panel (toggleable) */}
        {showAiPanel && (
          <div className="w-[340px] shrink-0 overflow-hidden hidden md:block">
            <AiDebugPanel
              analysis={aiAnalysis}
              explaining={explaining}
              hasError={hasError}
              onExplainError={handleExplainError}
              onSuggestFix={handleExplainError}
              onAcceptFix={handleAcceptFix}
              onRejectFix={handleRejectFix}
              onJumpToLine={(line) => editorApiRef.current?.focusLine(line)}
              followUps={followUps}
              onAskFollowUp={handleAskFollowUp}
              askingFollowUp={askingFollowUp}
              canEdit={canEdit}
              onClose={() => setShowAiPanel(false)}
            />
          </div>
        )}

        {/* Right Collaboration Sidebar */}
        <div className="w-[290px] shrink-0 overflow-hidden hidden sm:block">
          <Sidebar
            room={room}
            activeUsers={activeUsers}
            messages={messages}
            versions={versions}
            myRole={myRole}
            currentUserId={user?.id}
            voice={voice}
            onSendChat={handleSendChat}
            onSaveSnapshot={handleSaveSnapshot}
            onRestoreVersion={handleRestoreVersion}
            onRoleChange={handleRoleChange}
            onRemoveParticipant={handleRemoveParticipant}
            onCopyInvite={handleCopyInvite}
          />
        </div>
      </div>

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
