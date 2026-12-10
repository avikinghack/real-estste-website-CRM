import React from 'react';
import { Building2, Globe, ShieldCheck, Smartphone, LogIn, ArrowLeftRight } from 'lucide-react';
import type { PersonaItem, SessionUser } from '../lib/api';
import type { CurrencyCode, LangCode } from '../lib/i18n';

export type AppSurface = '/' | '/crm' | '/super-admin' | '/agent';

interface TopSurfaceBarProps {
  surface: AppSurface;
  onNavigate: (s: AppSurface) => void;
  session: SessionUser | null;
  personas: PersonaItem[];
  onSwitchPersona: (userId: string) => void;
  onGoogleLogin: () => void;
  onStopImpersonate: () => void;
  lang: LangCode;
  onLangChange: (l: LangCode) => void;
  currency: CurrencyCode;
  onCurrencyChange: (c: CurrencyCode) => void;
}

export const TopSurfaceBar: React.FC<TopSurfaceBarProps> = ({
  surface,
  onNavigate,
  session,
  personas,
  onSwitchPersona,
  onGoogleLogin,
  onStopImpersonate,
  lang,
  onLangChange,
  currency,
  onCurrencyChange,
}) => {
  const navItems: Array<{ path: AppSurface; label: string; icon: React.ReactNode }> = [
    { path: '/', label: 'Storefront', icon: <Globe className="w-3.5 h-3.5" /> },
    { path: '/crm', label: 'Agency CRM', icon: <Building2 className="w-3.5 h-3.5" /> },
    { path: '/super-admin', label: 'Super Admin', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
    { path: '/agent', label: 'Agent PWA', icon: <Smartphone className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="bg-slate-950 text-slate-200 border-b border-slate-800">
      {session?.impersonatedBySuperAdminId && (
        <div className="bg-amber-600 text-white px-4 py-1.5 text-xs flex items-center justify-between gap-4">
          <span className="font-medium truncate">
            Super Admin Impersonation Active — Viewing {session.agencyName} as {session.fullName} (Recorded in Audit Logs)
          </span>
          <button
            type="button"
            onClick={onStopImpersonate}
            className="rounded bg-white/15 hover:bg-white/25 px-2.5 py-0.5 font-medium whitespace-nowrap shrink-0 transition-colors"
          >
            Return to Super Admin
          </button>
        </div>
      )}

      <div className="max-w-[1440px] mx-auto px-4 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
        {/* Surface Switcher */}
        <div className="flex items-center gap-1 overflow-x-auto">
          {navItems.map((item) => {
            const active = surface === item.path;
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => onNavigate(item.path)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#0D5C54] text-white'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Role / Tenant Switcher + Localization */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 rounded-md px-2 py-1">
            <ArrowLeftRight className="w-3 h-3 text-slate-400 shrink-0" />
            <select
              aria-label="Switch demo role and agency"
              value={session?.userId || ''}
              onChange={(e) => onSwitchPersona(e.target.value)}
              className="bg-transparent text-xs text-slate-100 focus:outline-none max-w-[230px] truncate cursor-pointer"
            >
              {personas.map((p) => (
                <option key={p.userId} value={p.userId} className="bg-slate-900 text-slate-100">
                  {p.roleName} · {p.agencyName} ({p.fullName.split(' ')[0]})
                </option>
              ))}
            </select>
          </div>

          <select
            aria-label="Language"
            value={lang}
            onChange={(e) => onLangChange(e.target.value as LangCode)}
            className="bg-slate-900 border border-slate-800 rounded-md px-2 py-1 text-xs text-slate-200 focus:outline-none cursor-pointer"
          >
            <option value="en">EN</option>
            <option value="ar">AR (RTL)</option>
            <option value="hi">HI</option>
          </select>

          <select
            aria-label="Currency"
            value={currency}
            onChange={(e) => onCurrencyChange(e.target.value as CurrencyCode)}
            className="bg-slate-900 border border-slate-800 rounded-md px-2 py-1 text-xs font-mono text-slate-200 focus:outline-none cursor-pointer"
          >
            <option value="AED">AED</option>
            <option value="INR">INR</option>
            <option value="USD">USD</option>
            <option value="EUR">EUR</option>
            <option value="GBP">GBP</option>
          </select>

          <button
            type="button"
            onClick={onGoogleLogin}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-700 text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <LogIn className="w-3 h-3" />
            <span>Google Sign-In</span>
          </button>
        </div>
      </div>
    </div>
  );
};
