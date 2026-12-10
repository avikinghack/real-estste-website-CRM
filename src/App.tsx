import { useCallback, useEffect, useState } from 'react';
import { apiFetch, setMemoryToken, type PersonaItem, type SessionUser } from './lib/api';
import { signInWithGoogle } from './lib/firebase';
import type { CurrencyCode, LangCode } from './lib/i18n';
import { TopSurfaceBar, type AppSurface } from './components/TopSurfaceBar';
import { StorefrontSurface } from './surfaces/StorefrontSurface';
import { CrmSurface } from './surfaces/CrmSurface';
import { SuperAdminSurface } from './surfaces/SuperAdminSurface';
import { AgentPwaSurface } from './surfaces/AgentPwaSurface';

function resolveSurface(pathname: string): AppSurface {
  if (pathname.startsWith('/crm')) return '/crm';
  if (pathname.startsWith('/super-admin')) return '/super-admin';
  if (pathname.startsWith('/agent')) return '/agent';
  return '/';
}

export default function App() {
  const [surface, setSurface] = useState<AppSurface>(() => resolveSurface(window.location.pathname));
  const [session, setSession] = useState<SessionUser | null>(null);
  const [personas, setPersonas] = useState<PersonaItem[]>([]);
  const [lang, setLang] = useState<LangCode>('en');
  const [currency, setCurrency] = useState<CurrencyCode>('AED');
  const [authBanner, setAuthBanner] = useState<string | null>(null);

  const navigate = useCallback((next: AppSurface) => {
    setSurface(next);
    if (window.location.pathname !== next) {
      window.history.pushState({}, '', next);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPop = () => setSurface(resolveSurface(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Apply RTL direction cleanly when Arabic is active
  useEffect(() => {
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    Promise.all([
      apiFetch<{ session: SessionUser | null; token?: string }>('/api/v1/auth/me'),
      apiFetch<{ personas: PersonaItem[] }>('/api/v1/auth/personas'),
    ])
      .then(([meRes, pRes]) => {
        if (meRes.token) setMemoryToken(meRes.token);
        setSession(meRes.session);
        setPersonas(pRes.personas);
      })
      .catch((err) => {
        console.error('Session bootstrap error:', err);
      });
  }, []);

  const handleSwitchPersona = async (userId: string) => {
    try {
      const res = await apiFetch<{ session: SessionUser; token: string }>('/api/v1/auth/demo-switch', {
        method: 'POST',
        body: JSON.stringify({ userId }),
      });
      setMemoryToken(res.token);
      setSession(res.session);
      if (res.session.agencySlug === 'meridian-india') setCurrency('INR');
      else if (res.session.agencySlug === 'aurelia-dubai') setCurrency('AED');
    } catch (err) {
      setAuthBanner(err instanceof Error ? err.message : 'Unable to switch persona.');
    }
  };

  const handleGoogleLogin = async () => {
    try {
      const cred = await signInWithGoogle();
      const idToken = await cred.user.getIdToken();
      const res = await apiFetch<{ session: SessionUser; token: string }>('/api/v1/auth/firebase', {
        method: 'POST',
        headers: { Authorization: `Bearer ${idToken}` },
      });
      setMemoryToken(res.token);
      setSession(res.session);
      setAuthBanner(`Signed in via Google as ${res.session.fullName} (${res.session.roleName}).`);
      window.setTimeout(() => setAuthBanner(null), 5000);
    } catch (err) {
      setAuthBanner(err instanceof Error ? err.message : 'Google Sign-In was cancelled.');
    }
  };

  const handleStopImpersonate = async () => {
    const res = await apiFetch<{ session: SessionUser; token: string }>('/api/v1/super-admin/stop-impersonate', {
      method: 'POST',
    });
    setMemoryToken(res.token);
    setSession(res.session);
    navigate('/super-admin');
  };

  const handleSwitchToSuperAdmin = () => {
    const sa = personas.find((p) => p.roleName === 'Super Admin');
    if (sa) handleSwitchPersona(sa.userId);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9FA] text-slate-900">
      <TopSurfaceBar
        surface={surface}
        onNavigate={navigate}
        session={session}
        personas={personas}
        onSwitchPersona={handleSwitchPersona}
        onGoogleLogin={handleGoogleLogin}
        onStopImpersonate={handleStopImpersonate}
        lang={lang}
        onLangChange={setLang}
        currency={currency}
        onCurrencyChange={setCurrency}
      />

      {authBanner && (
        <div className="bg-slate-900 text-emerald-300 text-xs px-4 py-2 text-center">
          {authBanner}
        </div>
      )}

      <div className="flex-1">
        {surface === '/' && <StorefrontSurface lang={lang} currency={currency} />}
        {surface === '/crm' && <CrmSurface session={session} />}
        {surface === '/super-admin' && (
          <SuperAdminSurface
            session={session}
            onSessionUpdate={setSession}
            onNavigateCrm={() => navigate('/crm')}
            onSwitchToSuperAdmin={handleSwitchToSuperAdmin}
          />
        )}
        {surface === '/agent' && <AgentPwaSurface session={session} currency={currency} />}
      </div>
    </div>
  );
}
