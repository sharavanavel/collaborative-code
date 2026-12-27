import { useCallback, useEffect, useRef, useState } from 'react';

const DEFAULT_ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

/**
 * Peer-to-peer WebRTC voice collaboration hook with Socket.IO signaling
 * and real-time voice activity (speaking) detection via Web Audio API.
 */
export function useVoiceChat({ socket, roomId, iceServers = DEFAULT_ICE_SERVERS }) {
  const [joined, setJoined] = useState(false);
  const [muted, setMuted] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [status, setStatus] = useState('disconnected'); // disconnected | connecting | connected | error
  const [error, setError] = useState('');
  const [connectedPeers, setConnectedPeers] = useState([]);

  const localStreamRef = useRef(null);
  const peersRef = useRef(new Map()); // socketId -> RTCPeerConnection
  const audioElsRef = useRef(new Map()); // socketId -> HTMLAudioElement
  const audioCtxRef = useRef(null);
  const vadTimerRef = useRef(null);
  const mutedRef = useRef(false);
  const speakingRef = useRef(false);

  const syncPeerCount = useCallback(() => {
    setConnectedPeers(Array.from(peersRef.current.keys()));
  }, []);

  const cleanupPeer = useCallback(
    (peerSocketId) => {
      const pc = peersRef.current.get(peerSocketId);
      if (pc) {
        try {
          pc.close();
        } catch {}
        peersRef.current.delete(peerSocketId);
      }
      const audioEl = audioElsRef.current.get(peerSocketId);
      if (audioEl) {
        audioEl.srcObject = null;
        audioEl.remove();
        audioElsRef.current.delete(peerSocketId);
      }
      syncPeerCount();
    },
    [syncPeerCount]
  );

  const createPeerConnection = useCallback(
    (targetSocketId) => {
      if (peersRef.current.has(targetSocketId)) {
        return peersRef.current.get(targetSocketId);
      }
      const pc = new RTCPeerConnection({
        iceServers: iceServers?.length ? iceServers : DEFAULT_ICE_SERVERS,
      });

      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getTracks()) {
          pc.addTrack(track, localStreamRef.current);
        }
      }

      pc.onicecandidate = (event) => {
        if (event.candidate && socket) {
          socket.emit('voice:signal', {
            roomId,
            targetSocketId,
            signal: { type: 'candidate', candidate: event.candidate },
          });
        }
      };

      pc.ontrack = (event) => {
        let audioEl = audioElsRef.current.get(targetSocketId);
        if (!audioEl) {
          audioEl = document.createElement('audio');
          audioEl.autoplay = true;
          audioEl.playsInline = true;
          audioEl.style.display = 'none';
          document.body.appendChild(audioEl);
          audioElsRef.current.set(targetSocketId, audioEl);
        }
        audioEl.srcObject = event.streams[0];
        audioEl.play().catch(() => {});
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          cleanupPeer(targetSocketId);
        }
      };

      peersRef.current.set(targetSocketId, pc);
      syncPeerCount();
      return pc;
    },
    [cleanupPeer, iceServers, roomId, socket, syncPeerCount]
  );

  const stopVad = useCallback(() => {
    if (vadTimerRef.current) {
      clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        audioCtxRef.current.close();
      } catch {}
      audioCtxRef.current = null;
    }
    speakingRef.current = false;
    setSpeaking(false);
  }, []);

  const startVad = useCallback(
    (stream) => {
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        const ctx = new AudioContext();
        audioCtxRef.current = ctx;
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        const source = ctx.createMediaStreamSource(stream);
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        vadTimerRef.current = setInterval(() => {
          if (mutedRef.current) {
            if (speakingRef.current) {
              speakingRef.current = false;
              setSpeaking(false);
              socket?.emit('voice:state', { roomId, muted: true, speaking: false });
            }
            return;
          }
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          const avg = sum / data.length;
          const isSpeakingNow = avg > 16;
          if (isSpeakingNow !== speakingRef.current) {
            speakingRef.current = isSpeakingNow;
            setSpeaking(isSpeakingNow);
            socket?.emit('voice:state', {
              roomId,
              muted: mutedRef.current,
              speaking: isSpeakingNow,
            });
          }
        }, 160);
      } catch {}
    },
    [roomId, socket]
  );

  const leaveVoice = useCallback(() => {
    stopVad();
    for (const peerSocketId of Array.from(peersRef.current.keys())) {
      cleanupPeer(peerSocketId);
    }
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        track.stop();
      }
      localStreamRef.current = null;
    }
    if (socket && joined) {
      socket.emit('voice:leave', { roomId });
    }
    setJoined(false);
    setMuted(false);
    mutedRef.current = false;
    setStatus('disconnected');
  }, [cleanupPeer, joined, roomId, socket, stopVad]);

  const joinVoice = useCallback(async () => {
    if (!socket || joined) return;
    setError('');
    setStatus('connecting');
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Microphone API is unavailable in this browser.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      localStreamRef.current = stream;
      mutedRef.current = false;
      setMuted(false);
      setJoined(true);
      setStatus('connected');
      startVad(stream);
      socket.emit('voice:join', { roomId });
    } catch (err) {
      setStatus('error');
      if (err.name === 'NotAllowedError') {
        setError('Microphone permission denied. Please allow microphone access in your browser.');
      } else if (err.name === 'NotFoundError') {
        setError('No microphone detected on this device.');
      } else {
        setError(err.message || 'Could not start voice session.');
      }
    }
  }, [joined, roomId, socket, startVad]);

  const toggleMute = useCallback(() => {
    if (!localStreamRef.current) return;
    const nextMuted = !mutedRef.current;
    mutedRef.current = nextMuted;
    for (const track of localStreamRef.current.getAudioTracks()) {
      track.enabled = !nextMuted;
    }
    setMuted(nextMuted);
    if (nextMuted) {
      speakingRef.current = false;
      setSpeaking(false);
    }
    socket?.emit('voice:state', {
      roomId,
      muted: nextMuted,
      speaking: nextMuted ? false : speakingRef.current,
    });
  }, [roomId, socket]);

  useEffect(() => {
    if (!socket) return;

    const handlePeers = async ({ peers }) => {
      if (!joined || !localStreamRef.current) return;
      for (const peer of peers || []) {
        try {
          const pc = createPeerConnection(peer.socketId);
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket.emit('voice:signal', {
            roomId,
            targetSocketId: peer.socketId,
            signal: { type: 'offer', sdp: offer },
          });
        } catch (err) {
          console.error('[voice] Offer error:', err);
        }
      }
    };

    const handleSignal = async ({ fromSocketId, signal }) => {
      if (!joined || !localStreamRef.current || !signal) return;
      try {
        const pc = createPeerConnection(fromSocketId);
        if (signal.type === 'offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socket.emit('voice:signal', {
            roomId,
            targetSocketId: fromSocketId,
            signal: { type: 'answer', sdp: answer },
          });
        } else if (signal.type === 'answer') {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
        } else if (signal.type === 'candidate' && signal.candidate) {
          await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
        }
      } catch (err) {
        console.error('[voice] Signal handling error:', err);
      }
    };

    const handlePeerLeft = ({ socketId }) => {
      cleanupPeer(socketId);
    };

    socket.on('voice:peers', handlePeers);
    socket.on('voice:signal', handleSignal);
    socket.on('voice:peer-left', handlePeerLeft);

    return () => {
      socket.off('voice:peers', handlePeers);
      socket.off('voice:signal', handleSignal);
      socket.off('voice:peer-left', handlePeerLeft);
    };
  }, [cleanupPeer, createPeerConnection, joined, roomId, socket]);

  // Auto-disconnect voice when leaving the workspace/room
  useEffect(() => {
    return () => {
      stopVad();
      for (const id of Array.from(peersRef.current.keys())) {
        const pc = peersRef.current.get(id);
        try { pc?.close(); } catch {}
        const el = audioElsRef.current.get(id);
        el?.remove();
      }
      peersRef.current.clear();
      audioElsRef.current.clear();
      if (localStreamRef.current) {
        for (const t of localStreamRef.current.getTracks()) t.stop();
        localStreamRef.current = null;
      }
    };
  }, [stopVad]);

  return {
    joined,
    muted,
    speaking,
    status,
    error,
    connectedPeers,
    joinVoice,
    leaveVoice,
    toggleMute,
  };
}
