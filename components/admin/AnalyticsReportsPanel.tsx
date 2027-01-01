'use client';

import { useEffect, useState, useCallback } from 'react';
import {
  BarChart3,
  Download,
  RefreshCw,
  Users,
  MapPin,
  Globe,
  Calendar,
  Building,
  Smartphone,
  AlertCircle,
  Loader2,
} from 'lucide-react';

interface AnalyticsReport {
  filters: {
    organizationId: string | null;
    eventId: string | null;
    startDate: string | null;
    endDate: string | null;
  };
  organizations: Array<{ id: string; name: string }>;
  events: Array<{ id: string; title: string; organizationId: string; organizationName: string }>;
  summary: {
    uniqueAttendees: number;
    totalSessions: number;
    eventsWithActivity: number;
    locationsCount: number;
    languagesCount: number;
    topLocation: string | null;
    topLanguage: string | null;
  };
  byEventLanguage: Array<{
    eventId: string;
    eventTitle: string;
    organizationId: string;
    organizationName: string;
    languageName: string;
    languageCode: string;
    uniqueAttendees: number;
    totalSessions: number;
    locationsCount: number;
  }>;
  byLocation: Array<{
    location: string;
    uniqueAttendees: number;
    totalSessions: number;
    languages: string[];
  }>;
  byDevice: Array<{
    deviceType: string;
    uniqueAttendees: number;
    totalSessions: number;
  }>;
  byBrowser: Array<{
    browserName: string;
    uniqueAttendees: number;
  }>;
  dailyTrend: Array<{
    date: string;
    uniqueAttendees: number;
    totalSessions: number;
  }>;
  recentSessions: Array<{
    id: string;
    joinedAt: string;
    leftAt: string | null;
    organizationName: string;
    eventTitle: string;
    languageName: string;
    languageCode: string;
    location: string;
    ipAddress: string | null;
    deviceType: string;
    deviceModel: string | null;
    browserName: string;
    osName: string | null;
  }>;
  migrationRequired: boolean;
  truncated: boolean;
}

function formatDateInput(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function escapeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export default function AnalyticsReportsPanel() {
  const [organizationId, setOrganizationId] = useState<string>('');
  const [eventId, setEventId] = useState<string>('');
  const [startDate, setStartDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 29);
    return formatDateInput(d);
  });
  const [endDate, setEndDate] = useState<string>(() => formatDateInput(new Date()));

  const [report, setReport] = useState<AnalyticsReport | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<'events' | 'locations' | 'devices' | 'sessions'>('events');

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (organizationId) qs.set('organizationId', organizationId);
      if (eventId) qs.set('eventId', eventId);
      if (startDate) qs.set('startDate', startDate);
      if (endDate) qs.set('endDate', endDate);

      const res = await fetch(`/api/admin/reports?${qs.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to load analytics report');
      }
      setReport(data.report);
    } catch (err: any) {
      setError(err?.message || 'Failed to load analytics report');
    } finally {
      setLoading(false);
    }
  }, [organizationId, eventId, startDate, endDate]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const applyPreset = (preset: 'today' | '7d' | '30d' | '90d' | 'all') => {
    if (preset === 'all') {
      setStartDate('');
      setEndDate('');
      return;
    }
    const end = new Date();
    const start = new Date();
    if (preset === '7d') start.setDate(end.getDate() - 6);
    if (preset === '30d') start.setDate(end.getDate() - 29);
    if (preset === '90d') start.setDate(end.getDate() - 89);
    setStartDate(formatDateInput(start));
    setEndDate(formatDateInput(end));
  };

  const handleOrgChange = (nextOrgId: string) => {
    setOrganizationId(nextOrgId);
    setEventId('');
  };

  const handleExportCsv = () => {
    if (!report) return;
    const headers = [
      'Joined At (UTC)',
      'Organization',
      'Event',
      'Language',
      'Language Code',
      'Location',
      'IP',
      'Device Type',
      'Device Model',
      'Browser',
      'OS',
    ];
    const rows = report.recentSessions.map((s) => [
      s.joinedAt,
      s.organizationName,
      s.eventTitle,
      s.languageName,
      s.languageCode,
      s.location,
      s.ipAddress || '',
      s.deviceType,
      s.deviceModel || '',
      s.browserName,
      s.osName || '',
    ]);
    const csv = [headers, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vocnix_attendance_report_${startDate || 'all'}_to_${endDate || 'now'}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const maxDaily = report ? Math.max(1, ...report.dailyTrend.map((d) => d.uniqueAttendees)) : 1;
  const maxLoc = report ? Math.max(1, ...report.byLocation.map((l) => l.uniqueAttendees)) : 1;

  return (
    <section className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white tracking-tight">
              Audience Analytics & Attendance Reports
            </h2>
            <p className="text-xs text-slate-400">
              Explore unique attendees by organization, event, date range, location, and language.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!report || report.recentSessions.length === 0}
            className="px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-40 text-emerald-300 border border-emerald-500/30 text-xs font-semibold flex items-center space-x-1.5 transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={fetchReport}
            disabled={loading}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 border border-slate-700 text-xs font-semibold flex items-center space-x-1.5 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 bg-slate-950/60 border border-slate-800/80 rounded-xl p-3.5">
        <div className="space-y-1">
          <label className="text-[11px] font-semibold text-slate-400 flex items-center space-x-1">
            <Building className="w-3 h-3" />
            <span>Organization</span>
          </label>
          <select
            value={organizationId}
            onChange={(e) => handleOrgChange(e.target.value)}
            className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
          >
            <option value="">All Organizations</option>
            {(report?.organizations || []).map((org) => (
              <option key={org.id} value={org.id}>
                {org.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label className="text-[11px] font-semibold text-slate-400 flex items-center space-x-1">
            <Globe className="w-3 h-3" />
            <span>Event</span>
          </label>
          <select
            value={eventId}
            onChange={(e) => setEventId(e.target.value)}
            className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
          >
            <option value="">All Events</option>
            {(report?.events || []).map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}{!organizationId ? ` (${ev.organizationName})` : ''}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label className="text-[11px] font-semibold text-slate-400 flex items-center space-x-1">
            <Calendar className="w-3 h-3" />
            <span>From Date</span>
          </label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[11px] font-semibold text-slate-400 flex items-center space-x-1">
            <Calendar className="w-3 h-3" />
            <span>To Date</span>
          </label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="md:col-span-2 xl:col-span-4 flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-[10px] uppercase tracking-wider text-slate-500 mr-1">Quick Range:</span>
          {(
            [
              ['today', 'Today'],
              ['7d', 'Last 7d'],
              ['30d', 'Last 30d'],
              ['90d', 'Last 90d'],
              ['all', 'All Time'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => applyPreset(key)}
              className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[11px] font-medium text-slate-300 hover:text-white transition"
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Notices / Errors */}
      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-200 text-xs flex items-center space-x-2">
          <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {report?.migrationRequired && (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex items-start space-x-2">
          <AlertCircle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
          <span>
            Showing attendance counts only. Run <code className="font-mono text-amber-100">supabase/migrations/013_audience_device_tracking.sql</code> in Supabase to populate Location, Device, Browser, and OS columns.
          </span>
        </div>
      )}

      {report?.truncated && (
        <div className="p-2.5 rounded-xl bg-blue-500/10 border border-blue-500/30 text-blue-200 text-[11px]">
          Showing the latest 10,000 matching sessions. Narrow your date range or select a specific event for complete precision.
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Unique Attendees</span>
            <Users className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-white tabular-nums">
            {loading && !report ? '—' : report?.summary.uniqueAttendees ?? 0}
          </div>
          <div className="text-[11px] text-slate-500">
            {report?.summary.totalSessions ?? 0} total joins
          </div>
        </div>

        <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Events With Activity</span>
            <Calendar className="w-3.5 h-3.5 text-blue-400" />
          </div>
          <div className="text-2xl font-black text-white tabular-nums">
            {loading && !report ? '—' : report?.summary.eventsWithActivity ?? 0}
          </div>
          <div className="text-[11px] text-slate-500">
            {report?.summary.languagesCount ?? 0} languages
          </div>
        </div>

        <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Top Location</span>
            <MapPin className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <div className="text-sm sm:text-base font-bold text-white truncate" title={report?.summary.topLocation || ''}>
            {loading && !report ? '—' : report?.summary.topLocation || 'No data'}
          </div>
          <div className="text-[11px] text-slate-500">
            {report?.summary.locationsCount ?? 0} known locations
          </div>
        </div>

        <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Top Language</span>
            <Globe className="w-3.5 h-3.5 text-purple-400" />
          </div>
          <div className="text-sm sm:text-base font-bold text-white truncate">
            {loading && !report ? '—' : report?.summary.topLanguage || 'No data'}
          </div>
          <div className="text-[11px] text-slate-500">Most attended channel</div>
        </div>
      </div>

      {/* Daily Trend Mini-Bar Strip */}
      {report && report.dailyTrend.length > 0 && (
        <div className="bg-slate-950/50 border border-slate-800/80 rounded-xl p-4 space-y-2.5">
          <div className="text-xs font-semibold text-slate-300">Daily Unique Attendees</div>
          <div className="flex items-end gap-1 h-20 overflow-x-auto pb-1">
            {report.dailyTrend.map((d) => {
              const pct = Math.max(8, Math.round((d.uniqueAttendees / maxDaily) * 100));
              return (
                <div
                  key={d.date}
                  className="flex flex-col items-center justify-end h-full min-w-[20px] flex-1 group"
                  title={`${d.date}: ${d.uniqueAttendees} unique (${d.totalSessions} joins)`}
                >
                  <div
                    className="w-full max-w-[28px] rounded-t bg-emerald-500/70 group-hover:bg-emerald-400 transition"
                    style={{ height: `${pct}%` }}
                  />
                  <span className="text-[9px] font-mono text-slate-500 mt-1">
                    {d.date.slice(5)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Breakdown Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-3">
        {(
          [
            ['events', `By Event & Language (${report?.byEventLanguage.length ?? 0})`, Globe],
            ['locations', `By Location (${report?.byLocation.length ?? 0})`, MapPin],
            ['devices', `By Device & Browser`, Smartphone],
            ['sessions', `Recent Sessions (${report?.recentSessions.length ?? 0})`, Users],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveView(key)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center space-x-1.5 border transition ${
              activeView === key
                ? 'bg-blue-500/20 border-blue-500/40 text-blue-200'
                : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Breakdown Content */}
      {loading && !report ? (
        <div className="py-10 flex items-center justify-center space-x-2 text-slate-400 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-blue-400" />
          <span>Loading analytics report...</span>
        </div>
      ) : !report || report.summary.totalSessions === 0 ? (
        <div className="py-10 text-center text-slate-500 text-sm">
          No attendee sessions found for the selected organization, event, and date range.
        </div>
      ) : activeView === 'events' ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-slate-400 border-b border-slate-800">
                <th className="py-2.5 pr-3 font-semibold">Organization</th>
                <th className="py-2.5 px-3 font-semibold">Event</th>
                <th className="py-2.5 px-3 font-semibold">Language</th>
                <th className="py-2.5 px-3 font-semibold text-right">Unique Users</th>
                <th className="py-2.5 px-3 font-semibold text-right">Total Joins</th>
                <th className="py-2.5 pl-3 font-semibold text-right">Locations</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {report.byEventLanguage.map((row) => (
                <tr key={`${row.eventId}-${row.languageCode}`} className="hover:bg-slate-800/30">
                  <td className="py-2.5 pr-3 text-slate-300">{row.organizationName}</td>
                  <td className="py-2.5 px-3 font-semibold text-white">{row.eventTitle}</td>
                  <td className="py-2.5 px-3">
                    <span className="inline-flex items-center space-x-1.5 px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-emerald-300 font-medium">
                      <span>{row.languageName}</span>
                      <span className="font-mono text-[10px] text-slate-400 uppercase">
                        {row.languageCode}
                      </span>
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold text-white tabular-nums">
                    {row.uniqueAttendees}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-400 tabular-nums">
                    {row.totalSessions}
                  </td>
                  <td className="py-2.5 pl-3 text-right text-slate-300 tabular-nums">
                    {row.locationsCount}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : activeView === 'locations' ? (
        <div className="space-y-2.5">
          {report.byLocation.map((loc) => {
            const pct = Math.max(4, Math.round((loc.uniqueAttendees / maxLoc) * 100));
            return (
              <div
                key={loc.location}
                className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-3 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center space-x-2 min-w-0">
                    <MapPin className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                    <span className="font-semibold text-white truncate">{loc.location}</span>
                    <span className="text-[10px] text-slate-400">
                      ({loc.languages.join(', ')})
                    </span>
                  </div>
                  <div className="text-slate-300 tabular-nums font-mono text-[11px]">
                    <strong className="text-white">{loc.uniqueAttendees}</strong> unique • {loc.totalSessions} joins
                  </div>
                </div>
                <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div className="h-full bg-amber-400/80 rounded-full" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      ) : activeView === 'devices' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-4 space-y-2">
            <div className="text-xs font-semibold text-slate-300">By Device Type</div>
            {report.byDevice.map((d) => (
              <div key={d.deviceType} className="flex items-center justify-between text-xs py-1 border-b border-slate-800/60 last:border-0">
                <span className="capitalize text-slate-200">{d.deviceType}</span>
                <span className="font-mono text-slate-400 tabular-nums">
                  <strong className="text-white">{d.uniqueAttendees}</strong> unique ({d.totalSessions} joins)
                </span>
              </div>
            ))}
          </div>
          <div className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-4 space-y-2">
            <div className="text-xs font-semibold text-slate-300">Top Browsers</div>
            {report.byBrowser.map((b) => (
              <div key={b.browserName} className="flex items-center justify-between text-xs py-1 border-b border-slate-800/60 last:border-0">
                <span className="text-slate-200">{b.browserName}</span>
                <span className="font-mono font-bold text-white tabular-nums">{b.uniqueAttendees}</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-slate-900">
              <tr className="text-slate-400 border-b border-slate-800">
                <th className="py-2 pr-3 font-semibold">Joined</th>
                <th className="py-2 px-2 font-semibold">Org / Event</th>
                <th className="py-2 px-2 font-semibold">Language</th>
                <th className="py-2 px-2 font-semibold">Location</th>
                <th className="py-2 px-2 font-semibold">Device</th>
                <th className="py-2 pl-2 font-semibold">Browser / OS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {report.recentSessions.map((s) => (
                <tr key={s.id} className="hover:bg-slate-800/30">
                  <td className="py-2 pr-3 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                    {new Date(s.joinedAt).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                  <td className="py-2 px-2">
                    <div className="font-semibold text-white">{s.eventTitle}</div>
                    <div className="text-[10px] text-slate-400">{s.organizationName}</div>
                  </td>
                  <td className="py-2 px-2 text-emerald-300 font-medium whitespace-nowrap">
                    {s.languageName}
                  </td>
                  <td className="py-2 px-2 text-slate-200">
                    <div>{s.location}</div>
                    {s.ipAddress && (
                      <div className="text-[10px] font-mono text-slate-500">{s.ipAddress}</div>
                    )}
                  </td>
                  <td className="py-2 px-2 text-slate-300 whitespace-nowrap">
                    <span className="capitalize">{s.deviceType}</span>
                    {s.deviceModel && (
                      <div className="text-[10px] text-slate-500">{s.deviceModel}</div>
                    )}
                  </td>
                  <td className="py-2 pl-2 text-slate-300 whitespace-nowrap">
                    <div>{s.browserName}</div>
                    {s.osName && <div className="text-[10px] text-slate-500">{s.osName}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
