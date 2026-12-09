import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useWebAuth } from '../context/AuthContext';

export function AdminLoginPage() {
  const { loginAdmin } = useWebAuth();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await loginAdmin(identifier.trim(), password);
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          'Authentication failed. Verify your administrator credentials.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-obsidian px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-surface p-8 shadow-2xl">
        <div className="mb-6 flex items-center gap-3">
          <div className="rounded-xl bg-sky-400/15 p-2.5 text-sky-400">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold">AirBeats Admin Console</h1>
            <p className="text-xs text-slate-400">Restricted to ROLE_ADMIN operators</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              Admin Email or Username
            </label>
            <input
              type="text"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-obsidian px-3.5 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none"
              placeholder="admin@airbeats.app"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-obsidian px-3.5 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none"
              placeholder="••••••••••••"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-full bg-sky-400 py-2.5 text-sm font-extrabold text-obsidian hover:brightness-110 transition disabled:opacity-50"
          >
            {submitting ? 'Verifying...' : 'Sign In to Admin Console'}
          </button>
        </form>

        <div className="mt-6 text-center">
          <Link to="/" className="text-xs font-semibold text-slate-400 hover:text-white">
            ← Back to AirBeats Mobile Landing Page
          </Link>
        </div>
      </div>
    </div>
  );
}
