import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Disc3,
  LogOut,
  Music,
  ShieldAlert,
  Trash2,
  Users,
} from 'lucide-react';
import { webAdminApi } from '../api/adminApi';
import { useWebAuth } from '../context/AuthContext';

const TABS = [
  { id: 'overview', label: 'Metrics', icon: Activity },
  { id: 'catalog', label: 'Catalog Tracks', icon: Music },
  { id: 'users', label: 'Users & Roles', icon: Users },
  { id: 'audit', label: 'Security Audit Logs', icon: ShieldAlert },
];

export function AdminConsolePage() {
  const { user, logout } = useWebAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [metrics, setMetrics] = useState(null);
  const [users, setUsers] = useState([]);
  const [tracks, setTracks] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [severityFilter, setSeverityFilter] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const [trackForm, setTrackForm] = useState({
    title: '',
    artistName: '',
    albumName: '',
    genre: '',
    streamUrl: '',
    durationMs: 180000,
    premiumOnly: true,
  });

  const loadAll = useCallback(async () => {
    try {
      const [m, u, t, logs] = await Promise.all([
        webAdminApi.getMetrics(),
        webAdminApi.listUsers(0, 40),
        webAdminApi.listTracks(0, 40),
        webAdminApi.listAuditLogs(severityFilter || undefined, 0, 40),
      ]);
      setMetrics(m);
      setUsers(u.content || []);
      setTracks(t.content || []);
      setAuditLogs(logs.content || []);
    } catch {
      setStatusMessage('Failed to load one or more admin datasets.');
    }
  }, [severityFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handlePublishTrack = async (e) => {
    e.preventDefault();
    setStatusMessage('');
    try {
      await webAdminApi.createTrack({
        ...trackForm,
        durationMs: Number(trackForm.durationMs) || 180000,
        explicitContent: false,
      });
      setTrackForm({
        title: '',
        artistName: '',
        albumName: '',
        genre: '',
        streamUrl: '',
        durationMs: 180000,
        premiumOnly: true,
      });
      setStatusMessage('Catalog track published to Oracle DB.');
      await loadAll();
    } catch (err) {
      setStatusMessage(err.response?.data?.message || 'Unable to publish track.');
    }
  };

  const handleDeleteTrack = async (trackId) => {
    try {
      await webAdminApi.deleteTrack(trackId);
      setStatusMessage('Track removed from catalog.');
      await loadAll();
    } catch {
      setStatusMessage('Unable to delete track.');
    }
  };

  const handleTierToggle = async (target, nextPremium, nextAdmin) => {
    try {
      await webAdminApi.updateUserTier(target.publicId, nextPremium, nextAdmin);
      setStatusMessage(`Updated roles for @${target.username}.`);
      await loadAll();
    } catch (err) {
      setStatusMessage(err.response?.data?.message || 'Unable to update user roles.');
    }
  };

  const handleStatusToggle = async (target) => {
    try {
      await webAdminApi.updateUserStatus(target.publicId, !target.active, true);
      setStatusMessage(`Updated account status for @${target.username}.`);
      await loadAll();
    } catch (err) {
      setStatusMessage(err.response?.data?.message || 'Unable to update account status.');
    }
  };

  return (
    <div className="min-h-screen bg-obsidian text-slate-100">
      <header className="border-b border-slate-800 bg-surface px-6 py-4">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <div className="flex items-center gap-3">
            <Disc3 className="h-6 w-6 text-emeraldBeat" />
            <span className="font-extrabold">AirBeats</span>
            <span className="rounded-full border border-sky-400/40 bg-sky-400/10 px-2.5 py-0.5 text-[11px] font-bold text-sky-300">
              WEB ADMIN CONSOLE
            </span>
          </div>

          <div className="flex items-center gap-4 text-sm">
            <Link to="/" className="text-slate-400 hover:text-white">
              Landing Page
            </Link>
            <span className="text-slate-400">@{user?.username}</span>
            <button
              onClick={logout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs font-bold text-red-300 hover:bg-red-500/20"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-6 py-8">
        <div className="mb-6 flex flex-wrap gap-2">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
                  active
                    ? 'bg-sky-400 text-obsidian'
                    : 'border border-slate-800 bg-surface text-slate-300 hover:border-slate-600'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {statusMessage && (
          <div className="mb-6 rounded-xl border border-emeraldBeat/40 bg-emeraldBeat/10 px-4 py-2.5 text-xs font-semibold text-emeraldBeat">
            {statusMessage}
          </div>
        )}

        {activeTab === 'overview' && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <MetricCard label="Total Users" value={metrics?.totalUsers ?? 0} />
            <MetricCard label="Active Subscriptions" value={metrics?.activeSubscriptions ?? 0} />
            <MetricCard
              label="Total Revenue"
              value={`$${((metrics?.totalRevenueCents ?? 0) / 100).toFixed(2)}`}
            />
            <MetricCard label="Catalog Tracks" value={metrics?.totalTracks ?? 0} />
            <MetricCard label="User Playlists" value={metrics?.totalPlaylists ?? 0} />
          </div>
        )}

        {activeTab === 'catalog' && (
          <div className="grid gap-6 lg:grid-cols-3">
            <form
              onSubmit={handlePublishTrack}
              className="rounded-2xl border border-slate-800 bg-surface p-5 space-y-3 h-fit"
            >
              <h2 className="text-base font-bold">Publish Track</h2>
              <input
                required
                placeholder="Track Title"
                value={trackForm.title}
                onChange={(e) => setTrackForm({ ...trackForm, title: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-obsidian px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="Artist Name"
                value={trackForm.artistName}
                onChange={(e) => setTrackForm({ ...trackForm, artistName: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-obsidian px-3 py-2 text-sm"
              />
              <input
                placeholder="Album Name"
                value={trackForm.albumName}
                onChange={(e) => setTrackForm({ ...trackForm, albumName: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-obsidian px-3 py-2 text-sm"
              />
              <input
                placeholder="Genre"
                value={trackForm.genre}
                onChange={(e) => setTrackForm({ ...trackForm, genre: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-obsidian px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="HTTPS Stream Audio URL"
                value={trackForm.streamUrl}
                onChange={(e) => setTrackForm({ ...trackForm, streamUrl: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-obsidian px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={1000}
                placeholder="Duration (ms)"
                value={trackForm.durationMs}
                onChange={(e) => setTrackForm({ ...trackForm, durationMs: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-obsidian px-3 py-2 text-sm"
              />
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={trackForm.premiumOnly}
                  onChange={(e) => setTrackForm({ ...trackForm, premiumOnly: e.target.checked })}
                />
                Exclusive to Premium subscribers (320 kbps)
              </label>
              <button
                type="submit"
                className="w-full rounded-full bg-emeraldBeat py-2.5 text-sm font-extrabold text-obsidian hover:brightness-110"
              >
                Publish Track
              </button>
            </form>

            <div className="lg:col-span-2 rounded-2xl border border-slate-800 bg-surface overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-800 text-xs uppercase text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Title</th>
                    <th className="px-4 py-3">Artist</th>
                    <th className="px-4 py-3">Tier</th>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {tracks.map((t) => (
                    <tr key={t.id}>
                      <td className="px-4 py-3 font-semibold">{t.title}</td>
                      <td className="px-4 py-3 text-slate-400">{t.artistName}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                            t.premiumOnly
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-emeraldBeat/15 text-emeraldBeat'
                          }`}
                        >
                          {t.premiumOnly ? 'PREMIUM' : 'STANDARD'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-400">{t.externalSource}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => handleDeleteTrack(t.id)}
                          className="text-red-400 hover:text-red-300"
                          title="Delete track"
                        >
                          <Trash2 className="h-4 w-4 inline" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'users' && (
          <div className="rounded-2xl border border-slate-800 bg-surface overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 text-xs uppercase text-slate-400">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Roles</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {users.map((u) => {
                  const hasAdmin = u.roles.includes('ROLE_ADMIN');
                  return (
                    <tr key={u.publicId}>
                      <td className="px-4 py-3 font-semibold">
                        {u.displayName}{' '}
                        <span className="text-xs text-slate-400">@{u.username}</span>
                      </td>
                      <td className="px-4 py-3 text-slate-400">{u.email}</td>
                      <td className="px-4 py-3 text-xs text-sky-300 font-mono">
                        {u.roles.join(', ')}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {u.locked ? (
                          <span className="text-amber-400 font-bold">LOCKED</span>
                        ) : u.active ? (
                          <span className="text-emeraldBeat font-bold">ACTIVE</span>
                        ) : (
                          <span className="text-red-400 font-bold">SUSPENDED</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right space-x-2">
                        <button
                          onClick={() => handleTierToggle(u, !u.premium, undefined)}
                          className="rounded-lg border border-slate-700 bg-elevated px-2.5 py-1 text-xs font-semibold hover:border-slate-500"
                        >
                          {u.premium ? 'Revoke Premium' : 'Grant Premium'}
                        </button>
                        <button
                          onClick={() => handleTierToggle(u, u.premium, !hasAdmin)}
                          className="rounded-lg border border-sky-400/30 bg-sky-400/10 px-2.5 py-1 text-xs font-semibold text-sky-300 hover:bg-sky-400/20"
                        >
                          {hasAdmin ? 'Revoke Admin' : 'Make Admin'}
                        </button>
                        <button
                          onClick={() => handleStatusToggle(u)}
                          className="rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-xs font-semibold text-red-300 hover:bg-red-500/20"
                        >
                          {u.active ? 'Suspend' : 'Reactivate'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'audit' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-400">Filter Severity:</span>
              {['', 'INFO', 'WARN', 'CRITICAL'].map((sev) => (
                <button
                  key={sev || 'ALL'}
                  onClick={() => setSeverityFilter(sev)}
                  className={`rounded-lg px-3 py-1 text-xs font-bold ${
                    severityFilter === sev
                      ? 'bg-sky-400 text-obsidian'
                      : 'border border-slate-700 bg-surface text-slate-300'
                  }`}
                >
                  {sev || 'ALL'}
                </button>
              ))}
            </div>

            <div className="rounded-2xl border border-slate-800 bg-surface overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 uppercase text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Severity</th>
                    <th className="px-4 py-3">Event</th>
                    <th className="px-4 py-3">IP</th>
                    <th className="px-4 py-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {auditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                        No audit events recorded yet.
                      </td>
                    </tr>
                  ) : (
                    auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="px-4 py-3 text-slate-400 whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded px-2 py-0.5 font-bold ${
                              log.severity === 'CRITICAL'
                                ? 'bg-red-500/20 text-red-300'
                                : log.severity === 'WARN'
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-sky-500/15 text-sky-300'
                            }`}
                          >
                            {log.severity}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-slate-200">
                          {log.eventType}
                        </td>
                        <td className="px-4 py-3 text-slate-400">{log.ipAddress || '—'}</td>
                        <td className="px-4 py-3 text-slate-300">{log.details}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function MetricCard({ label, value }) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-surface p-5">
      <p className="text-xs font-semibold text-slate-400">{label}</p>
      <p className="mt-2 text-2xl font-black text-white">{value}</p>
    </div>
  );
}
