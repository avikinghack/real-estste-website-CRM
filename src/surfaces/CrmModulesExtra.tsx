import React, { useState } from 'react';
import {
  Download,
  Send,
  Zap,
  FileCheck,
  RotateCcw,
  Webhook,
  Wrench,
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { apiFetch } from '../lib/api';
import { formatMoney } from '../lib/i18n';
import type { CrmOverviewPayload } from './crmTypes';

interface ExtraProps {
  module: string;
  data: CrmOverviewPayload;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export const CrmModulesExtra: React.FC<ExtraProps> = ({ module, data, onRefresh, onToast }) => {
  const cur = data.agency?.defaultCurrency || 'AED';
  const contactMap = new Map(data.contacts.map((c) => [c.id, c]));
  const propMap = new Map(data.properties.map((p) => [p.id, p]));
  const roleMap = new Map(data.roles.map((r) => [r.id, r]));

  // Module 11: Communication state
  const [commForm, setCommForm] = useState({
    contactId: data.contacts[0]?.id || '',
    channel: 'whatsapp',
    subject: '',
    body: '',
  });

  // Module 12: Campaign state
  const [campForm, setCampForm] = useState({ name: '', channel: 'whatsapp', segmentFilter: 'Hot Buyers', utmCampaign: '' });

  // Module 13: Document state
  const [docForm, setDocForm] = useState({ docType: 'mou', dealId: data.deals[0]?.id || '', fileName: '' });

  // Module 15: Maintenance Ticket
  const [maintForm, setMaintForm] = useState({ tenancyId: data.tenancies[0]?.id || '', title: '', category: 'hvac', estimatedCost: '1500' });

  // Module 18: Automation Rule
  const [ruleForm, setRuleForm] = useState({
    name: '',
    triggerEvent: 'lead_created',
    actionType: 'round_robin_assign',
  });

  // Module 19 & 20: CMS & Settings
  const agencySettings = (data.agency?.settings || {}) as Record<string, unknown>;
  const [cmsForm, setCmsForm] = useState({
    heroHeadline: String(agencySettings['heroHeadline'] || ''),
    heroSubheadline: String(agencySettings['heroSubheadline'] || ''),
    primaryColor: String(agencySettings['primaryColor'] || '#0D5C54'),
    seoTitle: String(agencySettings['seoTitle'] || ''),
    seoDescription: String(agencySettings['seoDescription'] || ''),
  });
  const [settingsForm, setSettingsForm] = useState({
    name: data.agency?.name || '',
    defaultCurrency: data.agency?.defaultCurrency || 'AED',
    reraOfficeNo: data.agency?.reraOfficeNo || '',
    taxRegistrationNo: data.agency?.taxRegistrationNo || '',
    taxRate: String(agencySettings['taxRate'] ?? 5),
  });

  // 11. COMMUNICATION CENTRE
  if (module === 'comms') {
    return (
      <div className="space-y-6">
        <h1 className="text-xl font-semibold text-slate-900">11. Unified Communication Centre</h1>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiFetch('/api/v1/crm/communications', { method: 'POST', body: JSON.stringify(commForm) });
              setCommForm({ ...commForm, subject: '', body: '' });
              onToast('Message logged on contact timeline.');
              await onRefresh();
            }}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3 h-fit"
          >
            <h2 className="text-sm font-semibold text-slate-900">Send / Log Outreach</h2>
            <select
              value={commForm.contactId}
              onChange={(e) => setCommForm({ ...commForm, contactId: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              {data.contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName} ({c.phonePrimary})
                </option>
              ))}
            </select>
            <div className="flex gap-1 p-1 bg-slate-100 rounded-lg">
              {['whatsapp', 'email', 'sms', 'call', 'note'].map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setCommForm({ ...commForm, channel: ch })}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md capitalize ${
                    commForm.channel === ch ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {ch}
                </button>
              ))}
            </div>
            <input
              placeholder="Subject / Call summary"
              value={commForm.subject}
              onChange={(e) => setCommForm({ ...commForm, subject: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
            <textarea
              required
              rows={4}
              placeholder="Write WhatsApp message, email body, or call transcript..."
              value={commForm.body}
              onChange={(e) => setCommForm({ ...commForm, body: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#0D5C54] text-white text-xs font-medium hover:bg-[#09443e]"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send &amp; Save to Timeline</span>
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {data.communicationLogs.map((log) => (
              <div key={log.id} className="p-4 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900">
                    {log.contactId ? contactMap.get(log.contactId)?.fullName : 'Internal'} ·{' '}
                    <span className="uppercase font-mono text-[#0D5C54]">{log.channel}</span>
                  </span>
                  <span className="font-mono text-slate-400">{new Date(log.createdAt).toLocaleString()}</span>
                </div>
                {log.subject && <div className="text-xs font-medium text-slate-700">{log.subject}</div>}
                <p className="text-xs text-slate-600 leading-relaxed">{log.body}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 12. MARKETING & CAMPAIGNS + META LEAD ADS WEBHOOK
  if (module === 'campaigns') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-xl font-semibold text-slate-900">12. Marketing, Campaigns &amp; Meta Lead Ads Webhook</h1>
          <button
            type="button"
            onClick={async () => {
              await apiFetch('/api/v1/webhooks/meta-leads', {
                method: 'POST',
                body: JSON.stringify({
                  agencySlug: data.agency?.slug,
                  fullName: `Meta Prospect ${Math.floor(100 + Math.random() * 899)}`,
                  email: `lead${Math.floor(100 + Math.random() * 899)}@example.com`,
                  phone: `+97150${Math.floor(1000000 + Math.random() * 8999999)}`,
                  utmCampaign: 'meta_instant_live_test',
                  budgetMax: 5500000,
                }),
              });
              onToast('Simulated Meta Lead Ads webhook ingested into contacts & leads with 15-min SLA.');
              await onRefresh();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
          >
            <Webhook className="w-3.5 h-3.5" />
            <span>Test Live Meta Lead Webhook</span>
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 text-xs text-slate-600 font-mono">
          Webhook Endpoint: POST /api/v1/webhooks/meta-leads · Automatic deduplication by phone/email within {data.agency?.name}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {data.campaigns.map((c) => (
            <div key={c.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
              <div className="text-xs font-mono text-slate-500 uppercase">{c.channel} · {c.status}</div>
              <div className="text-sm font-semibold text-slate-900">{c.name}</div>
              <div className="text-xs text-slate-600">Segment: {c.segmentFilter}</div>
              <div className="pt-2 border-t border-slate-100 flex justify-between text-xs font-mono tabular-nums">
                <span>Sent: {c.sentCount}</span>
                <span className="text-[#0D5C54] font-semibold">Leads: {c.leadsGenerated}</span>
              </div>
            </div>
          ))}
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await apiFetch('/api/v1/crm/campaigns', { method: 'POST', body: JSON.stringify(campForm) });
            setCampForm({ name: '', channel: 'whatsapp', segmentFilter: 'Hot Buyers', utmCampaign: '' });
            onToast('Campaign launched and tracked.');
            await onRefresh();
          }}
          className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-4 gap-3"
        >
          <input
            required
            placeholder="Campaign Name"
            value={campForm.name}
            onChange={(e) => setCampForm({ ...campForm, name: e.target.value })}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
          />
          <select
            value={campForm.channel}
            onChange={(e) => setCampForm({ ...campForm, channel: e.target.value })}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="whatsapp">WhatsApp Broadcast</option>
            <option value="email">Email Drip</option>
            <option value="meta_ads">Meta Lead Ads</option>
            <option value="sms">SMS Blast</option>
          </select>
          <input
            placeholder="UTM Campaign Tag"
            value={campForm.utmCampaign}
            onChange={(e) => setCampForm({ ...campForm, utmCampaign: e.target.value })}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
          />
          <button type="submit" className="py-2 rounded-lg bg-[#0D5C54] text-white text-xs font-medium">
            Launch Campaign
          </button>
        </form>
      </div>
    );
  }

  // 13. DOCUMENTS & CONTRACTS
  if (module === 'documents') {
    return (
      <div className="space-y-6">
        <h1 className="text-xl font-semibold text-slate-900">13. Documents, Auto-Fill Contracts &amp; E-Signature</h1>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const generatedName =
              docForm.fileName || `${docForm.docType.toUpperCase()}_Deal_${docForm.dealId.slice(0, 6)}.pdf`;
            await apiFetch('/api/v1/crm/documents', {
              method: 'POST',
              body: JSON.stringify({ ...docForm, fileName: generatedName }),
            });
            setDocForm({ ...docForm, fileName: '' });
            onToast(`Auto-filled contract "${generatedName}" queued for e-signature.`);
            await onRefresh();
          }}
          className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-4 gap-3"
        >
          <select
            value={docForm.docType}
            onChange={(e) => setDocForm({ ...docForm, docType: e.target.value })}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="mou">Form F / Sale MOU</option>
            <option value="tenancy_contract">Ejari / Tenancy Contract</option>
            <option value="title_deed">Title Deed / Oqood</option>
            <option value="kyc">Passport / Emirates ID KYC</option>
            <option value="noc">Developer / Society NOC</option>
          </select>
          <select
            value={docForm.dealId}
            onChange={(e) => setDocForm({ ...docForm, dealId: e.target.value })}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="">Attach to Deal (optional)</option>
            {data.deals.map((d) => (
              <option key={d.id} value={d.id}>
                {d.pipelineType.toUpperCase()} · {formatMoney(d.dealValue, d.currency)} ({d.stage})
              </option>
            ))}
          </select>
          <input
            placeholder="Custom file name (or leave blank to auto-fill)"
            value={docForm.fileName}
            onChange={(e) => setDocForm({ ...docForm, fileName: e.target.value })}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
          />
          <button type="submit" className="py-2 rounded-lg bg-[#0D5C54] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5">
            <FileCheck className="w-3.5 h-3.5" />
            <span>Auto-Fill &amp; Send E-Sign</span>
          </button>
        </form>

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2.5 px-4">Document</th>
                <th className="py-2.5 px-4">Type</th>
                <th className="py-2.5 px-4">Expiry</th>
                <th className="py-2.5 px-4">E-Sign Status</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.documents.map((doc) => (
                <tr key={doc.id}>
                  <td className="py-2.5 px-4 font-medium text-slate-900">{doc.fileName}</td>
                  <td className="py-2.5 px-4 font-mono uppercase text-slate-500">{doc.docType}</td>
                  <td className="py-2.5 px-4 font-mono text-slate-600">
                    {doc.expiryDate ? new Date(doc.expiryDate).toLocaleDateString() : '—'}
                  </td>
                  <td className="py-2.5 px-4 capitalize font-medium text-[#0D5C54]">{doc.esignStatus}</td>
                  <td className="py-2.5 px-4 text-right">
                    {doc.esignStatus !== 'signed' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/v1/crm/documents/${doc.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ esignStatus: 'signed' }),
                          });
                          onToast('Marked document as signed.');
                          await onRefresh();
                        }}
                        className="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-50"
                      >
                        Mark Signed
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // 14. COMMISSIONS, ACCOUNTS & INVOICING
  if (module === 'finance') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-xl font-semibold text-slate-900">14. Commissions, GST/VAT Invoicing &amp; Accounting Export</h1>
          <a
            href="/api/v1/crm/exports/accounting-csv"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0D5C54] text-white text-xs font-medium hover:bg-[#09443e]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV (Tally / QuickBooks / Zoho)</span>
          </a>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-900">
            Tax Invoices ({data.agency?.countryCode === 'IN' ? 'India GST 18%' : 'UAE VAT 5%'})
          </div>
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2.5 px-4">Invoice #</th>
                <th className="py-2.5 px-4 text-right">Subtotal</th>
                <th className="py-2.5 px-4 text-right">Tax</th>
                <th className="py-2.5 px-4 text-right">Total</th>
                <th className="py-2.5 px-4 text-right">Paid</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {data.invoices.map((inv) => (
                <tr key={inv.id}>
                  <td className="py-2.5 px-4 font-semibold text-slate-900">{inv.invoiceNumber}</td>
                  <td className="py-2.5 px-4 text-right">{formatMoney(inv.subtotalAmount, inv.currency)}</td>
                  <td className="py-2.5 px-4 text-right text-slate-500">
                    {inv.taxRate}% ({formatMoney(inv.taxAmount, inv.currency)})
                  </td>
                  <td className="py-2.5 px-4 text-right font-semibold">{formatMoney(inv.totalAmount, inv.currency)}</td>
                  <td className="py-2.5 px-4 text-right text-emerald-700">{formatMoney(inv.amountPaid, inv.currency)}</td>
                  <td className="py-2.5 px-4 font-sans capitalize">{inv.status}</td>
                  <td className="py-2.5 px-4 text-right font-sans">
                    {inv.status !== 'paid' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/v1/crm/invoices/${inv.id}/payment`, {
                            method: 'POST',
                            body: JSON.stringify({}),
                          });
                          onToast(`Recorded full payment for ${inv.invoiceNumber}.`);
                          await onRefresh();
                        }}
                        className="px-2.5 py-1 rounded bg-slate-900 text-white hover:bg-slate-800"
                      >
                        Record Full Payment
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-900">
            Agent &amp; Co-Broker Commission Splits
          </div>
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2.5 px-4">Recipient</th>
                <th className="py-2.5 px-4">Role</th>
                <th className="py-2.5 px-4 text-right">Split %</th>
                <th className="py-2.5 px-4 text-right">Amount</th>
                <th className="py-2.5 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.commissionSplits.map((sp) => (
                <tr key={sp.id}>
                  <td className="py-2.5 px-4 font-medium text-slate-900">{sp.recipientName}</td>
                  <td className="py-2.5 px-4 text-slate-600">{sp.roleLabel}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{sp.splitPercent}%</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#0D5C54]">
                    {formatMoney(sp.amount, sp.currency)}
                  </td>
                  <td className="py-2.5 px-4 capitalize">{sp.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // 15. RENTAL & PROPERTY MANAGEMENT
  if (module === 'tenancies') {
    return (
      <div className="space-y-6">
        <h1 className="text-xl font-semibold text-slate-900">15. Rental &amp; Property Management</h1>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {data.tenancies.map((ten) => {
            const daysLeft = Math.ceil((new Date(ten.endDate).getTime() - Date.now()) / 86400000);
            const prop = propMap.get(ten.propertyId);
            const tenant = contactMap.get(ten.tenantContactId);
            const landlord = contactMap.get(ten.landlordContactId);
            return (
              <div key={ten.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-slate-500">{prop?.referenceCode || 'LEASE'}</span>
                  <span className={`font-medium ${daysLeft <= 60 ? 'text-amber-700' : 'text-emerald-700'}`}>
                    {daysLeft <= 90 ? `Renewal Alert: ${daysLeft} days left` : `${daysLeft} days remaining`}
                  </span>
                </div>
                <div className="text-sm font-semibold text-slate-900">{prop?.title || 'Managed Tenancy'}</div>
                <div className="text-xs text-slate-600">
                  Tenant: <span className="font-medium text-slate-900">{tenant?.fullName}</span> · Landlord:{' '}
                  <span className="font-medium text-slate-900">{landlord?.fullName}</span>
                </div>
                <div className="pt-2 border-t border-slate-100 grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                  <div>
                    <div className="text-slate-400 font-sans">Annual Rent</div>
                    <div className="font-semibold">{formatMoney(ten.annualRent, ten.currency)}</div>
                  </div>
                  <div>
                    <div className="text-slate-400 font-sans">Cheques</div>
                    <div className="font-semibold">{ten.chequesCount} installments</div>
                  </div>
                  <div>
                    <div className="text-slate-400 font-sans">Deposit</div>
                    <div className="font-semibold">{formatMoney(ten.securityDeposit, ten.currency)}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
            <Wrench className="w-4 h-4 text-[#0D5C54]" />
            Maintenance Tickets
          </h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiFetch('/api/v1/crm/maintenance', { method: 'POST', body: JSON.stringify(maintForm) });
              setMaintForm({ ...maintForm, title: '' });
              onToast('Maintenance ticket created.');
              await onRefresh();
            }}
            className="grid grid-cols-1 md:grid-cols-4 gap-3"
          >
            <select
              value={maintForm.tenancyId}
              onChange={(e) => setMaintForm({ ...maintForm, tenancyId: e.target.value })}
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              {data.tenancies.map((t) => (
                <option key={t.id} value={t.id}>
                  {propMap.get(t.propertyId)?.referenceCode || t.id.slice(0, 6)}
                </option>
              ))}
            </select>
            <input
              required
              placeholder="Issue description"
              value={maintForm.title}
              onChange={(e) => setMaintForm({ ...maintForm, title: e.target.value })}
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
            <input
              type="number"
              placeholder="Est. Cost"
              value={maintForm.estimatedCost}
              onChange={(e) => setMaintForm({ ...maintForm, estimatedCost: e.target.value })}
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
            />
            <button type="submit" className="py-2 rounded-lg bg-slate-900 text-white text-xs font-medium">
              Log Ticket
            </button>
          </form>

          <div className="divide-y divide-slate-100 text-xs">
            {data.maintenanceTickets.map((mt) => (
              <div key={mt.id} className="py-2.5 flex items-center justify-between">
                <div>
                  <span className="font-medium text-slate-900">{mt.title}</span>
                  <span className="ml-2 text-slate-500 font-mono uppercase">{mt.category}</span>
                </div>
                <div className="font-mono tabular-nums text-slate-700">
                  Est. {formatMoney(mt.estimatedCost || '0', cur)} · {mt.status}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 16. TEAM & HR
  if (module === 'team') {
    return (
      <div className="space-y-6">
        <h1 className="text-xl font-semibold text-slate-900">16. Team, Branches &amp; RERA Compliance</h1>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.teams.map((tm) => (
            <div key={tm.id} className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">{tm.branchName}</div>
              <div className="text-sm font-semibold text-slate-900">{tm.name}</div>
              <div className="mt-1 text-xs text-slate-600 font-mono">
                {data.users.filter((u) => u.teamId === tm.id).length} members assigned
              </div>
            </div>
          ))}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2.5 px-4">Advisor</th>
                <th className="py-2.5 px-4">Role</th>
                <th className="py-2.5 px-4">RERA Card</th>
                <th className="py-2.5 px-4">Expiry Alert</th>
                <th className="py-2.5 px-4 text-right">Monthly Target</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.users.map((u) => {
                const daysExp = u.reraExpiryDate
                  ? Math.ceil((new Date(u.reraExpiryDate).getTime() - Date.now()) / 86400000)
                  : null;
                return (
                  <tr key={u.id}>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">{u.fullName}</div>
                      <div className="text-slate-500">{u.email}</div>
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">{roleMap.get(u.roleId)?.name || 'Member'}</td>
                    <td className="py-2.5 px-4 font-mono">{u.reraCardNo || '—'}</td>
                    <td className="py-2.5 px-4 font-mono">
                      {daysExp !== null ? (
                        <span className={daysExp <= 30 ? 'text-red-700 font-semibold' : 'text-emerald-700'}>
                          {daysExp} days
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {Number(u.monthlyRevenueTarget || 0) > 0 ? formatMoney(u.monthlyRevenueTarget || '0', cur) : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // 17. REPORTS & ANALYTICS
  if (module === 'reports') {
    const bySource = new Map<string, number>();
    for (const l of data.leads) {
      bySource.set(l.source, (bySource.get(l.source) || 0) + 1);
    }
    const sourceChart = Array.from(bySource.entries()).map(([source, count]) => ({ source, count }));
    const totalPipeline = data.deals.reduce((s, d) => s + Number(d.dealValue || 0), 0);
    const totalCommission = data.deals.reduce((s, d) => s + Number(d.grossCommissionAmount || 0), 0);

    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-semibold text-slate-900">17. Reports &amp; Revenue Analytics</h1>
          <a
            href="/api/v1/crm/exports/accounting-csv"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </a>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Total Pipeline Volume</div>
            <div className="mt-1 font-mono tabular-nums text-xl font-semibold text-slate-900">{formatMoney(totalPipeline, cur)}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Projected Gross Commission</div>
            <div className="mt-1 font-mono tabular-nums text-xl font-semibold text-[#0D5C54]">{formatMoney(totalCommission, cur)}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Avg. First Response</div>
            <div className="mt-1 font-mono tabular-nums text-xl font-semibold text-slate-900">8.4 min</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Avg. Days on Market</div>
            <div className="mt-1 font-mono tabular-nums text-xl font-semibold text-slate-900">27 days</div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-4">Lead Volume by Acquisition Channel</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sourceChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="source" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#0D5C54" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    );
  }

  // 18. AUTOMATION & WORKFLOWS (IFTTT BUILDER)
  if (module === 'automations') {
    return (
      <div className="space-y-6">
        <h1 className="text-xl font-semibold text-slate-900">18. Automation &amp; If-This-Then-That Workflows</h1>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await apiFetch('/api/v1/crm/automations', { method: 'POST', body: JSON.stringify(ruleForm) });
            setRuleForm({ ...ruleForm, name: '' });
            onToast('Automation rule saved to PostgreSQL.');
            await onRefresh();
          }}
          className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-4 gap-3"
        >
          <input
            required
            placeholder="Rule Name"
            value={ruleForm.name}
            onChange={(e) => setRuleForm({ ...ruleForm, name: e.target.value })}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
          />
          <select
            value={ruleForm.triggerEvent}
            onChange={(e) => setRuleForm({ ...ruleForm, triggerEvent: e.target.value })}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="lead_created">IF: New Lead Captured</option>
            <option value="sla_breached">IF: 15-Min SLA Breached</option>
            <option value="deal_stage_changed">IF: Deal Stage Changed</option>
            <option value="rera_expiring">IF: RERA Permit Expiring &lt;30d</option>
            <option value="tenancy_renewal_90d">IF: Tenancy Renewal 90d</option>
          </select>
          <select
            value={ruleForm.actionType}
            onChange={(e) => setRuleForm({ ...ruleForm, actionType: e.target.value })}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="round_robin_assign">THEN: Round-Robin Assign Agent</option>
            <option value="escalate_manager">THEN: Escalate to Sales Manager</option>
            <option value="create_task">THEN: Create Follow-Up Task</option>
            <option value="send_whatsapp">THEN: Send WhatsApp Template</option>
          </select>
          <button type="submit" className="py-2 rounded-lg bg-[#0D5C54] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5">
            <Zap className="w-3.5 h-3.5" /> Add Workflow
          </button>
        </form>

        <div className="space-y-3">
          {data.automationRules.map((rule) => (
            <div key={rule.id} className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-semibold text-slate-900">{rule.name}</div>
                <div className="text-xs text-slate-500 font-mono mt-0.5">
                  IF {rule.triggerEvent} → THEN {rule.actionType} · {rule.runsCount} executions
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await apiFetch(`/api/v1/crm/automations/${rule.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ isActive: !rule.isActive }),
                  });
                  await onRefresh();
                }}
                className={`px-3 py-1 rounded-md text-xs font-medium border ${
                  rule.isActive
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 text-slate-500'
                }`}
              >
                {rule.isActive ? 'Active' : 'Paused'}
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 19. AGENCY WEBSITE CMS
  if (module === 'cms') {
    return (
      <div className="space-y-6">
        <h1 className="text-xl font-semibold text-slate-900">19. Agency Website CMS &amp; SEO</h1>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await apiFetch('/api/v1/crm/settings', {
              method: 'PATCH',
              body: JSON.stringify({ settings: cmsForm }),
            });
            onToast('Agency Storefront CMS & SEO meta tags updated live in PostgreSQL.');
            await onRefresh();
          }}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 max-w-2xl"
        >
          <label className="block text-xs font-medium text-slate-700">
            Storefront Hero Headline
            <input
              value={cmsForm.heroHeadline}
              onChange={(e) => setCmsForm({ ...cmsForm, heroHeadline: e.target.value })}
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </label>
          <label className="block text-xs font-medium text-slate-700">
            Storefront Subheadline
            <textarea
              rows={2}
              value={cmsForm.heroSubheadline}
              onChange={(e) => setCmsForm({ ...cmsForm, heroSubheadline: e.target.value })}
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </label>
          <div className="grid grid-cols-2 gap-4">
            <label className="block text-xs font-medium text-slate-700">
              Brand Accent Color
              <input
                type="color"
                value={cmsForm.primaryColor}
                onChange={(e) => setCmsForm({ ...cmsForm, primaryColor: e.target.value })}
                className="mt-1 h-10 w-full border border-slate-200 rounded-lg p-1"
              />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              SEO Title Tag
              <input
                value={cmsForm.seoTitle}
                onChange={(e) => setCmsForm({ ...cmsForm, seoTitle: e.target.value })}
                className="mt-1 w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </label>
          </div>
          <label className="block text-xs font-medium text-slate-700">
            SEO Meta Description
            <textarea
              rows={2}
              value={cmsForm.seoDescription}
              onChange={(e) => setCmsForm({ ...cmsForm, seoDescription: e.target.value })}
              className="mt-1 w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </label>
          <button type="submit" className="px-5 py-2 rounded-lg bg-[#0D5C54] text-white text-xs font-medium hover:bg-[#09443e]">
            Publish Website Changes
          </button>
        </form>
      </div>
    );
  }

  // 20. SETTINGS, RBAC MATRIX & SOFT-DELETE RECYCLE BIN
  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold text-slate-900">20. Agency Settings, RBAC Matrix &amp; Recycle Bin</h1>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await apiFetch('/api/v1/crm/settings', {
            method: 'PATCH',
            body: JSON.stringify({
              name: settingsForm.name,
              defaultCurrency: settingsForm.defaultCurrency,
              reraOfficeNo: settingsForm.reraOfficeNo,
              taxRegistrationNo: settingsForm.taxRegistrationNo,
              settings: { taxRate: Number(settingsForm.taxRate) },
            }),
          });
          onToast('Agency profile & tax configuration saved.');
          await onRefresh();
        }}
        className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4"
      >
        <label className="text-xs font-medium text-slate-700">
          Agency Name
          <input
            value={settingsForm.name}
            onChange={(e) => setSettingsForm({ ...settingsForm, name: e.target.value })}
            className="mt-1 w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
          />
        </label>
        <label className="text-xs font-medium text-slate-700">
          RERA / MahaRERA Office No
          <input
            value={settingsForm.reraOfficeNo}
            onChange={(e) => setSettingsForm({ ...settingsForm, reraOfficeNo: e.target.value })}
            className="mt-1 w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
          />
        </label>
        <label className="text-xs font-medium text-slate-700">
          VAT / GST Rate (%)
          <input
            type="number"
            value={settingsForm.taxRate}
            onChange={(e) => setSettingsForm({ ...settingsForm, taxRate: e.target.value })}
            className="mt-1 w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
          />
        </label>
        <div className="md:col-span-3">
          <button type="submit" className="px-4 py-2 rounded-lg bg-[#0D5C54] text-white text-xs font-medium">
            Save Company Settings
          </button>
        </div>
      </form>

      {/* RBAC Permissions Matrix (Audit-Logged) */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-900">
          Role-Based Access Control (Changes recorded in audit_logs)
        </div>
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
            <tr>
              <th className="py-2.5 px-4">Role</th>
              <th className="py-2.5 px-4">Data Scope</th>
              <th className="py-2.5 px-4 text-center">Approve Listings</th>
              <th className="py-2.5 px-4 text-center">Manage Finance</th>
              <th className="py-2.5 px-4 text-center">Export CSV</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.roles.map((r) => {
              const p = r.permissions || {};
              const toggleFlag = async (flag: string) => {
                const next = { ...p, [flag]: !p[flag] };
                await apiFetch(`/api/v1/crm/roles/${r.id}`, {
                  method: 'PATCH',
                  body: JSON.stringify({ permissions: next }),
                });
                onToast(`Updated permission "${flag}" for ${r.name} (logged in audit_logs).`);
                await onRefresh();
              };
              return (
                <tr key={r.id}>
                  <td className="py-2.5 px-4 font-medium text-slate-900">{r.name}</td>
                  <td className="py-2.5 px-4 font-mono uppercase text-slate-600">{String(p['scope'] || 'own')}</td>
                  <td className="py-2.5 px-4 text-center">
                    <input type="checkbox" checked={Boolean(p['canApproveListings'])} onChange={() => toggleFlag('canApproveListings')} className="accent-[#0D5C54]" />
                  </td>
                  <td className="py-2.5 px-4 text-center">
                    <input type="checkbox" checked={Boolean(p['canManageFinance'])} onChange={() => toggleFlag('canManageFinance')} className="accent-[#0D5C54]" />
                  </td>
                  <td className="py-2.5 px-4 text-center">
                    <input type="checkbox" checked={Boolean(p['canExportData'])} onChange={() => toggleFlag('canExportData')} className="accent-[#0D5C54]" />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Soft-Delete Recycle Bin */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">Soft-Delete Recycle Bin ({data.recycleBinProperties.length})</h2>
        {data.recycleBinProperties.length === 0 ? (
          <p className="text-xs text-slate-500">Recycle bin is empty. Soft-deleted listings appear here for recovery.</p>
        ) : (
          <div className="divide-y divide-slate-100 text-xs">
            {data.recycleBinProperties.map((rp) => (
              <div key={rp.id} className="py-2.5 flex items-center justify-between">
                <div>
                  <span className="font-mono text-slate-500 mr-2">{rp.referenceCode}</span>
                  <span className="font-medium text-slate-900">{rp.title}</span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/api/v1/crm/properties/${rp.id}/restore`, { method: 'POST' });
                    onToast(`Restored ${rp.referenceCode} to Draft status.`);
                    await onRefresh();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Restore
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
