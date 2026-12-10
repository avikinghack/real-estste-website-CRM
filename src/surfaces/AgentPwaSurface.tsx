import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  MapPin,
  Phone,
  MessageSquare,
  Plus,
  RefreshCw,
  Wifi,
  WifiOff,
  CheckCircle2,
  Share2,
  CloudUpload,
  User,
} from 'lucide-react';
import { apiFetch, type SessionUser } from '../lib/api';
import { formatMoney, type CurrencyCode } from '../lib/i18n';
import {
  enqueueOfflineItem,
  flushOfflineQueue,
  listOfflineItems,
  type OfflineQueueItem,
} from '../lib/offlineQueue';
import { PWAInstallButton, useOnlineStatus } from '../hooks/usePWAInstall';

interface AgentData {
  agency: { name: string; defaultCurrency: string } | null;
  users: Array<{ id: string; fullName: string; monthlyRevenueTarget: string | null }>;
  properties: Array<{ id: string; referenceCode: string; title: string; price: string; currency: string }>;
  contacts: Array<{ id: string; fullName: string; phonePrimary: string }>;
  leads: Array<{ id: string; contactId: string; status: string; score: string; budgetMax: string | null }>;
  viewings: Array<{
    id: string;
    propertyId: string;
    contactId: string | null;
    scheduledStart: string;
    status: string;
    checkinLat: string | null;
    checkinLng: string | null;
  }>;
  deals: Array<{ id: string; primaryAgentId: string | null; stage: string; grossCommissionAmount: string }>;
}

interface AgentPwaSurfaceProps {
  session: SessionUser | null;
  currency: CurrencyCode;
}

export const AgentPwaSurface: React.FC<AgentPwaSurfaceProps> = ({ session, currency }) => {
  const browserOnline = useOnlineStatus();
  const [simulateOffline, setSimulateOffline] = useState(false);
  const effectiveOnline = browserOnline && !simulateOffline;

  const [tab, setTab] = useState<'schedule' | 'capture' | 'leads' | 'queue'>('schedule');
  const [data, setData] = useState<AgentData | null>(null);
  const [queue, setQueue] = useState<OfflineQueueItem[]>([]);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  // Field Note & On-Site Listing Capture forms
  const [noteBody, setNoteBody] = useState('');
  const [noteLeadId, setNoteLeadId] = useState('');
  const [draftForm, setDraftForm] = useState({
    title: '',
    listingType: 'sale',
    propertyCategory: 'apartment',
    price: '3200000',
    areaSqft: '1650',
    bedrooms: '2',
    notes: '',
  });

  const refreshQueue = useCallback(async () => {
    const items = await listOfflineItems();
    setQueue(items);
  }, []);

  const loadData = useCallback(async () => {
    try {
      const res = await apiFetch<AgentData>('/api/v1/crm/overview');
      setData(res);
    } catch {
      // Keep cached state when offline
    }
  }, []);

  useEffect(() => {
    loadData();
    refreshQueue();
  }, [loadData, refreshQueue, session?.userId]);

  const handleSyncNow = useCallback(async () => {
    if (!effectiveOnline) {
      setSyncMsg('Device is offline — items stay queued in IndexedDB until connection returns.');
      return;
    }
    setSyncing(true);
    try {
      const res = await flushOfflineQueue();
      await refreshQueue();
      if (res.synced > 0) {
        setSyncMsg(`Synced ${res.synced} queued field record(s) to PostgreSQL.`);
        await loadData();
      } else {
        setSyncMsg('All field records are up to date.');
      }
    } catch (err) {
      setSyncMsg(err instanceof Error ? err.message : 'Sync failed.');
    } finally {
      setSyncing(false);
    }
  }, [effectiveOnline, loadData, refreshQueue]);

  // Auto-sync whenever connectivity restores
  useEffect(() => {
    if (effectiveOnline && queue.length > 0) {
      handleSyncNow();
    }
  }, [effectiveOnline, queue.length, handleSyncNow]);

  const handleGpsCheckin = async (viewingId: string, propTitle: string) => {
    const finishCheckin = async (lat: number, lng: number) => {
      if (effectiveOnline) {
        try {
          await apiFetch(`/api/v1/crm/viewings/${viewingId}`, {
            method: 'PATCH',
            body: JSON.stringify({ checkinLat: lat.toFixed(6), checkinLng: lng.toFixed(6), status: 'checked_in' }),
          });
          setSyncMsg(`GPS Check-in saved to PostgreSQL (${lat.toFixed(4)}, ${lng.toFixed(4)}).`);
          await loadData();
          return;
        } catch {
          // fall through to offline queue
        }
      }
      await enqueueOfflineItem({
        type: 'gps_checkin',
        label: `GPS Check-In · ${propTitle}`,
        payload: { viewingId, lat: lat.toFixed(6), lng: lng.toFixed(6) },
      });
      await refreshQueue();
      setSyncMsg(`Saved GPS Check-In offline in IndexedDB (${lat.toFixed(4)}, ${lng.toFixed(4)}).`);
    };

    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => finishCheckin(pos.coords.latitude, pos.coords.longitude),
        () => finishCheckin(25.0869, 55.1466),
        { timeout: 3500 }
      );
    } else {
      await finishCheckin(25.0869, 55.1466);
    }
  };

  const handleQuickLog = async (contactId: string, leadId: string, channel: 'call' | 'whatsapp', contactName: string) => {
    const payload = {
      contactId,
      leadId,
      channel,
      subject: `1-Tap ${channel === 'call' ? 'Phone Call' : 'WhatsApp'} from Field App`,
      body: `Logged quick ${channel} outreach to ${contactName} via Agent Mobile PWA.`,
    };
    if (effectiveOnline) {
      await apiFetch('/api/v1/crm/communications', { method: 'POST', body: JSON.stringify(payload) });
      setSyncMsg(`Logged ${channel} with ${contactName} to PostgreSQL.`);
    } else {
      await enqueueOfflineItem({
        type: 'field_note',
        label: `${channel.toUpperCase()} Log · ${contactName}`,
        payload,
      });
      await refreshQueue();
      setSyncMsg(`Queued ${channel} log offline in IndexedDB.`);
    }
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteBody.trim()) return;
    const payload = {
      leadId: noteLeadId || undefined,
      channel: 'note',
      subject: 'On-Site Field Note',
      body: noteBody.trim(),
    };
    if (effectiveOnline) {
      await apiFetch('/api/v1/crm/communications', { method: 'POST', body: JSON.stringify(payload) });
      setSyncMsg('Field note saved directly to PostgreSQL.');
    } else {
      await enqueueOfflineItem({
        type: 'field_note',
        label: `Field Note: ${noteBody.slice(0, 32)}`,
        payload,
      });
      await refreshQueue();
      setSyncMsg('Field note stored in IndexedDB offline queue.');
    }
    setNoteBody('');
  };

  const handleSavePropertyDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftForm.title.trim()) return;
    const payload = {
      ...draftForm,
      currency: data?.agency?.defaultCurrency || 'AED',
      lat: '25.0869',
      lng: '55.1466',
    };
    if (effectiveOnline) {
      await apiFetch('/api/v1/crm/properties', {
        method: 'POST',
        body: JSON.stringify({ ...payload, status: 'draft', description: draftForm.notes || 'Field draft listing.' }),
      });
      setSyncMsg('On-site property draft saved to PostgreSQL.');
      await loadData();
    } else {
      await enqueueOfflineItem({
        type: 'property_draft',
        label: `Draft Listing · ${draftForm.title}`,
        payload,
      });
      await refreshQueue();
      setSyncMsg('On-site property draft saved locally in IndexedDB — will auto-sync when online.');
    }
    setDraftForm({ ...draftForm, title: '', notes: '' });
  };

  const propMap = new Map((data?.properties || []).map((p) => [p.id, p]));
  const contactMap = new Map((data?.contacts || []).map((c) => [c.id, c]));

  const currentUserRow = data?.users.find((u) => u.id === session?.userId);
  const monthlyTarget = Number(currentUserRow?.monthlyRevenueTarget || 450000);
  const achievedComm = (data?.deals || [])
    .filter((d) => d.stage === 'closed_won' || d.stage === 'mou' || d.stage === 'noc')
    .reduce((acc, d) => acc + Number(d.grossCommissionAmount || 0) * 0.55, 0);
  const targetPct = Math.min(100, Math.round((achievedComm / Math.max(1, monthlyTarget)) * 100));

  return (
    <div className="min-h-screen bg-[#F8F9FA] pb-24 md:pb-12">
      {/* Compact Field Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-slate-500 truncate">{data?.agency?.name || session?.agencyName || 'Field Workspace'}</div>
            <h1 className="text-base font-semibold text-slate-900 truncate">Agent Field App</h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSimulateOffline((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                effectiveOnline
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-amber-300 bg-amber-50 text-amber-800'
              }`}
            >
              {effectiveOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              <span>{effectiveOnline ? 'Online' : 'Offline Mode'}</span>
            </button>
            <PWAInstallButton compact />
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-6 space-y-6">
        {syncMsg && (
          <div className="p-3 rounded-xl bg-slate-900 text-white text-xs flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              {syncMsg}
            </span>
            <button type="button" onClick={() => setSyncMsg(null)} className="text-slate-400 hover:text-white">
              Dismiss
            </button>
          </div>
        )}

        {/* Personal Target Progress + Sync Summary */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2 bg-white border border-slate-200 rounded-2xl p-5 flex items-center justify-between gap-4">
            <div>
              <div className="text-xs text-slate-500">Monthly Commission Target · {session?.fullName}</div>
              <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-slate-900">
                {formatMoney(achievedComm, data?.agency?.defaultCurrency || 'AED', currency)}
                <span className="text-sm font-normal text-slate-500">
                  {' '}
                  / {formatMoney(monthlyTarget, data?.agency?.defaultCurrency || 'AED', currency)}
                </span>
              </div>
              <div className="mt-3 w-full max-w-sm h-2 bg-slate-100 rounded-full overflow-hidden">
                <div className="h-full bg-[#0D5C54] rounded-full transition-all" style={{ width: `${targetPct}%` }} />
              </div>
            </div>
            <div className="relative w-16 h-16 shrink-0">
              <svg viewBox="0 0 36 36" className="w-16 h-16 -rotate-90">
                <circle cx="18" cy="18" r="15.9" fill="none" stroke="#e2e8f0" strokeWidth="3.2" />
                <circle
                  cx="18"
                  cy="18"
                  r="15.9"
                  fill="none"
                  stroke="#0D5C54"
                  strokeWidth="3.2"
                  strokeDasharray={`${targetPct}, 100`}
                  strokeLinecap="round"
                />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center font-mono tabular-nums text-xs font-semibold text-slate-900">
                {targetPct}%
              </span>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between">
            <div>
              <div className="text-xs text-slate-500">IndexedDB Offline Queue</div>
              <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-slate-900">
                {queue.length} <span className="text-xs font-sans font-normal text-slate-500">pending</span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSyncNow}
              disabled={syncing}
              className="mt-3 w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#0D5C54] hover:bg-[#09443e] text-white text-xs font-medium transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'Syncing...' : 'Sync Queue Now'}</span>
            </button>
          </div>
        </div>

        {/* Desktop Tab Bar */}
        <div className="hidden md:flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
          {[
            { id: 'schedule', label: 'Today Viewings' },
            { id: 'capture', label: 'On-Site Draft & Notes' },
            { id: 'leads', label: 'Quick Call / WhatsApp' },
            { id: 'queue', label: `Offline Queue (${queue.length})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors ${
                tab === item.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* TAB 1: TODAY'S VIEWINGS & GPS CHECK-IN */}
        {tab === 'schedule' && (
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Viewing Schedule &amp; GPS Check-In</h2>
            {(data?.viewings || []).map((v) => {
              const prop = propMap.get(v.propertyId);
              const contact = v.contactId ? contactMap.get(v.contactId) : null;
              return (
                <div
                  key={v.id}
                  className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="text-xs font-mono tabular-nums text-slate-500">
                      {new Date(v.scheduledStart).toLocaleString()} · <span className="capitalize text-slate-800">{v.status.replace('_', ' ')}</span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900">{prop?.title || 'Scheduled Property Viewing'}</div>
                    <div className="text-xs text-slate-500">
                      Client: {contact?.fullName || 'Prospect'} · {prop?.referenceCode || ''}
                      {v.checkinLat ? ` · Checked in (${v.checkinLat}, ${v.checkinLng})` : ''}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleGpsCheckin(v.id, prop?.title || 'Viewing')}
                      className="min-h-[44px] px-3.5 rounded-xl bg-[#0D5C54] hover:bg-[#09443e] text-white text-xs font-medium inline-flex items-center gap-1.5"
                    >
                      <MapPin className="w-4 h-4" />
                      <span>GPS Check-In</span>
                    </button>
                    {prop && (
                      <a
                        href={`/api/v1/public/brochure/${prop.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-[44px] px-3 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-medium inline-flex items-center gap-1.5"
                      >
                        <Share2 className="w-4 h-4" />
                        <span>Brochure</span>
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 2: ON-SITE PROPERTY DRAFT & FIELD NOTES */}
        {tab === 'capture' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <form onSubmit={handleSavePropertyDraft} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3.5">
              <h2 className="text-sm font-semibold text-slate-900">New On-Site Property Draft</h2>
              <p className="text-xs text-slate-500">Works offline — stores in IndexedDB and syncs automatically to PostgreSQL.</p>
              <input
                required
                type="text"
                placeholder="Listing Title (e.g., Marina Gate 2BR High Floor)"
                value={draftForm.title}
                onChange={(e) => setDraftForm({ ...draftForm, title: e.target.value })}
                className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={draftForm.listingType}
                  onChange={(e) => setDraftForm({ ...draftForm, listingType: e.target.value })}
                  className="px-3 py-2.5 text-sm border border-slate-200 rounded-xl bg-white"
                >
                  <option value="sale">Sale</option>
                  <option value="rent">Rent</option>
                  <option value="off_plan">Off-Plan</option>
                </select>
                <input
                  type="number"
                  placeholder="Price"
                  value={draftForm.price}
                  onChange={(e) => setDraftForm({ ...draftForm, price: e.target.value })}
                  className="px-3 py-2.5 text-sm border border-slate-200 rounded-xl font-mono tabular-nums"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  placeholder="Area (sqft)"
                  value={draftForm.areaSqft}
                  onChange={(e) => setDraftForm({ ...draftForm, areaSqft: e.target.value })}
                  className="px-3 py-2.5 text-sm border border-slate-200 rounded-xl font-mono tabular-nums"
                />
                <input
                  type="number"
                  placeholder="Bedrooms"
                  value={draftForm.bedrooms}
                  onChange={(e) => setDraftForm({ ...draftForm, bedrooms: e.target.value })}
                  className="px-3 py-2.5 text-sm border border-slate-200 rounded-xl font-mono tabular-nums"
                />
              </div>
              <textarea
                rows={3}
                placeholder="Site inspection notes, landlord instructions, key access..."
                value={draftForm.notes}
                onChange={(e) => setDraftForm({ ...draftForm, notes: e.target.value })}
                className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl"
              />
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium"
              >
                {effectiveOnline ? 'Save Property Draft' : 'Queue Draft Offline'}
              </button>
            </form>

            <form onSubmit={handleSaveNote} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3.5">
              <h2 className="text-sm font-semibold text-slate-900">Quick Field Note</h2>
              <p className="text-xs text-slate-500">Attach site feedback to a lead timeline immediately or offline.</p>
              <select
                value={noteLeadId}
                onChange={(e) => setNoteLeadId(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl bg-white"
              >
                <option value="">General Field Note</option>
                {(data?.leads || []).map((l) => (
                  <option key={l.id} value={l.id}>
                    {contactMap.get(l.contactId)?.fullName || 'Lead'} · {l.status}
                  </option>
                ))}
              </select>
              <textarea
                required
                rows={5}
                placeholder="Client liked the sunset orientation, prefers 2 cheques, follow up tomorrow at 10 AM..."
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl"
              />
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-[#0D5C54] hover:bg-[#09443e] text-white text-sm font-medium"
              >
                {effectiveOnline ? 'Save Field Note' : 'Queue Note Offline'}
              </button>
            </form>
          </div>
        )}

        {/* TAB 3: 1-TAP CALL & WHATSAPP LEADS */}
        {tab === 'leads' && (
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Assigned Leads — 1-Tap Outreach</h2>
            {(data?.leads || []).map((l) => {
              const c = contactMap.get(l.contactId);
              if (!c) return null;
              return (
                <div
                  key={l.id}
                  className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">{c.fullName}</div>
                    <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                      {c.phonePrimary} · {l.score.toUpperCase()} · {l.status}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleQuickLog(c.id, l.id, 'call', c.fullName)}
                      className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-slate-200 text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5 text-xs font-medium"
                    >
                      <Phone className="w-4 h-4 text-[#0D5C54]" />
                      <span className="hidden sm:inline">Log Call</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickLog(c.id, l.id, 'whatsapp', c.fullName)}
                      className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-[#0D5C54] text-white hover:bg-[#09443e] inline-flex items-center gap-1.5 text-xs font-medium"
                    >
                      <MessageSquare className="w-4 h-4" />
                      <span className="hidden sm:inline">WhatsApp</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 4: INDEXEDDB OFFLINE QUEUE */}
        {tab === 'queue' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">IndexedDB Local Sync Queue</h2>
                <p className="text-xs text-slate-500">Toggle "Offline Mode" above to test local queueing, then switch back Online to auto-sync.</p>
              </div>
              <button
                type="button"
                onClick={handleSyncNow}
                className="px-3 py-1.5 rounded-lg bg-[#0D5C54] text-white text-xs font-medium"
              >
                Flush Now
              </button>
            </div>
            {queue.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                Queue is empty — all field notes, drafts, and GPS check-ins are synced to PostgreSQL.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {queue.map((q) => (
                  <div key={q.id} className="py-3 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-medium text-slate-900">{q.label}</div>
                      <div className="text-slate-500 font-mono">
                        {q.type} · Queued {new Date(q.createdAt).toLocaleTimeString()}
                      </div>
                    </div>
                    <span className="text-amber-700 font-medium">Pending Sync</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Mobile Ergonomic Thumb-Zone Bottom Tab Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4 h-16">
        {[
          { id: 'schedule', label: 'Viewings', icon: <Calendar className="w-5 h-5" /> },
          { id: 'capture', label: 'Capture', icon: <Plus className="w-5 h-5" /> },
          { id: 'leads', label: 'Leads', icon: <User className="w-5 h-5" /> },
          { id: 'queue', label: `Sync (${queue.length})`, icon: <CloudUpload className="w-5 h-5" /> },
        ].map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                active ? 'text-[#0D5C54]' : 'text-slate-500'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
