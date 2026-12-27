import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Code2, Sparkles, Mic, Users, ShieldCheck, Loader2, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function AuthPage() {
  const [mode, setMode] = useState('login'); // login | register
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { login, register } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register(name, email, password);
      }
      navigate('/');
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-[#1a1a1c] text-[#d4d4d4] overflow-auto">
      {/* Left Feature Hero */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between border-r border-[#2f2f32] bg-gradient-to-br from-[#1b222c] via-[#1a1a1c] to-[#1a1e24] p-12">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#007acc]">
            <Code2 className="h-5 w-5 text-white" />
          </div>
          <span className="text-lg font-bold tracking-tight text-white">CollaborativeCode</span>
        </div>

        <div className="space-y-6 max-w-lg">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#007acc]/40 bg-[#007acc]/15 px-3 py-1 text-xs font-medium text-sky-300">
            <Sparkles className="h-3.5 w-3.5" /> Google Docs for Programmers
          </div>
          <h1 className="text-4xl font-bold leading-tight tracking-tight text-white">
            Code together in real time, debug with AI, talk with your team.
          </h1>
          <p className="text-sm leading-relaxed text-[#a0a0a6]">
            A VS Code-inspired collaborative workspace powered by Yjs CRDT synchronization, Monaco Editor, isolated code execution, AI error explanations, and peer-to-peer WebRTC voice.
          </p>

          <div className="grid grid-cols-2 gap-3 pt-2">
            {[
              { icon: Users, title: 'CRDT Live Editing', desc: 'Zero-conflict Yjs sync + live cursors' },
              { icon: Sparkles, title: 'AI Error Explainer', desc: 'Plain-English fixes & line highlights' },
              { icon: Mic, title: 'WebRTC Voice', desc: 'Room-isolated audio & mute controls' },
              { icon: ShieldCheck, title: 'RBAC & Versions', desc: 'Owner, Editor, Viewer + snapshots' },
            ].map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="rounded-lg border border-[#323236] bg-[#222226]/70 p-3.5 space-y-1"
              >
                <Icon className="h-4 w-4 text-sky-400" />
                <div className="text-xs font-semibold text-white">{title}</div>
                <div className="text-[11px] text-[#8e8e94]">{desc}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="text-xs text-[#6e6e74]">
          Supports Python, JavaScript, C, C++, and Java
        </div>
      </div>

      {/* Right Auth Card */}
      <div className="flex w-full items-center justify-center p-6 lg:w-1/2">
        <div className="w-full max-w-md space-y-6 rounded-xl border border-[#323236] bg-[#222225] p-8 shadow-2xl">
          <div className="space-y-1.5 text-center">
            <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-[#007acc] lg:hidden">
              <Code2 className="h-5 w-5 text-white" />
            </div>
            <h2 className="text-xl font-bold text-white">
              {mode === 'login' ? 'Sign in to CollaborativeCode' : 'Create your account'}
            </h2>
            <p className="text-xs text-[#9d9d9d]">
              {mode === 'login'
                ? 'Enter your credentials to open your coding rooms.'
                : 'Start collaborating in seconds.'}
            </p>
          </div>

          <div className="flex rounded-lg bg-[#1a1a1c] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`flex-1 rounded-md py-1.5 text-xs font-medium transition ${
                mode === 'login' ? 'bg-[#007acc] text-white' : 'text-[#9d9d9d] hover:text-white'
              }`}
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`flex-1 rounded-md py-1.5 text-xs font-medium transition ${
                mode === 'register' ? 'bg-[#007acc] text-white' : 'text-[#9d9d9d] hover:text-white'
              }`}
            >
              Register
            </button>
          </div>

          {error && (
            <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#c5c5c5]">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Developer"
                  className="h-10 w-full rounded-md border border-[#3c3c40] bg-[#1a1a1c] px-3 text-sm text-white outline-none focus:border-[#007acc]"
                />
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-medium text-[#c5c5c5]">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="h-10 w-full rounded-md border border-[#3c3c40] bg-[#1a1a1c] px-3 text-sm text-white outline-none focus:border-[#007acc]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-[#c5c5c5]">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="h-10 w-full rounded-md border border-[#3c3c40] bg-[#1a1a1c] px-3 text-sm text-white outline-none focus:border-[#007acc]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-md bg-[#007acc] text-sm font-semibold text-white hover:bg-[#1f8ad2] disabled:opacity-60 transition"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <span>{mode === 'login' ? 'Sign In' : 'Create Account'}</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
