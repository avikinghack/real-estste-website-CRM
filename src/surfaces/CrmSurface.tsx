import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Target,
  Users,
  Home,
  Building,
  Sparkles,
  Share2,
  Kanban,
  Calendar,
  CheckSquare,
  MessageSquare,
  Megaphone,
  FileText,
  Receipt,
  KeyRound,
  Briefcase,
  BarChart3,
  Zap,
  Globe,
  Settings,
  Clock,
  CheckCircle2,
  Trash2,
  MapPin,
} from 'lucide-react';
import { apiFetch, type SessionUser } from '../lib/api';
import { formatMoney } from '../lib/i18n';
import type { CrmOverviewPayload } from './crmTypes';
import { CrmModulesExtra } from './CrmModulesExtra';

type CrmModuleId =
  | 'dashboard'
  | 'leads'
  | 'contacts'
  | 'properties'
  | 'offplan'
  | 'matching'
  | 'portals'
  | 'deals'
  | 'viewings'
  | 'tasks'
  | 'comms'
  | 'campaigns'
  | 'documents'
  | 'finance'
  | 'tenancies'
  | 'team'
  | 'reports'
  | 'automations'
  | 'cms'
  | 'settings';

const DEAL_STAGES = ['offer', 'deposit', 'mou', 'noc', 'transfer', 'closed_won'];

const NAV_ITEMS: Array<{ id: CrmModuleId; label: string; icon: React.ReactNode }> = [
  { id: 'dashboard', label: '01. Dashboard', icon: <LayoutDashboard className="w-3.5 h-3.5" /> },
  { id: 'leads', label: '02. Leads & SLA', icon: <Target className="w-3.5 h-3.5" /> },
  { id: 'contacts', label: '03. Contacts & KYC', icon: <Users className="w-3.5 h-3.5" /> },
  { id: 'properties', label: '04. Listings & RERA', icon: <Home className="w-3.5 h-3.5" /> },
  { id: 'offplan', label: '05. Off-Plan Projects', icon: <Building className="w-3.5 h-3.5" /> },
  { id: 'matching', label: '06. Matching Engine', icon: <Sparkles className="w-3.5 h-3.5" /> },
  { id: 'portals', label: '07. Portal Syndication', icon: <Share2 className="w-3.5 h-3.5" /> },
  { id: 'deals', label: '08. Deals Kanban', icon: <Kanban className="w-3.5 h-3.5" /> },
  { id: 'viewings', label: '09. Viewings Calendar', icon: <Calendar className="w-3.5 h-3.5" /> },
  { id: 'tasks', label: '10. Tasks & Escalations', icon: <CheckSquare className="w-3.5 h-3.5" /> },
  { id: 'comms', label: '11. Comms Centre', icon: <MessageSquare className="w-3.5 h-3.5" /> },
  { id: 'campaigns', label: '12. Campaigns & Meta', icon: <Megaphone className="w-3.5 h-3.5" /> },
  { id: 'documents', label: '13. Contracts & E-Sign', icon: <FileText className="w-3.5 h-3.5" /> },
  { id: 'finance', label: '14. Commissions & VAT', icon: <Receipt className="w-3.5 h-3.5" /> },
  { id: 'tenancies', label: '15. Rental Management', icon: <KeyRound className="w-3.5 h-3.5" /> },
  { id: 'team', label: '16. Team & RERA HR', icon: <Briefcase className="w-3.5 h-3.5" /> },
  { id: 'reports', label: '17. Reports & ROI', icon: <BarChart3 className="w-3.5 h-3.5" /> },
  { id: 'automations', label: '18. Automations', icon: <Zap className="w-3.5 h-3.5" /> },
  { id: 'cms', label: '19. Website CMS', icon: <Globe className="w-3.5 h-3.5" /> },
  { id: 'settings', label: '20. Settings & RBAC', icon: <Settings className="w-3.5 h-3.5" /> },
];

interface CrmSurfaceProps {
  session: SessionUser | null;
}

export const CrmSurface: React.FC<CrmSurfaceProps> = ({ session }) => {
  const [module, setModule] = useState<CrmModuleId>('dashboard');
  const [data, setData] = useState<CrmOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(Date.now());

  // Module 2: Lead form
  const [leadForm, setLeadForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    source: 'website',
    purpose: 'buy',
    propertyType: 'apartment',
    budgetMax: '5000000',
    bedroomsMin: '3',
    score: 'hot',
  });

  // Module 4: Property form
  const [propForm, setPropForm] = useState({
    title: '',
    listingType: 'sale',
    propertyCategory: 'apartment',
    price: '4850000',
    areaSqft: '1950',
    bedrooms: '3',
    bathrooms: '3',
    reraPermitNo: '',
    description: '',
  });

  // Module 6: Matching Engine
  const [matchLeadId, setMatchLeadId] = useState<string>('');
  const [matchResults, setMatchResults] = useState<Array<{ id: string; title: string; referenceCode: string; price: string; currency: string; bedrooms: number; matchScore: number }>>([]);

  // Module 8: Deals Kanban filter & drag
  const [pipelineFilter, setPipelineFilter] = useState<string>('all');
  const [dragDealId, setDragDealId] = useState<string | null>(null);

  // Module 9: Viewing form
  const [viewingForm, setViewingForm] = useState({ propertyId: '', contactId: '', scheduledStart: '' });

  // Module 10: Task form
  const [taskForm, setTaskForm] = useState({ title: '', priority: 'high', dueAt: '' });

  const loadOverview = useCallback(async () => {
    try {
      const res = await apiFetch<CrmOverviewPayload>('/api/v1/crm/overview');
      setData(res);
      setError(null);
      if (res.leads.length && !matchLeadId) setMatchLeadId(res.leads[0].id);
      if (res.properties.length && !viewingForm.propertyId) {
        setViewingForm((prev) => ({
          ...prev,
          propertyId: res.properties[0].id,
          contactId: res.contacts[0]?.id || '',
        }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load CRM workspace.');
    } finally {
      setLoading(false);
    }
  }, [matchLeadId, viewingForm.propertyId]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview, session?.userId]);

  // Live 1-second SLA countdown ticker
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 5000);
  };

  if (loading && !data) {
    return (
      <div className="min-h-screen bg-[#F8F9FA] p-10 text-sm text-slate-500">
        Loading tenant-isolated Agency CRM workspace...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-[#F8F9FA] p-10 text-sm text-red-700">
        {error || 'Unable to load Agency CRM.'}
      </div>
    );
  }

  const cur = data.agency?.defaultCurrency || 'AED';
  const contactMap = new Map(data.contacts.map((c) => [c.id, c]));
  const userMap = new Map(data.users.map((u) => [u.id, u]));
  const propMap = new Map(data.properties.map((p) => [p.id, p]));
  const devMap = new Map(data.developers.map((d) => [d.id, d]));

  const formatSlaCountdown = (slaDueAt: string | null, firstContactedAt: string | null) => {
    if (firstContactedAt) return { label: 'Contacted on SLA', urgent: false };
    if (!slaDueAt) return { label: 'No SLA', urgent: false };
    const diffSec = Math.floor((new Date(slaDueAt).getTime() - nowTick) / 1000);
    if (diffSec <= 0) return { label: 'SLA Breached — Escalate', urgent: true };
    const m = Math.floor(diffSec / 60);
    const s = diffSec % 60;
    return { label: `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')} left`, urgent: m < 8 };
  };

  const uncontactedSlaLeads = data.leads.filter((l) => !l.firstContactedAt && l.status === 'new');
  const totalPipelineValue = data.deals
    .filter((d) => d.stage !== 'closed_lost')
    .reduce((sum, d) => sum + Number(d.dealValue || 0), 0);

  const portalColumns =
    data.agency?.countryCode === 'IN'
      ? ['99acres', 'magicbricks', 'housing']
      : ['bayut', 'property_finder', 'dubizzle'];

  const handleMoveDealStage = async (dealId: string, nextStage: string) => {
    try {
      await apiFetch(`/api/v1/crm/deals/${dealId}/stage`, {
        method: 'PATCH',
        body: JSON.stringify({ stage: nextStage }),
      });
      showToast(
        nextStage === 'closed_won'
          ? 'Deal Closed Won — Commission splits & GST/VAT tax invoice auto-generated.'
          : `Moved deal to "${nextStage.toUpperCase()}".`
      );
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to move deal.');
    }
  };

  const runMatchingEngine = async (leadId: string) => {
    setMatchLeadId(leadId);
    const res = await apiFetch<{ matches: typeof matchResults }>(`/api/v1/crm/leads/${leadId}/matches`);
    setMatchResults(res.matches);
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-col lg:flex-row">
      {/* Workspace Sidebar covering all 20 CRM Modules */}
      <aside className="lg:w-64 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 shrink-0 lg:h-[calc(100vh-44px)] lg:sticky lg:top-0 lg:overflow-y-auto">
        <div className="p-4 border-b border-slate-200">
          <div className="text-[11px] font-mono text-slate-500">
            TENANT · SCOPE: {data.scopeApplied.toUpperCase()}
          </div>
          <div className="font-display text-base font-semibold text-slate-900 truncate">
            {data.agency?.name}
          </div>
          <div className="text-xs text-slate-500 mt-0.5 truncate">
            {session?.fullName} · {session?.roleName}
          </div>
        </div>
        <nav className="p-2.5 flex lg:flex-col gap-0.5 overflow-x-auto">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setModule(item.id)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium text-left transition-colors whitespace-nowrap shrink-0 ${
                module === item.id
                  ? 'bg-[#0D5C54] text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 p-6 lg:p-8 max-w-[1260px] space-y-6 overflow-x-hidden">
        {toast && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{toast}</span>
          </div>
        )}
        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>
        )}

        {/* MODULE 1: DASHBOARD */}
        {module === 'dashboard' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-2xl font-semibold text-slate-900">01. Agency Command Dashboard</h1>
                <p className="text-xs text-slate-500">
                  Tenant-isolated view for {data.agency?.name} ({data.agency?.reraOfficeNo}) · Currency {cur}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModule('leads')}
                className="px-3.5 py-2 rounded-lg bg-[#0D5C54] text-white text-xs font-medium hover:bg-[#09443e]"
              >
                Manage Leads ({data.leads.length})
              </button>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">Uncontacted SLA Leads</div>
                <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-red-700">
                  {uncontactedSlaLeads.length}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">Active Pipeline Value</div>
                <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-[#0D5C54]">
                  {formatMoney(totalPipelineValue, cur)}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">Published Inventory</div>
                <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-slate-900">
                  {data.properties.filter((p) => p.status === 'published').length} / {data.properties.length}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">Scheduled Viewings</div>
                <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-slate-900">
                  {data.viewings.filter((v) => v.status === 'scheduled').length}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-red-600" />
                  15-Minute Lead SLA Queue
                </h2>
                {uncontactedSlaLeads.length === 0 ? (
                  <p className="text-xs text-slate-500">All inbound leads have been contacted within SLA.</p>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs">
                    {uncontactedSlaLeads.map((l) => {
                      const c = contactMap.get(l.contactId);
                      const sla = formatSlaCountdown(l.slaDueAt, l.firstContactedAt);
                      return (
                        <div key={l.id} className="py-3 flex items-center justify-between gap-3">
                          <div>
                            <div className="font-semibold text-slate-900">{c?.fullName || 'Inbound Prospect'}</div>
                            <div className="text-slate-500 font-mono">
                              {l.source} · {l.score.toUpperCase()} · Budget {l.budgetMax ? formatMoney(l.budgetMax, cur) : 'TBD'}
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className={`font-mono tabular-nums font-semibold ${sla.urgent ? 'text-red-700' : 'text-amber-700'}`}>
                              {sla.label}
                            </span>
                            <button
                              type="button"
                              onClick={async () => {
                                await apiFetch(`/api/v1/crm/leads/${l.id}`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ status: 'contacted', markContacted: true }),
                                });
                                showToast(`Marked ${c?.fullName} contacted — SLA met.`);
                                await loadOverview();
                              }}
                              className="px-2.5 py-1 rounded bg-slate-900 text-white"
                            >
                              Mark Contacted
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <h2 className="text-sm font-semibold text-slate-900">Agent Commission Leaderboard</h2>
                <div className="divide-y divide-slate-100 text-xs">
                  {data.users
                    .filter((u) => Number(u.monthlyRevenueTarget || 0) > 0)
                    .map((u) => {
                      const agentDeals = data.deals.filter((d) => d.primaryAgentId === u.id);
                      const comm = agentDeals.reduce((s, d) => s + Number(d.grossCommissionAmount || 0), 0);
                      return (
                        <div key={u.id} className="py-2.5 flex items-center justify-between">
                          <div>
                            <div className="font-medium text-slate-900">{u.fullName}</div>
                            <div className="text-slate-500 font-mono">{agentDeals.length} active deals</div>
                          </div>
                          <div className="font-mono tabular-nums font-semibold text-[#0D5C54]">
                            {formatMoney(comm, cur)}
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MODULE 2: LEAD MANAGEMENT */}
        {module === 'leads' && (
          <div className="space-y-6">
            <h1 className="text-xl font-semibold text-slate-900">02. Lead Management &amp; Automatic Deduplication</h1>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await apiFetch<{ deduplicated: boolean }>('/api/v1/crm/leads', {
                  method: 'POST',
                  body: JSON.stringify(leadForm),
                });
                setLeadForm({ ...leadForm, fullName: '', phone: '', email: '' });
                showToast(
                  res.deduplicated
                    ? 'Lead created — matched & deduplicated existing agency contact.'
                    : 'New contact & lead created with 15-min SLA timer.'
                );
                await loadOverview();
              }}
              className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-6 gap-3"
            >
              <input
                required
                placeholder="Client Full Name"
                value={leadForm.fullName}
                onChange={(e) => setLeadForm({ ...leadForm, fullName: e.target.value })}
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
              <input
                required
                placeholder="Phone (+971/+91)"
                value={leadForm.phone}
                onChange={(e) => setLeadForm({ ...leadForm, phone: e.target.value })}
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
              />
              <input
                placeholder="Email"
                value={leadForm.email}
                onChange={(e) => setLeadForm({ ...leadForm, email: e.target.value })}
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
              <input
                type="number"
                placeholder="Max Budget"
                value={leadForm.budgetMax}
                onChange={(e) => setLeadForm({ ...leadForm, budgetMax: e.target.value })}
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
              />
              <select
                value={leadForm.score}
                onChange={(e) => setLeadForm({ ...leadForm, score: e.target.value })}
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="hot">Hot Lead</option>
                <option value="warm">Warm Lead</option>
                <option value="cold">Cold Lead</option>
              </select>
              <button type="submit" className="py-2 rounded-lg bg-[#0D5C54] text-white text-xs font-medium">
                Add Lead
              </button>
            </form>

            <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2.5 px-4">Prospect</th>
                    <th className="py-2.5 px-4">Source / Score</th>
                    <th className="py-2.5 px-4">Requirement</th>
                    <th className="py-2.5 px-4">15-Min SLA</th>
                    <th className="py-2.5 px-4">Stage</th>
                    <th className="py-2.5 px-4">Advisor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.leads.map((l) => {
                    const c = contactMap.get(l.contactId);
                    const sla = formatSlaCountdown(l.slaDueAt, l.firstContactedAt);
                    return (
                      <tr key={l.id}>
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-slate-900">{c?.fullName || 'Prospect'}</div>
                          <div className="text-slate-500 font-mono">{c?.phonePrimary}</div>
                        </td>
                        <td className="py-2.5 px-4 font-mono">
                          {l.source} ·{' '}
                          <span className={l.score === 'hot' ? 'text-red-700 font-semibold' : 'text-amber-700'}>
                            {l.score.toUpperCase()}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums">
                          {l.purpose.toUpperCase()} {l.propertyType} · {l.bedroomsMin || 2}+ BR ·{' '}
                          {l.budgetMax ? formatMoney(l.budgetMax, cur) : 'Open'}
                        </td>
                        <td className={`py-2.5 px-4 font-mono tabular-nums ${sla.urgent ? 'text-red-700 font-semibold' : 'text-slate-600'}`}>
                          {sla.label}
                        </td>
                        <td className="py-2.5 px-4">
                          <select
                            value={l.status}
                            onChange={async (e) => {
                              await apiFetch(`/api/v1/crm/leads/${l.id}`, {
                                method: 'PATCH',
                                body: JSON.stringify({ status: e.target.value, markContacted: true }),
                              });
                              await loadOverview();
                            }}
                            className="border border-slate-200 rounded px-2 py-1 bg-white capitalize"
                          >
                            {['new', 'contacted', 'qualified', 'viewing', 'negotiation', 'won', 'lost'].map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 px-4 text-slate-700">
                          {l.assignedUserId ? userMap.get(l.assignedUserId)?.fullName : 'Unassigned'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* MODULE 3: CONTACTS & CLIENTS */}
        {module === 'contacts' && (
          <div className="space-y-6">
            <h1 className="text-xl font-semibold text-slate-900">03. Unified Contacts, KYC &amp; Consent</h1>
            <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2.5 px-4">Client</th>
                    <th className="py-2.5 px-4">Type</th>
                    <th className="py-2.5 px-4">Phone / Email</th>
                    <th className="py-2.5 px-4">KYC Status</th>
                    <th className="py-2.5 px-4">Marketing Opt-In</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.contacts.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 px-4 font-medium text-slate-900">
                        {c.fullName}
                        <div className="text-slate-400 font-normal">{c.nationality || 'International'}</div>
                      </td>
                      <td className="py-2.5 px-4 capitalize text-slate-700">{c.contactType}</td>
                      <td className="py-2.5 px-4 font-mono">
                        {c.phonePrimary}
                        <div className="text-slate-500 font-sans">{c.email || '—'}</div>
                      </td>
                      <td className="py-2.5 px-4">
                        <select
                          value={c.kycStatus}
                          onChange={async (e) => {
                            await apiFetch(`/api/v1/crm/contacts/${c.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ kycStatus: e.target.value }),
                            });
                            await loadOverview();
                          }}
                          className="border border-slate-200 rounded px-2 py-1 bg-white capitalize"
                        >
                          {['pending', 'submitted', 'verified', 'rejected'].map((k) => (
                            <option key={k} value={k}>
                              {k}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-4">
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/api/v1/crm/contacts/${c.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ marketingConsent: !c.marketingConsent }),
                            });
                            await loadOverview();
                          }}
                          className={`font-medium ${c.marketingConsent ? 'text-emerald-700' : 'text-slate-400'}`}
                        >
                          {c.marketingConsent ? 'Opted In' : 'Opted Out'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* MODULE 4: PROPERTY LISTINGS */}
        {module === 'properties' && (
          <div className="space-y-6">
            <h1 className="text-xl font-semibold text-slate-900">04. Property Inventory, Quality Score &amp; RERA Approval</h1>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiFetch('/api/v1/crm/properties', { method: 'POST', body: JSON.stringify(propForm) });
                setPropForm({ ...propForm, title: '', reraPermitNo: '', description: '' });
                showToast('Listing saved with calculated quality score.');
                await loadOverview();
              }}
              className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-6 gap-3"
            >
              <input
                required
                placeholder="Listing Title"
                value={propForm.title}
                onChange={(e) => setPropForm({ ...propForm, title: e.target.value })}
                className="md:col-span-2 px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
              <select
                value={propForm.listingType}
                onChange={(e) => setPropForm({ ...propForm, listingType: e.target.value })}
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="sale">Sale</option>
                <option value="rent">Rent</option>
                <option value="off_plan">Off-Plan</option>
                <option value="commercial">Commercial</option>
                <option value="holiday_home">Holiday Home</option>
              </select>
              <input
                required
                type="number"
                placeholder={`Price (${cur})`}
                value={propForm.price}
                onChange={(e) => setPropForm({ ...propForm, price: e.target.value })}
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
              />
              <input
                placeholder="RERA Permit No"
                value={propForm.reraPermitNo}
                onChange={(e) => setPropForm({ ...propForm, reraPermitNo: e.target.value })}
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
              />
              <button type="submit" className="py-2 rounded-lg bg-[#0D5C54] text-white text-xs font-medium">
                Create Listing
              </button>
            </form>

            <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2.5 px-4">Ref / Title</th>
                    <th className="py-2.5 px-4">Price</th>
                    <th className="py-2.5 px-4">RERA Permit</th>
                    <th className="py-2.5 px-4 text-right">Quality</th>
                    <th className="py-2.5 px-4">Workflow Status</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.properties.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900">{p.title}</div>
                        <div className="text-slate-500 font-mono">
                          {p.referenceCode} · {p.listingType.replace('_', ' ')} · {p.bedrooms} BR · {p.areaSqft} sqft
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums font-semibold text-[#0D5C54]">
                        {formatMoney(p.price, p.currency)}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-600">{p.reraPermitNo || 'Pending'}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">{p.qualityScore}/100</td>
                      <td className="py-2.5 px-4">
                        <select
                          value={p.status}
                          onChange={async (e) => {
                            try {
                              await apiFetch(`/api/v1/crm/properties/${p.id}/status`, {
                                method: 'PATCH',
                                body: JSON.stringify({ status: e.target.value }),
                              });
                              showToast(`Updated ${p.referenceCode} status to ${e.target.value}.`);
                              await loadOverview();
                            } catch (err) {
                              setError(err instanceof Error ? err.message : 'Status update denied.');
                            }
                          }}
                          className="border border-slate-200 rounded px-2 py-1 bg-white capitalize"
                        >
                          {['draft', 'pending_approval', 'published', 'under_offer', 'sold', 'rented', 'archived'].map((st) => (
                            <option key={st} value={st}>
                              {st.replace('_', ' ')}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-2">
                        <a
                          href={`/api/v1/public/brochure/${p.id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#0D5C54] hover:underline"
                        >
                          PDF
                        </a>
                        {session?.permissions.canDeleteRecords && (
                          <button
                            type="button"
                            onClick={async () => {
                              await apiFetch(`/api/v1/crm/properties/${p.id}`, { method: 'DELETE' });
                              showToast(`Moved ${p.referenceCode} to Soft-Delete Recycle Bin (audit logged).`);
                              await loadOverview();
                            }}
                            className="text-red-600 hover:text-red-800 inline-flex items-center"
                            title="Move to Recycle Bin"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* MODULE 5: OFF-PLAN PROJECTS & DEVELOPERS */}
        {module === 'offplan' && (
          <div className="space-y-6">
            <h1 className="text-xl font-semibold text-slate-900">05. Off-Plan Projects &amp; Master Developers</h1>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {data.offplanProjects.map((pr) => (
                <div key={pr.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <div className="flex justify-between text-xs text-slate-500">
                    <span>{devMap.get(pr.developerId)?.name || 'Developer'}</span>
                    <span className="font-mono">Handover {pr.handoverDate}</span>
                  </div>
                  <div className="text-base font-semibold text-slate-900">{pr.name}</div>
                  <div className="flex items-baseline justify-between text-sm font-mono tabular-nums">
                    <span className="font-semibold text-[#0D5C54]">From {formatMoney(pr.startingPrice, pr.currency)}</span>
                    <span className="text-xs text-slate-600">
                      {pr.availableUnits}/{pr.totalUnits} available · Est. {pr.expectedRoiPct}% ROI
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-100 space-y-1.5 text-xs">
                    <div className="font-medium text-slate-800">{pr.paymentPlanSummary}</div>
                    {pr.paymentMilestones.map((m, i) => (
                      <div key={i} className="flex justify-between text-slate-600 font-mono">
                        <span>{m.stage}</span>
                        <span>
                          {m.percent}% · {m.timing}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* MODULE 6: MATCHING ENGINE */}
        {module === 'matching' && (
          <div className="space-y-6">
            <h1 className="text-xl font-semibold text-slate-900">06. Automated Lead-to-Inventory Matching Engine</h1>
            <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center gap-3">
              <select
                value={matchLeadId}
                onChange={(e) => runMatchingEngine(e.target.value)}
                className="flex-1 min-w-[240px] px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                {data.leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {contactMap.get(l.contactId)?.fullName || 'Lead'} — {l.purpose.toUpperCase()} {l.propertyType} ({l.bedroomsMin}+ BR, max{' '}
                    {l.budgetMax ? formatMoney(l.budgetMax, cur) : 'Open'})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => matchLeadId && runMatchingEngine(matchLeadId)}
                className="px-4 py-2 rounded-lg bg-[#0D5C54] text-white text-xs font-medium"
              >
                Run Match Query
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {matchResults.map((m) => (
                <div key={m.id} className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-mono text-slate-500">
                      {m.referenceCode} · Match Score <span className="text-[#0D5C54] font-semibold">{m.matchScore}%</span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900 mt-0.5">{m.title}</div>
                    <div className="text-xs font-mono tabular-nums text-slate-600 mt-1">
                      {formatMoney(m.price, m.currency)} · {m.bedrooms} Beds
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const activeLead = data.leads.find((l) => l.id === matchLeadId);
                      await apiFetch('/api/v1/crm/communications', {
                        method: 'POST',
                        body: JSON.stringify({
                          contactId: activeLead?.contactId,
                          leadId: matchLeadId,
                          channel: 'whatsapp',
                          subject: `Property Shortlist: ${m.referenceCode}`,
                          body: `Shared trackable shortlist link for ${m.title} (${formatMoney(m.price, m.currency)}).`,
                        }),
                      });
                      showToast(`Sent trackable WhatsApp shortlist for ${m.referenceCode}.`);
                      await loadOverview();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium shrink-0"
                  >
                    Send WhatsApp Shortlist
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* MODULE 7: PORTAL SYNDICATION */}
        {module === 'portals' && (
          <div className="space-y-6">
            <h1 className="text-xl font-semibold text-slate-900">07. Portal Syndication ({portalColumns.join(' · ')})</h1>
            <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2.5 px-4">Listing</th>
                    {portalColumns.map((pc) => (
                      <th key={pc} className="py-2.5 px-4 text-center uppercase font-mono">
                        {pc.replace('_', ' ')}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.properties.slice(0, 8).map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900">{p.title}</div>
                        <div className="text-slate-500 font-mono">{p.referenceCode}</div>
                      </td>
                      {portalColumns.map((portal) => {
                        const row = data.portalSyncs.find((s) => s.propertyId === p.id && s.portalName === portal);
                        const enabled = Boolean(row?.isEnabled);
                        return (
                          <td key={portal} className="py-2.5 px-4 text-center">
                            <button
                              type="button"
                              onClick={async () => {
                                await apiFetch('/api/v1/crm/portals/toggle', {
                                  method: 'POST',
                                  body: JSON.stringify({ propertyId: p.id, portalName: portal, isEnabled: !enabled }),
                                });
                                showToast(`${!enabled ? 'Enabled' : 'Paused'} ${portal} feed for ${p.referenceCode}.`);
                                await loadOverview();
                              }}
                              className={`px-2.5 py-1 rounded text-[11px] font-medium border ${
                                row?.syncStatus === 'error'
                                  ? 'border-red-300 bg-red-50 text-red-700'
                                  : enabled
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                  : 'border-slate-200 text-slate-500'
                              }`}
                            >
                              {row?.syncStatus === 'error' ? 'Error — Retry' : enabled ? 'Synced' : 'Off'}
                            </button>
                            {row?.errorMessage && (
                              <div className="text-[10px] text-red-600 mt-1 max-w-[160px] mx-auto">{row.errorMessage}</div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* MODULE 8: DEALS DRAG-AND-DROP KANBAN */}
        {module === 'deals' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="text-xl font-semibold text-slate-900">08. Deals Pipeline (Drag &amp; Drop Kanban)</h1>
              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg text-xs">
                {['all', 'sale', 'rent', 'off_plan'].map((pt) => (
                  <button
                    key={pt}
                    type="button"
                    onClick={() => setPipelineFilter(pt)}
                    className={`px-3 py-1 rounded-md capitalize font-medium ${
                      pipelineFilter === pt ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {pt.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-3 overflow-x-auto pb-2">
              {DEAL_STAGES.map((stage) => {
                const stageDeals = data.deals.filter(
                  (d) => d.stage === stage && (pipelineFilter === 'all' || d.pipelineType === pipelineFilter)
                );
                return (
                  <div
                    key={stage}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragDealId) {
                        handleMoveDealStage(dragDealId, stage);
                        setDragDealId(null);
                      }
                    }}
                    className="bg-slate-100/80 border border-slate-200 rounded-xl p-3 min-h-[320px] flex flex-col gap-2.5"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-800 uppercase pb-1.5 border-b border-slate-200">
                      <span>{stage.replace('_', ' ')}</span>
                      <span className="font-mono text-slate-500">{stageDeals.length}</span>
                    </div>

                    {stageDeals.map((deal) => {
                      const prop = deal.propertyId ? propMap.get(deal.propertyId) : null;
                      const buyer = deal.buyerTenantContactId ? contactMap.get(deal.buyerTenantContactId) : null;
                      return (
                        <div
                          key={deal.id}
                          draggable
                          onDragStart={() => setDragDealId(deal.id)}
                          className="bg-white border border-slate-200 rounded-lg p-3 space-y-1.5 cursor-grab active:cursor-grabbing shadow-2xs"
                        >
                          <div className="text-[11px] font-mono text-slate-500 uppercase">
                            {deal.pipelineType.replace('_', ' ')} · {prop?.referenceCode || 'DEAL'}
                          </div>
                          <div className="text-xs font-semibold text-slate-900 line-clamp-2">
                            {prop?.title || 'Brokerage Transaction'}
                          </div>
                          <div className="text-[11px] text-slate-500">{buyer?.fullName || 'Private Client'}</div>
                          <div className="font-mono tabular-nums text-xs font-semibold text-[#0D5C54]">
                            {formatMoney(deal.dealValue, deal.currency)}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">
                            Comm: {formatMoney(deal.grossCommissionAmount, deal.currency)}
                          </div>
                          {stage !== 'closed_won' && (
                            <button
                              type="button"
                              onClick={() => {
                                const idx = DEAL_STAGES.indexOf(stage);
                                if (idx >= 0 && idx < DEAL_STAGES.length - 1) {
                                  handleMoveDealStage(deal.id, DEAL_STAGES[idx + 1]);
                                }
                              }}
                              className="mt-1 w-full py-1 rounded bg-slate-900 text-white text-[11px] font-medium hover:bg-slate-800"
                            >
                              Advance → {DEAL_STAGES[DEAL_STAGES.indexOf(stage) + 1].replace('_', ' ')}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* MODULE 9: VIEWINGS & CALENDAR */}
        {module === 'viewings' && (
          <div className="space-y-6">
            <h1 className="text-xl font-semibold text-slate-900">09. Viewings Calendar &amp; Double-Booking Guard</h1>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiFetch('/api/v1/crm/viewings', { method: 'POST', body: JSON.stringify(viewingForm) });
                  showToast('Site viewing scheduled without conflicts.');
                  await loadOverview();
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Viewing conflict.');
                }
              }}
              className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-4 gap-3"
            >
              <select
                value={viewingForm.propertyId}
                onChange={(e) => setViewingForm({ ...viewingForm, propertyId: e.target.value })}
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                {data.properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.referenceCode} — {p.title}
                  </option>
                ))}
              </select>
              <select
                value={viewingForm.contactId}
                onChange={(e) => setViewingForm({ ...viewingForm, contactId: e.target.value })}
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                {data.contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName}
                  </option>
                ))}
              </select>
              <input
                required
                type="datetime-local"
                value={viewingForm.scheduledStart}
                onChange={(e) => setViewingForm({ ...viewingForm, scheduledStart: e.target.value })}
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
              />
              <button type="submit" className="py-2 rounded-lg bg-[#0D5C54] text-white text-xs font-medium">
                Book Viewing
              </button>
            </form>

            <div className="space-y-3">
              {data.viewings.map((v) => (
                <div key={v.id} className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
                  <div>
                    <div className="font-mono text-slate-500">
                      {new Date(v.scheduledStart).toLocaleString()} · <span className="capitalize text-slate-800">{v.status}</span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900 mt-0.5">
                      {propMap.get(v.propertyId)?.title || 'Property Viewing'}
                    </div>
                    <div className="text-slate-600 mt-0.5">
                      Client: {v.contactId ? contactMap.get(v.contactId)?.fullName : 'Guest'}
                      {v.checkinLat ? ` · GPS Checked In (${v.checkinLat}, ${v.checkinLng})` : ''}
                    </div>
                    {v.clientFeedback && <div className="text-slate-500 mt-1 italic">"{v.clientFeedback}"</div>}
                  </div>
                  {v.status === 'scheduled' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/v1/crm/viewings/${v.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ checkinLat: '25.0869', checkinLng: '55.1466', status: 'checked_in' }),
                        });
                        showToast('GPS Check-In recorded.');
                        await loadOverview();
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white"
                    >
                      <MapPin className="w-3.5 h-3.5" /> GPS Check-In
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* MODULE 10: TASKS & REMINDERS */}
        {module === 'tasks' && (
          <div className="space-y-6">
            <h1 className="text-xl font-semibold text-slate-900">10. Tasks, Reminders &amp; Overdue Escalations</h1>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiFetch('/api/v1/crm/tasks', { method: 'POST', body: JSON.stringify(taskForm) });
                setTaskForm({ title: '', priority: 'high', dueAt: '' });
                showToast('Task created.');
                await loadOverview();
              }}
              className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-4 gap-3"
            >
              <input
                required
                placeholder="Task title..."
                value={taskForm.title}
                onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
                className="md:col-span-2 px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
              <select
                value={taskForm.priority}
                onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })}
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="urgent">Urgent</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              <button type="submit" className="py-2 rounded-lg bg-[#0D5C54] text-white text-xs font-medium">
                Add Task
              </button>
            </form>

            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
              {data.tasks.map((tk) => {
                const overdue = tk.status !== 'completed' && new Date(tk.dueAt).getTime() < Date.now();
                return (
                  <div key={tk.id} className="p-4 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <div className={`font-medium ${tk.status === 'completed' ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                        {tk.title}
                      </div>
                      <div className="font-mono text-slate-500 mt-0.5">
                        Priority: {tk.priority.toUpperCase()} · Due {new Date(tk.dueAt).toLocaleString()}
                        {overdue ? <span className="ml-2 text-red-700 font-semibold">OVERDUE — ESCALATED</span> : null}
                      </div>
                    </div>
                    {tk.status !== 'completed' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/v1/crm/tasks/${tk.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ status: 'completed' }),
                          });
                          await loadOverview();
                        }}
                        className="px-3 py-1 rounded border border-slate-200 hover:bg-slate-50"
                      >
                        Complete
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* MODULES 11–20 DELEGATED TO CrmModulesExtra */}
        {['comms', 'campaigns', 'documents', 'finance', 'tenancies', 'team', 'reports', 'automations', 'cms', 'settings'].includes(
          module
        ) && (
          <CrmModulesExtra module={module} data={data} onRefresh={loadOverview} onToast={showToast} />
        )}
      </main>
    </div>
  );
};
