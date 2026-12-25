'use client';

import { useEffect, useState } from 'react';
import { Server, Plus, Star, Pencil, Trash2, CheckCircle2, AlertCircle, X, Loader2, Shield, Copy, Check, ExternalLink } from 'lucide-react';
import { buildCommonAudiencePath, buildCommonTranslatorPath } from '@/lib/utils/event-links';

export interface LiveKitConfigItem {
  id: string;
  name: string;
  url: string;
  apiKey: string;
  isDefault: boolean;
  hasSecret: boolean;
}

interface AdminEventRow {
  id: string;
  title: string;
  status: string;
  organizationId: string;
  organizationName: string;
  organizationLiveKitConfigId: string | null;
  livekit_config_id: string | null;
}

interface LiveKitConfigsPanelProps {
  onConfigsChange?: (configs: LiveKitConfigItem[]) => void;
}

export default function LiveKitConfigsPanel({ onConfigsChange }: LiveKitConfigsPanelProps) {
  const [configs, setConfigs] = useState<LiveKitConfigItem[]>([]);
  const [events, setEvents] = useState<AdminEventRow[]>([]);
  const [envFallback, setEnvFallback] = useState<{ configured: boolean; url: string | null } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Add / Edit modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingConfig, setEditingConfig] = useState<LiveKitConfigItem | null>(null);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [apiSecret, setApiSecret] = useState('');
  const [isDefault, setIsDefault] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [updatingEventId, setUpdatingEventId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyLink = async (path: string, key: string) => {
    const fullUrl = typeof window !== 'undefined' ? `${window.location.origin}${path}` : path;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      window.prompt('Copy link:', fullUrl);
    }
  };

  const loadConfigs = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch('/api/admin/livekit-configs', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || 'Failed to load LiveKit servers.');
        return;
      }
      const list: LiveKitConfigItem[] = data.configs || [];
      setConfigs(list);
      setEvents(data.events || []);
      setEnvFallback(data.envFallback || null);
      onConfigsChange?.(list);
    } catch (err: any) {
      setError(err.message || 'Failed to load LiveKit servers.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConfigs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const flashSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const openAddModal = () => {
    setEditingConfig(null);
    setName('');
    setUrl('');
    setApiKey('');
    setApiSecret('');
    setIsDefault(configs.length === 0);
    setError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (cfg: LiveKitConfigItem) => {
    setEditingConfig(cfg);
    setName(cfg.name);
    setUrl(cfg.url);
    setApiKey(cfg.apiKey);
    setApiSecret(''); // write-only: blank keeps existing secret
    setIsDefault(cfg.isDefault);
    setError(null);
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim() || !url.trim() || !apiKey.trim()) {
      setError('Name, URL, and API Key are required.');
      return;
    }
    if (!/^wss?:\/\//i.test(url.trim())) {
      setError('URL must start with ws:// or wss://.');
      return;
    }
    if (!editingConfig && !apiSecret.trim()) {
      setError('API Secret is required when adding a new LiveKit server.');
      return;
    }

    setSaving(true);
    try {
      const endpoint = editingConfig
        ? `/api/admin/livekit-configs/${editingConfig.id}`
        : '/api/admin/livekit-configs';
      const method = editingConfig ? 'PATCH' : 'POST';
      const payload: Record<string, any> = {
        name: name.trim(),
        url: url.trim(),
        apiKey: apiKey.trim(),
      };
      if (apiSecret.trim()) payload.apiSecret = apiSecret.trim();
      if (!editingConfig) payload.isDefault = isDefault;

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || 'Failed to save LiveKit server.');
        return;
      }

      setIsModalOpen(false);
      await loadConfigs();
      flashSuccess(data.message || 'LiveKit server saved.');
    } catch (err: any) {
      setError(err.message || 'Failed to save LiveKit server.');
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (cfg: LiveKitConfigItem) => {
    setBusyId(cfg.id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/livekit-configs/${cfg.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'set_default' }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || 'Failed to set default server.');
        return;
      }
      await loadConfigs();
      flashSuccess(data.message || `${cfg.name} set as default.`);
    } catch (err: any) {
      setError(err.message || 'Failed to set default server.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (cfg: LiveKitConfigItem) => {
    if (!window.confirm(`Delete LiveKit server "${cfg.name}"? Mapped orgs/events will fall back to default.`)) {
      return;
    }
    setBusyId(cfg.id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/livekit-configs/${cfg.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || 'Failed to delete LiveKit server.');
        return;
      }
      await loadConfigs();
      flashSuccess(`Deleted "${cfg.name}".`);
    } catch (err: any) {
      setError(err.message || 'Failed to delete LiveKit server.');
    } finally {
      setBusyId(null);
    }
  };

  const handleEventRoutingChange = async (eventId: string, configId: string) => {
    setUpdatingEventId(eventId);
    setError(null);
    try {
      const res = await fetch(`/api/admin/events/${eventId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ livekit_config_id: configId || null }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || 'Failed to update event LiveKit server.');
        return;
      }
      setEvents((prev) =>
        prev.map((ev) => (ev.id === eventId ? { ...ev, livekit_config_id: configId || null } : ev))
      );
      flashSuccess(data.message || 'Event LiveKit routing updated.');
    } catch (err: any) {
      setError(err.message || 'Failed to update event LiveKit server.');
    } finally {
      setUpdatingEventId(null);
    }
  };

  const maskKey = (key: string) => {
    if (!key) return '—';
    if (key.length <= 6) return `${key.slice(0, 2)}•••`;
    return `${key.slice(0, 4)}••••${key.slice(-3)}`;
  };

  const configNameById = (id: string | null) =>
    id ? configs.find((c) => c.id === id)?.name || 'Unknown' : null;

  return (
    <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight flex items-center space-x-2">
            <Server className="w-5 h-5 text-amber-400" />
            <span>LiveKit Server Configurations</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Manage multiple self-hosted or cloud LiveKit endpoints. Precedence: Event override → Organization mapping → Default → Environment variable.
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-xl flex items-center space-x-1.5 transition whitespace-nowrap shadow-lg shadow-amber-500/20"
        >
          <Plus className="w-4 h-4" />
          <span>Add LiveKit Server</span>
        </button>
      </div>

      {successMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center space-x-2 text-emerald-300 text-xs">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {error && !isModalOpen && (
        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 flex items-center space-x-2 text-red-300 text-xs">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {envFallback && (
        <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center space-x-2 text-slate-300">
            <Shield className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              <strong>Environment Fallback:</strong>{' '}
              {envFallback.configured ? (
                <span className="font-mono text-emerald-400">{envFallback.url}</span>
              ) : (
                <span className="text-amber-400">Not configured</span>
              )}
            </span>
          </div>
          <span className="text-[11px] text-slate-500">
            {configs.length === 0 ? 'Currently active for all events' : 'Used only if no DB default exists'}
          </span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-8 text-xs text-slate-400 space-x-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading LiveKit server configs...</span>
        </div>
      ) : configs.length === 0 ? (
        <div className="p-6 text-center rounded-xl border border-dashed border-slate-800 text-xs text-slate-400">
          No database LiveKit servers configured yet. Click <strong>Add LiveKit Server</strong> to register self-hosted nodes or backup failover servers.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 uppercase tracking-wider text-[10px]">
                <th className="py-2.5 pr-4">Server Name</th>
                <th className="py-2.5 pr-4">WebSocket URL</th>
                <th className="py-2.5 pr-4">API Key</th>
                <th className="py-2.5 pr-4">Role</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {configs.map((cfg) => (
                <tr key={cfg.id} className="hover:bg-slate-800/30 transition">
                  <td className="py-3 pr-4 font-bold text-white whitespace-nowrap">{cfg.name}</td>
                  <td className="py-3 pr-4 font-mono text-emerald-300 whitespace-nowrap">{cfg.url}</td>
                  <td className="py-3 pr-4 font-mono text-slate-400 whitespace-nowrap">
                    {maskKey(cfg.apiKey)}
                    <span className="ml-2 text-[10px] text-slate-500 font-sans">Secret stored</span>
                  </td>
                  <td className="py-3 pr-4 whitespace-nowrap">
                    {cfg.isDefault ? (
                      <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-bold">
                        <Star className="w-3 h-3 fill-amber-400" />
                        <span>DEFAULT</span>
                      </span>
                    ) : (
                      <span className="text-[10px] text-slate-500">Secondary</span>
                    )}
                  </td>
                  <td className="py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center space-x-2">
                      {!cfg.isDefault && (
                        <button
                          type="button"
                          disabled={busyId === cfg.id}
                          onClick={() => handleSetDefault(cfg)}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-amber-500/20 text-amber-300 border border-slate-700 hover:border-amber-500/40 text-[11px] font-semibold transition"
                        >
                          Set Default
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditModal(cfg)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition"
                        title="Edit server config"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={cfg.isDefault || busyId === cfg.id}
                        onClick={() => handleDelete(cfg)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-red-500/20 text-red-400 border border-slate-700 hover:border-red-500/40 transition disabled:opacity-40 disabled:cursor-not-allowed"
                        title={cfg.isDefault ? 'Set another default before deleting' : 'Delete server config'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Per-event share links & LiveKit failover override table */}
      {events.length > 0 && (
        <div className="pt-4 border-t border-slate-800 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-white">Event Share Links &amp; LiveKit Overrides</h3>
            <p className="text-[11px] text-slate-400">
              Copy the common audience or password-protected translator portal link for any event, or override its LiveKit server.
            </p>
          </div>
          <div className="overflow-x-auto max-h-72 overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 uppercase tracking-wider text-[10px]">
                  <th className="py-2 pr-4">Event</th>
                  <th className="py-2 pr-4">Organization</th>
                  <th className="py-2 pr-4">Common Links</th>
                  {configs.length > 0 && <th className="py-2">LiveKit Server</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {events.map((ev) => {
                  const inheritedLabel = configNameById(ev.organizationLiveKitConfigId)
                    ? `Inherit Org (${configNameById(ev.organizationLiveKitConfigId)})`
                    : 'Inherit Org / Platform Default';
                  const audPath = buildCommonAudiencePath({ id: ev.id, title: ev.title });
                  const trnPath = buildCommonTranslatorPath({ id: ev.id, title: ev.title });
                  return (
                    <tr key={ev.id}>
                      <td className="py-2.5 pr-4 font-semibold text-slate-200 whitespace-nowrap">{ev.title}</td>
                      <td className="py-2.5 pr-4 text-slate-400 whitespace-nowrap">{ev.organizationName}</td>
                      <td className="py-2.5 pr-4 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => copyLink(trnPath, `trn-${ev.id}`)}
                            title={`Copy Translator Portal Link: ${trnPath}`}
                            className="px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-[10px] font-semibold inline-flex items-center space-x-1 transition"
                          >
                            {copiedKey === `trn-${ev.id}` ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                            <span>{copiedKey === `trn-${ev.id}` ? 'Copied!' : 'Translator Link'}</span>
                          </button>
                          <a
                            href={trnPath}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Open Translator Portal"
                            className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 transition"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </a>
                          <button
                            type="button"
                            onClick={() => copyLink(audPath, `aud-${ev.id}`)}
                            title={`Copy Common Audience Link: ${audPath}`}
                            className="px-2 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-[10px] font-semibold inline-flex items-center space-x-1 transition"
                          >
                            {copiedKey === `aud-${ev.id}` ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                            <span>{copiedKey === `aud-${ev.id}` ? 'Copied!' : 'Audience Link'}</span>
                          </button>
                          <a
                            href={audPath}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Open Audience Language Selector"
                            className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 transition"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </td>
                      {configs.length > 0 && (
                        <td className="py-2.5">
                          <select
                            value={ev.livekit_config_id || ''}
                            disabled={updatingEventId === ev.id}
                            onChange={(e) => handleEventRoutingChange(ev.id, e.target.value)}
                            className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-200 focus:outline-none focus:border-amber-500"
                          >
                            <option value="">{inheritedLabel}</option>
                            {configs.map((cfg) => (
                              <option key={cfg.id} value={cfg.id}>
                                {cfg.name} ({cfg.url})
                              </option>
                            ))}
                          </select>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
              <h3 className="text-base font-bold text-white">
                {editingConfig ? 'Edit LiveKit Server' : 'Add LiveKit Server'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-4 text-xs">
              {error && (
                <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="font-semibold text-slate-300">Server Name</label>
                <input
                  type="text"
                  placeholder="e.g. India Droplet Primary"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-100 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-slate-300">WebSocket URL</label>
                <input
                  type="text"
                  placeholder="wss://lk.vocnix.site"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 font-mono text-slate-100 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-slate-300">API Key</label>
                <input
                  type="text"
                  placeholder="APIxxxxxxxx"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 font-mono text-slate-100 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-slate-300">
                  API Secret{' '}
                  {editingConfig && (
                    <span className="text-slate-500 font-normal">(leave blank to keep existing)</span>
                  )}
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  placeholder={editingConfig ? '••••••••••••' : 'Paste plaintext API secret'}
                  value={apiSecret}
                  onChange={(e) => setApiSecret(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 font-mono text-slate-100 focus:outline-none focus:border-amber-500"
                />
              </div>

              {!editingConfig && configs.length > 0 && (
                <label className="flex items-center space-x-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isDefault}
                    onChange={(e) => setIsDefault(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-700 bg-slate-950 text-amber-500 focus:ring-amber-500"
                  />
                  <span>Set as platform default server</span>
                </label>
              )}

              <div className="flex items-center justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold flex items-center space-x-1.5 disabled:opacity-60"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingConfig ? 'Save Changes' : 'Add Server'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
