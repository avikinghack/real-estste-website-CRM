import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Building2,
  CreditCard,
  Globe,
  Palette,
  Plug,
  ShieldAlert,
  UserCheck,
  Download,
  Plus,
  CheckCircle2,
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { apiFetch, setMemoryToken, type SessionUser } from '../lib/api';

interface SuperAdminPayload {
  metrics: {
    totalAgencies: number;
    activeAgencies: number;
    activeUsers: number;
    publishedListings: number;
    totalLeads: number;
    mrrUsd: number;
    churnRiskCount: number;
  };
  agencies: Array<{
    id: string;
    name: string;
    slug: string;
    customDomain: string | null;
    countryCode: string;
    defaultCurrency: string;
    reraOfficeNo: string | null;
    taxRegistrationNo: string | null;
    status: string;
    planName: string;
    planPrice: number;
    usersCount: number;
    listingsCount: number;
    leadsCount: number;
  }>;
  plans: Array<{
    id: string;
    name: string;
    billingCycle: string;
    priceAmount: string;
    currency: string;
    pricingModel: string;
    maxUsers: number;
    maxListings: number;
    maxStorageGb: number;
    monthlyWhatsappCredits: number;
    features: Record<string, boolean>;
  }>;
  locations: Array<{
    id: string;
    parentId: string | null;
    level: string;
    name: string;
    nameAr: string | null;
    nameHi: string | null;
    latitude: string | null;
    longitude: string | null;
  }>;
  tickets: Array<{
    id: string;
    agencyId: string;
    subject: string;
    priority: string;
    status: string;
    createdByEmail: string;
    createdAt: string;
  }>;
  auditLogs: Array<{
    id: string;
    agencyId: string;
    action: string;
    entityType: string;
    entityId: string | null;
    impersonatedBySuperAdminId: string | null;
    metadata: Record<string, unknown>;
    createdAt: string;
  }>;
  settings: Record<string, Record<string, unknown>>;
}

interface HealthPayload {
  status: string;
  database: string;
  adapters: { redis: string; meilisearch: string };
  tables: Record<string, number>;
}

interface SuperAdminSurfaceProps {
  session: SessionUser | null;
  onSessionUpdate: (s: SessionUser) => void;
  onNavigateCrm: () => void;
  onSwitchToSuperAdmin: () => void;
}

export const SuperAdminSurface: React.FC<SuperAdminSurfaceProps> = ({
  session,
  onSessionUpdate,
  onNavigateCrm,
  onSwitchToSuperAdmin,
}) => {
  const [module, setModule] = useState<
    'dashboard' | 'agencies' | 'plans' | 'masters' | 'cms' | 'integrations' | 'security'
  >('dashboard');
  const [data, setData] = useState<SuperAdminPayload | null>(null);
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [auditSearch, setAuditSearch] = useState('');

  // Create Agency Form
  const [newAgency, setNewAgency] = useState({
    name: '',
    slug: '',
    customDomain: '',
    countryCode: 'AE',
    defaultCurrency: 'AED',
    reraOfficeNo: '',
    adminEmail: '',
    planId: '',
  });

  // Add Location Form
  const [newLoc, setNewLoc] = useState({
    level: 'area',
    name: '',
    nameAr: '',
    nameHi: '',
    latitude: '25.197200',
    longitude: '55.274400',
  });

  const isSuper = Boolean(session?.permissions?.isSuperAdmin || session?.impersonatedBySuperAdminId);

  const loadAll = useCallback(async () => {
    if (!isSuper) return;
    try {
      const [overview, h] = await Promise.all([
        apiFetch<SuperAdminPayload>('/api/v1/super-admin/overview'),
        apiFetch<HealthPayload>('/api/v1/health'),
      ]);
      setData(overview);
      setHealth(h);
      setError(null);
      if (overview.plans.length && !newAgency.planId) {
        setNewAgency((prev) => ({ ...prev, planId: overview.plans[1]?.id || overview.plans[0].id }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Super Admin console.');
    }
  }, [isSuper, newAgency.planId]);

  useEffect(() => {
    loadAll();
  }, [loadAll, session?.userId]);

  if (!isSuper) {
    return (
      <div className="max-w-xl mx-auto my-20 bg-white border border-slate-200 rounded-xl p-8 text-center">
        <ShieldAlert className="w-8 h-8 text-amber-600 mx-auto" />
        <h2 className="mt-3 text-lg font-semibold text-slate-900">Super Admin Role Required</h2>
        <p className="mt-1 text-sm text-slate-600">
          You are currently signed in as <span className="font-medium">{session?.roleName}</span> ({session?.agencyName}). Switch to the Super Admin persona to inspect platform tenants, billing plans, and audit logs.
        </p>
        <button
          type="button"
          onClick={onSwitchToSuperAdmin}
          className="mt-5 px-4 py-2 rounded-lg bg-[#0D5C54] hover:bg-[#09443e] text-white text-xs font-medium"
        >
          Switch to Super Admin Persona
        </button>
      </div>
    );
  }

  const handleCreateAgency = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/super-admin/agencies', {
        method: 'POST',
        body: JSON.stringify(newAgency),
      });
      setToast(`Tenant "${newAgency.name}" provisioned with isolated agency_id & admin account.`);
      setNewAgency({ ...newAgency, name: '', slug: '', customDomain: '', reraOfficeNo: '', adminEmail: '' });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create agency.');
    }
  };

  const handleToggleAgencyStatus = async (id: string, currentStatus: string) => {
    const next = currentStatus === 'active' ? 'suspended' : 'active';
    await apiFetch(`/api/v1/super-admin/agencies/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: next }),
    });
    setToast(`Agency status updated to ${next} and logged in audit_logs.`);
    await loadAll();
  };

  const handleImpersonate = async (agencyId: string) => {
    const res = await apiFetch<{ session: SessionUser; token: string }>(
      `/api/v1/super-admin/impersonate/${agencyId}`,
      { method: 'POST' }
    );
    setMemoryToken(res.token);
    onSessionUpdate(res.session);
    onNavigateCrm();
  };

  const handleTogglePlanFeature = async (planId: string, features: Record<string, boolean>, key: string) => {
    const updated = { ...features, [key]: !features[key] };
    await apiFetch(`/api/v1/super-admin/plans/${planId}`, {
      method: 'PATCH',
      body: JSON.stringify({ features: updated }),
    });
    setToast(`Updated plan feature "${key}".`);
    await loadAll();
  };

  const handleAddLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/v1/super-admin/locations', {
      method: 'POST',
      body: JSON.stringify(newLoc),
    });
    setToast(`Added global location "${newLoc.name}".`);
    setNewLoc({ ...newLoc, name: '', nameAr: '', nameHi: '' });
    await loadAll();
  };

  const handleToggleIntegration = async (key: string) => {
    const hub = { ...((data?.settings?.['integrations_hub'] || {}) as Record<string, Record<string, unknown>>) };
    const current = hub[key] || { enabled: false };
    hub[key] = { ...current, enabled: !current['enabled'] };
    await apiFetch('/api/v1/super-admin/settings/integrations_hub', {
      method: 'PATCH',
      body: JSON.stringify({ value: hub }),
    });
    setToast(`Updated integration "${key}".`);
    await loadAll();
  };

  const navItems = [
    { id: 'dashboard', label: '01. Platform Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'agencies', label: '02. Agency Tenants', icon: <Building2 className="w-4 h-4" /> },
    { id: 'plans', label: '03. Plans & Billing', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'masters', label: '04. Global Masters', icon: <Globe className="w-4 h-4" /> },
    { id: 'cms', label: '05. Templates & CMS', icon: <Palette className="w-4 h-4" /> },
    { id: 'integrations', label: '06. Integrations Hub', icon: <Plug className="w-4 h-4" /> },
    { id: 'security', label: '07. Support, Audit & 2FA', icon: <ShieldAlert className="w-4 h-4" /> },
  ];

  const chartData = (data?.agencies || []).map((a) => ({
    name: a.name.split(' ')[0],
    Listings: a.listingsCount,
    Leads: a.leadsCount,
    Users: a.usersCount,
  }));

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="lg:w-64 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 shrink-0">
        <div className="p-5 border-b border-slate-200">
          <div className="text-xs text-slate-500">Platform Owner Console</div>
          <div className="font-display text-lg font-semibold text-slate-900">PropVault Super Admin</div>
        </div>
        <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
          {navItems.map((it) => (
            <button
              key={it.id}
              type="button"
              onClick={() => setModule(it.id as typeof module)}
              className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-left transition-colors whitespace-nowrap shrink-0 ${
                module === it.id
                  ? 'bg-[#0D5C54] text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {it.icon}
              <span>{it.label}</span>
            </button>
          ))}
        </nav>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-6 lg:p-8 max-w-[1200px] space-y-6">
        {toast && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              {toast}
            </span>
            <button type="button" onClick={() => setToast(null)} className="text-emerald-700 hover:underline">
              Dismiss
            </button>
          </div>
        )}
        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>
        )}

        {/* MODULE 1: PLATFORM DASHBOARD */}
        {module === 'dashboard' && data && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-2xl font-semibold text-slate-900">Platform Overview</h1>
                <p className="text-sm text-slate-500">Live PostgreSQL aggregates across all isolated agency tenants.</p>
              </div>
              <a
                href="/api/v1/super-admin/backup-export"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Platform Snapshot</span>
              </a>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
              {[
                { label: 'Agencies', value: data.metrics.totalAgencies },
                { label: 'Active Users', value: data.metrics.activeUsers },
                { label: 'Listings', value: data.metrics.publishedListings },
                { label: 'Total Leads', value: data.metrics.totalLeads },
                { label: 'Monthly MRR', value: `$${data.metrics.mrrUsd.toLocaleString()}` },
                { label: 'Churn Risk', value: data.metrics.churnRiskCount },
              ].map((kpi) => (
                <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs text-slate-500">{kpi.label}</div>
                  <div className="mt-1 font-mono tabular-nums text-xl font-semibold text-slate-900">{kpi.value}</div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
                <h2 className="text-sm font-semibold text-slate-900 mb-4">Tenant Activity Comparison</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="Listings" fill="#0D5C54" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Leads" fill="#0F172A" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Users" fill="#64748B" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <h2 className="text-sm font-semibold text-slate-900">PostgreSQL Health &amp; Table Counts</h2>
                <div className="text-xs text-slate-500">
                  Cache Adapter: <span className="font-mono text-slate-800">{health?.adapters.redis || 'in-memory-fallback'}</span>
                  <br />
                  Search Adapter: <span className="font-mono text-slate-800">{health?.adapters.meilisearch || 'postgresql-fallback'}</span>
                </div>
                <div className="divide-y divide-slate-100 text-xs font-mono tabular-nums pt-2">
                  {Object.entries(health?.tables || {}).map(([tbl, cnt]) => (
                    <div key={tbl} className="py-1.5 flex justify-between">
                      <span className="text-slate-600">{tbl}</span>
                      <span className="font-semibold text-slate-900">{cnt}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MODULE 2: AGENCY MANAGEMENT & IMPERSONATION */}
        {module === 'agencies' && data && (
          <div className="space-y-6">
            <h1 className="text-2xl font-semibold text-slate-900">Agency Tenants &amp; Impersonation</h1>

            <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-3 px-4 font-medium">Agency</th>
                    <th className="py-3 px-4 font-medium">Region / RERA</th>
                    <th className="py-3 px-4 font-medium">Plan</th>
                    <th className="py-3 px-4 font-medium text-right">Usage</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.agencies.map((ag) => (
                    <tr key={ag.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{ag.name}</div>
                        <div className="text-slate-500 font-mono">{ag.customDomain || ag.slug}</div>
                      </td>
                      <td className="py-3 px-4 font-mono">
                        {ag.countryCode} · {ag.defaultCurrency}
                        <div className="text-slate-500">{ag.reraOfficeNo || 'Pending RERA'}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{ag.planName}</div>
                        <div className="font-mono text-slate-500">${ag.planPrice}/mo</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {ag.usersCount} users · {ag.listingsCount} listings · {ag.leadsCount} leads
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`font-medium capitalize ${
                            ag.status === 'active' ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {ag.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleImpersonate(ag.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#0D5C54] text-white hover:bg-[#09443e]"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Login as Admin</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleAgencyStatus(ag.id, ag.status)}
                          className="px-2.5 py-1 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-100"
                        >
                          {ag.status === 'active' ? 'Suspend' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <form onSubmit={handleCreateAgency} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-[#0D5C54]" />
                Provision New Multi-Tenant Agency
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input
                  required
                  placeholder="Agency Name (e.g., Horizon Realty Abu Dhabi)"
                  value={newAgency.name}
                  onChange={(e) =>
                    setNewAgency({
                      ...newAgency,
                      name: e.target.value,
                      slug: e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
                    })
                  }
                  className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
                <input
                  required
                  placeholder="Tenant Slug"
                  value={newAgency.slug}
                  onChange={(e) => setNewAgency({ ...newAgency, slug: e.target.value })}
                  className="px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                />
                <input
                  placeholder="Custom Domain (e.g., horizon.ae)"
                  value={newAgency.customDomain}
                  onChange={(e) => setNewAgency({ ...newAgency, customDomain: e.target.value })}
                  className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
                <select
                  value={newAgency.countryCode}
                  onChange={(e) =>
                    setNewAgency({
                      ...newAgency,
                      countryCode: e.target.value,
                      defaultCurrency: e.target.value === 'IN' ? 'INR' : 'AED',
                    })
                  }
                  className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="AE">UAE (AED / VAT 5%)</option>
                  <option value="IN">India (INR / GST 18%)</option>
                </select>
                <input
                  placeholder="RERA / MahaRERA Office No"
                  value={newAgency.reraOfficeNo}
                  onChange={(e) => setNewAgency({ ...newAgency, reraOfficeNo: e.target.value })}
                  className="px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                />
                <select
                  value={newAgency.planId}
                  onChange={(e) => setNewAgency({ ...newAgency, planId: e.target.value })}
                  className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  {data.plans.map((pl) => (
                    <option key={pl.id} value={pl.id}>
                      {pl.name} (${pl.priceAmount}/{pl.billingCycle})
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium"
              >
                Provision Agency Tenant
              </button>
            </form>
          </div>
        )}

        {/* MODULE 3: SUBSCRIPTION PLANS & BILLING */}
        {module === 'plans' && data && (
          <div className="space-y-6">
            <h1 className="text-2xl font-semibold text-slate-900">Subscription Plans &amp; Feature Toggles</h1>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {data.plans.map((pl) => (
                <div key={pl.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                  <div>
                    <div className="text-xs text-slate-500 capitalize">
                      {pl.billingCycle} · {pl.pricingModel.replace('_', ' ')}
                    </div>
                    <h2 className="text-lg font-semibold text-slate-900">{pl.name}</h2>
                    <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-[#0D5C54]">
                      ${pl.priceAmount}
                    </div>
                  </div>
                  <div className="text-xs text-slate-600 font-mono tabular-nums space-y-1 border-y border-slate-100 py-3">
                    <div>Max Users: {pl.maxUsers}</div>
                    <div>Max Listings: {pl.maxListings}</div>
                    <div>Storage: {pl.maxStorageGb} GB</div>
                    <div>WhatsApp Credits/mo: {pl.monthlyWhatsappCredits.toLocaleString()}</div>
                  </div>
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-slate-900">Per-Plan Feature Entitlements</div>
                    {Object.entries(pl.features || {}).map(([k, val]) => (
                      <label key={k} className="flex items-center justify-between text-xs text-slate-700 cursor-pointer">
                        <span className="capitalize">{k.replace(/([A-Z])/g, ' $1')}</span>
                        <input
                          type="checkbox"
                          checked={Boolean(val)}
                          onChange={() => handleTogglePlanFeature(pl.id, pl.features, k)}
                          className="accent-[#0D5C54]"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* MODULE 4: GLOBAL MASTERS */}
        {module === 'masters' && data && (
          <div className="space-y-6">
            <h1 className="text-2xl font-semibold text-slate-900">Global Masters &amp; Location Hierarchy</h1>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2.5 px-4">Level</th>
                      <th className="py-2.5 px-4">English</th>
                      <th className="py-2.5 px-4">Arabic (RTL)</th>
                      <th className="py-2.5 px-4">Hindi</th>
                      <th className="py-2.5 px-4 text-right">Coordinates</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.locations.map((loc) => (
                      <tr key={loc.id}>
                        <td className="py-2 px-4 font-mono capitalize text-slate-500">{loc.level}</td>
                        <td className="py-2 px-4 font-medium text-slate-900">{loc.name}</td>
                        <td className="py-2 px-4 text-slate-700" dir="rtl">{loc.nameAr || '—'}</td>
                        <td className="py-2 px-4 text-slate-700">{loc.nameHi || '—'}</td>
                        <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-500">
                          {loc.latitude ? `${Number(loc.latitude).toFixed(3)}, ${Number(loc.longitude).toFixed(3)}` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <form onSubmit={handleAddLocation} className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3 h-fit">
                <h2 className="text-sm font-semibold text-slate-900">Add Global Location Node</h2>
                <select
                  value={newLoc.level}
                  onChange={(e) => setNewLoc({ ...newLoc, level: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="country">Country</option>
                  <option value="city">City</option>
                  <option value="area">Area</option>
                  <option value="community">Community</option>
                  <option value="building">Building</option>
                </select>
                <input
                  required
                  placeholder="English Name (e.g., Business Bay)"
                  value={newLoc.name}
                  onChange={(e) => setNewLoc({ ...newLoc, name: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
                <input
                  placeholder="Arabic Name"
                  value={newLoc.nameAr}
                  onChange={(e) => setNewLoc({ ...newLoc, nameAr: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  dir="rtl"
                />
                <input
                  placeholder="Hindi Name"
                  value={newLoc.nameHi}
                  onChange={(e) => setNewLoc({ ...newLoc, nameHi: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
                <button
                  type="submit"
                  className="w-full py-2 rounded-lg bg-[#0D5C54] text-white text-xs font-medium hover:bg-[#09443e]"
                >
                  Save Location to Master
                </button>
              </form>
            </div>
          </div>
        )}

        {/* MODULE 5: WEBSITE TEMPLATES & PLATFORM CMS */}
        {module === 'cms' && data && (
          <div className="space-y-6">
            <h1 className="text-2xl font-semibold text-slate-900">Website Templates &amp; Platform CMS</h1>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {(
                ((data.settings?.['platform_cms']?.['templates'] as Array<{
                  id: string;
                  name: string;
                  accent: string;
                  style: string;
                }>) || [])
              ).map((tpl) => (
                <div key={tpl.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <div className="h-20 rounded-lg flex items-end p-3 text-white font-display text-base" style={{ backgroundColor: tpl.accent }}>
                    {tpl.name}
                  </div>
                  <div className="text-xs text-slate-600">{tpl.style} · Responsive SEO Schema.org Ready</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* MODULE 6: INTEGRATIONS HUB */}
        {module === 'integrations' && data && (
          <div className="space-y-6">
            <h1 className="text-2xl font-semibold text-slate-900">Central Integrations Hub</h1>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {Object.entries(
                (data.settings?.['integrations_hub'] || {}) as Record<string, Record<string, unknown>>
              ).map(([key, cfg]) => (
                <div key={key} className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-slate-900 capitalize">{key.replace(/_/g, ' ')}</span>
                      <span className={`text-xs font-medium ${cfg['enabled'] ? 'text-emerald-700' : 'text-slate-400'}`}>
                        {cfg['enabled'] ? 'Enabled' : 'Standby'}
                      </span>
                    </div>
                    <div className="mt-1.5 text-xs text-slate-500 font-mono break-all">
                      {String(cfg['endpoint'] || cfg['provider'] || cfg['webhookPath'] || cfg['host'] || 'Managed Connector')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleIntegration(key)}
                    className="w-full py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {cfg['enabled'] ? 'Disable Connector' : 'Enable Connector'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* MODULE 7: SUPPORT, AUDIT LOGS & SECURITY */}
        {module === 'security' && data && (
          <div className="space-y-6">
            <h1 className="text-2xl font-semibold text-slate-900">Support Tickets, Audit Trail &amp; Security</h1>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">Active Agency Support Tickets</h2>
              <div className="divide-y divide-slate-100 text-xs">
                {data.tickets.map((tk) => (
                  <div key={tk.id} className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-medium text-slate-900">{tk.subject}</div>
                      <div className="text-slate-500 font-mono">
                        {tk.createdByEmail} · Priority: {tk.priority} · Status: {tk.status}
                      </div>
                    </div>
                    {tk.status !== 'resolved' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/v1/super-admin/tickets/${tk.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ status: 'resolved' }),
                          });
                          await loadAll();
                        }}
                        className="px-3 py-1 rounded-md bg-slate-900 text-white"
                      >
                        Resolve
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-semibold text-slate-900">Immutable Audit Logs</h2>
                <input
                  type="text"
                  placeholder="Filter actions (IMPERSONATION, EXPORT, ROLE)..."
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg w-64"
                />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 px-3">Timestamp</th>
                      <th className="py-2 px-3">Action</th>
                      <th className="py-2 px-3">Entity</th>
                      <th className="py-2 px-3">Impersonated</th>
                      <th className="py-2 px-3">Metadata</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono">
                    {data.auditLogs
                      .filter((a) => !auditSearch || a.action.toLowerCase().includes(auditSearch.toLowerCase()))
                      .map((a) => (
                        <tr key={a.id}>
                          <td className="py-2 px-3 text-slate-500 whitespace-nowrap">
                            {new Date(a.createdAt).toLocaleString()}
                          </td>
                          <td className="py-2 px-3 font-medium text-slate-900">{a.action}</td>
                          <td className="py-2 px-3 text-slate-600">{a.entityType}</td>
                          <td className="py-2 px-3 text-amber-700">{a.impersonatedBySuperAdminId ? 'YES' : '—'}</td>
                          <td className="py-2 px-3 text-slate-500 max-w-xs truncate">
                            {JSON.stringify(a.metadata)}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
