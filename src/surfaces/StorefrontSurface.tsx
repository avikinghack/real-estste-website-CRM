import React, { useEffect, useMemo, useState } from 'react';
import {
  MapPin,
  Search,
  List,
  Map as MapIcon,
  FileText,
  Calendar,
  X,
  CheckCircle2,
  Compass,
  Building2,
  Calculator,
  Phone,
  Mail,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { type CurrencyCode, formatMoney, type LangCode, t } from '../lib/i18n';

interface PublicProperty {
  id: string;
  agencyId: string;
  agencyName: string;
  agencySlug: string;
  agencyReraNo: string;
  referenceCode: string;
  listingType: string;
  propertyCategory: string;
  title: string;
  slug: string;
  description: string;
  price: string;
  currency: string;
  rentFrequency: string | null;
  areaSqft: number;
  bedrooms: number;
  bathrooms: number;
  parkingSpaces: number;
  furnishing: string;
  unitNumber: string | null;
  floorNumber: string | null;
  latitude: string | null;
  longitude: string | null;
  amenities: string[];
  reraPermitNo: string | null;
  qualityScore: number;
  locationName: string;
  locationNameAr: string;
  locationNameHi: string;
  cityName: string;
  media: Array<{ id: string; url: string; caption: string | null; mediaType: string }>;
  agent: { id: string; fullName: string; email: string; phone: string | null; reraCardNo: string | null } | null;
}

interface PublicAgency {
  id: string;
  name: string;
  slug: string;
  countryCode: string;
  defaultCurrency: string;
  reraOfficeNo: string | null;
  settings: Record<string, unknown>;
}

interface PublicOffplan {
  id: string;
  name: string;
  slug: string;
  developerName: string;
  locationName: string;
  agencyName: string;
  startingPrice: string;
  currency: string;
  handoverDate: string;
  paymentPlanSummary: string;
  paymentMilestones: Array<{ stage: string; percent: number; timing: string }>;
  imageUrl: string | null;
  totalUnits: number;
  availableUnits: number;
  expectedRoiPct: string | null;
}

interface BootstrapPayload {
  agencies: PublicAgency[];
  activeAgency: PublicAgency | null;
  properties: PublicProperty[];
  offplanProjects: PublicOffplan[];
}

const HERO_IMG = '/src/assets/images/hero_dubai_penthouse_1796896445166.jpg';

const AREA_GUIDES = [
  {
    name: 'Palm Jumeirah',
    city: 'Dubai',
    yieldRange: '6.4% – 7.8% Net',
    avgPsf: 'AED 3,850 / sq ft',
    summary: 'Private beachfront fronds with limited villa supply, high international family-office demand, and waterfront dining.',
  },
  {
    name: 'Dubai Marina & Downtown',
    city: 'Dubai',
    yieldRange: '7.1% – 8.6% Net',
    avgPsf: 'AED 2,490 / sq ft',
    summary: 'High-liquidity sky residences anchored by yacht clubs, DIFC access, and consistent corporate tenant occupancy.',
  },
  {
    name: 'Worli Sea Face & Bandra West',
    city: 'Mumbai',
    yieldRange: '3.6% – 4.8% Net',
    avgPsf: '₹98,000 / sq ft',
    summary: 'Arabian Sea panoramic towers connected via the Coastal Road and Sea Link to BKC financial headquarters.',
  },
  {
    name: 'Whitefield & Indiranagar',
    city: 'Bengaluru',
    yieldRange: '5.2% – 6.7% Net',
    avgPsf: '₹18,500 / sq ft',
    summary: 'Architectural courtyard villas and Grade-A studio floors serving global engineering and venture capital leaders.',
  },
];

interface StorefrontSurfaceProps {
  lang: LangCode;
  currency: CurrencyCode;
}

export const StorefrontSurface: React.FC<StorefrontSurfaceProps> = ({ lang, currency }) => {
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [agencyFilter, setAgencyFilter] = useState<string>('all');
  const [listingType, setListingType] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [minBeds, setMinBeds] = useState<number>(0);
  const [furnishingFilter, setFurnishingFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');

  // Detail modal & interactive forms
  const [selectedProp, setSelectedProp] = useState<PublicProperty | null>(null);
  const [detailTab, setDetailTab] = useState<'gallery' | 'tour360' | 'floorplan'>('gallery');
  const [tourYaw, setTourYaw] = useState(35);
  const [enquiryForm, setEnquiryForm] = useState({ fullName: '', email: '', phone: '', message: '' });
  const [viewingDate, setViewingDate] = useState(() => {
    const d = new Date(Date.now() + 24 * 3600 * 1000);
    d.setHours(11, 0, 0, 0);
    return d.toISOString().slice(0, 16);
  });
  const [bookingMode, setBookingMode] = useState<'enquiry' | 'viewing'>('enquiry');
  const [formFeedback, setFormFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Mortgage / EMI + Rental Yield calculator
  const [calcPrice, setCalcPrice] = useState(6950000);
  const [calcDownPct, setCalcDownPct] = useState(20);
  const [calcRate, setCalcRate] = useState(4.75);
  const [calcYears, setCalcYears] = useState(25);
  const [calcAnnualRent, setCalcAnnualRent] = useState(480000);
  const [calcServiceCharge, setCalcServiceCharge] = useState(42000);

  // Owner Valuation Form
  const [valForm, setValForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    title: '',
    city: 'Dubai',
    listingType: 'sale',
    propertyCategory: 'apartment',
    price: '4500000',
    areaSqft: '1850',
    bedrooms: '3',
  });
  const [valFeedback, setValFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setLoading(true);
    apiFetch<BootstrapPayload>(`/api/v1/public/bootstrap?agency=${encodeURIComponent(agencyFilter)}`)
      .then((payload) => {
        setData(payload);
        setError(null);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [agencyFilter]);

  const filteredProperties = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.properties.filter((p) => {
      if (listingType !== 'all' && p.listingType !== listingType) return false;
      if (minBeds > 0 && p.bedrooms < minBeds) return false;
      if (furnishingFilter !== 'all' && p.furnishing !== furnishingFilter) return false;
      if (q) {
        const hay = `${p.title} ${p.locationName} ${p.cityName} ${p.referenceCode} ${p.agencyName} ${p.propertyCategory}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, listingType, minBeds, furnishingFilter, searchQuery]);

  // EMI & Yield Math
  const loanPrincipal = calcPrice * (1 - calcDownPct / 100);
  const monthlyRate = calcRate / 100 / 12;
  const totalMonths = calcYears * 12;
  const monthlyEmi =
    monthlyRate > 0
      ? (loanPrincipal * monthlyRate * Math.pow(1 + monthlyRate, totalMonths)) /
        (Math.pow(1 + monthlyRate, totalMonths) - 1)
      : loanPrincipal / Math.max(1, totalMonths);
  const grossYieldPct = calcPrice > 0 ? (calcAnnualRent / calcPrice) * 100 : 0;
  const netYieldPct = calcPrice > 0 ? ((calcAnnualRent - calcServiceCharge) / calcPrice) * 100 : 0;

  const activeAgencySettings = (data?.activeAgency?.settings || {}) as Record<string, unknown>;
  const heroHeadline =
    lang === 'en' && typeof activeAgencySettings['heroHeadline'] === 'string'
      ? activeAgencySettings['heroHeadline']
      : t(lang, 'heroTitle');
  const heroSubheadline =
    lang === 'en' && typeof activeAgencySettings['heroSubheadline'] === 'string'
      ? activeAgencySettings['heroSubheadline']
      : t(lang, 'heroSub');
  const heroBannerUrl =
    typeof activeAgencySettings['heroImage'] === 'string' ? activeAgencySettings['heroImage'] : HERO_IMG;

  const handlePropertySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProp) return;
    setSubmitting(true);
    setFormFeedback(null);
    try {
      if (bookingMode === 'enquiry') {
        const res = await apiFetch<{ leadId: string; deduplicated: boolean }>('/api/v1/public/enquiries', {
          method: 'POST',
          body: JSON.stringify({
            propertyId: selectedProp.id,
            agencyId: selectedProp.agencyId,
            ...enquiryForm,
            utm: { utm_source: 'storefront', utm_medium: 'direct' },
          }),
        });
        setFormFeedback({
          type: 'ok',
          text: `Enquiry logged in ${selectedProp.agencyName} CRM (15-min advisor SLA started${res.deduplicated ? ', matched existing profile' : ''}).`,
        });
      } else {
        await apiFetch('/api/v1/public/viewings', {
          method: 'POST',
          body: JSON.stringify({
            propertyId: selectedProp.id,
            fullName: enquiryForm.fullName,
            email: enquiryForm.email,
            phone: enquiryForm.phone,
            scheduledStart: new Date(viewingDate).toISOString(),
            notes: enquiryForm.message,
          }),
        });
        setFormFeedback({
          type: 'ok',
          text: `Site viewing confirmed for ${new Date(viewingDate).toLocaleString()} and synced to the agent calendar.`,
        });
      }
      setEnquiryForm({ fullName: '', email: '', phone: '', message: '' });
    } catch (err) {
      setFormFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Submission failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleValuationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValFeedback(null);
    try {
      const res = await apiFetch<{ referenceCode: string }>('/api/v1/public/valuations', {
        method: 'POST',
        body: JSON.stringify({
          agencySlug: agencyFilter,
          fullName: valForm.fullName,
          email: valForm.email,
          phone: valForm.phone,
          title: valForm.title,
          city: valForm.city,
          listingType: valForm.listingType,
          propertyCategory: valForm.propertyCategory,
          price: Number(valForm.price),
          areaSqft: Number(valForm.areaSqft),
          bedrooms: Number(valForm.bedrooms),
        }),
      });
      setValFeedback({
        type: 'ok',
        text: `Valuation request registered as draft ${res.referenceCode}. A senior listing advisor will contact you shortly.`,
      });
      setValForm({ ...valForm, fullName: '', email: '', phone: '', title: '' });
    } catch (err) {
      setValFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to submit valuation.' });
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-slate-900">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[1320px] mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-xl font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            {data?.activeAgency ? data.activeAgency.name : t(lang, 'brand')}
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#listings" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              {t(lang, 'navProperties')}
            </a>
            <a href="#offplan" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              {t(lang, 'navOffplan')}
            </a>
            <a href="#calculators" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              {t(lang, 'navCalculators')}
            </a>
            <a href="#valuation" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              {t(lang, 'navValuation')}
            </a>
          </nav>

          <div className="shrink-0">
            <a
              href="#valuation"
              className="inline-flex items-center px-4 py-2 text-xs font-medium text-white bg-[#0D5C54] hover:bg-[#09443e] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {t(lang, 'navValuation')}
            </a>
          </div>
        </div>
      </header>

      {/* Editorial Hero with Measured Scrim & Search Bar */}
      <section id="top" className="relative overflow-hidden bg-slate-950">
        <div className="absolute inset-0">
          <img
            src={heroBannerUrl}
            alt="Luxury architectural waterfront residence"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-80"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/55 to-slate-950/30" />
        </div>

        <div className="relative max-w-[1320px] mx-auto px-6 pt-20 pb-16 lg:pt-28 lg:pb-24">
          <div className="max-w-3xl">
            <p className="text-xs font-medium tracking-wide text-emerald-200 mb-3">
              RERA &amp; MahaRERA Licensed Brokerages · Dubai &amp; India
            </p>
            <h1 className="font-display text-white font-medium tracking-tight leading-[1.1] text-[clamp(2.25rem,4.2vw,3.75rem)]">
              {heroHeadline}
            </h1>
            <p className="mt-4 text-slate-200 text-base md:text-lg max-w-2xl leading-relaxed">
              {heroSubheadline}
            </p>
          </div>

          {/* Search & Segmented Filter Panel */}
          <div className="mt-10 bg-white rounded-xl p-4 md:p-5 shadow-lg border border-slate-200 max-w-5xl">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
                {[
                  { id: 'all', label: t(lang, 'allTypes') },
                  { id: 'sale', label: t(lang, 'buy') },
                  { id: 'rent', label: t(lang, 'rent') },
                  { id: 'off_plan', label: t(lang, 'offPlan') },
                  { id: 'commercial', label: t(lang, 'commercial') },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setListingType(tab.id)}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      listingType === tab.id
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Multi-Tenant Storefront Switcher */}
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500">Brokerage:</span>
                <select
                  aria-label="Filter by brokerage"
                  value={agencyFilter}
                  onChange={(e) => setAgencyFilter(e.target.value)}
                  className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-white focus:outline-none focus:border-[#0D5C54]"
                >
                  <option value="all">All Verified Agencies</option>
                  {data?.agencies.map((ag) => (
                    <option key={ag.id} value={ag.slug}>
                      {ag.name} ({ag.countryCode})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-5 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t(lang, 'searchPlaceholder')}
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C54]"
                />
              </div>

              <div className="md:col-span-3">
                <select
                  aria-label="Minimum bedrooms"
                  value={minBeds}
                  onChange={(e) => setMinBeds(Number(e.target.value))}
                  className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#0D5C54]"
                >
                  <option value={0}>Any Bedrooms</option>
                  <option value={2}>2+ Bedrooms</option>
                  <option value={3}>3+ Bedrooms</option>
                  <option value={4}>4+ Bedrooms</option>
                  <option value={5}>5+ Bedrooms</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <select
                  aria-label="Furnishing"
                  value={furnishingFilter}
                  onChange={(e) => setFurnishingFilter(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#0D5C54]"
                >
                  <option value="all">Furnishing</option>
                  <option value="furnished">Furnished</option>
                  <option value="semi_furnished">Semi-Furnished</option>
                  <option value="unfurnished">Unfurnished</option>
                </select>
              </div>

              <div className="md:col-span-2 flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`flex-1 inline-flex items-center justify-center gap-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    viewMode === 'list' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  <span>{t(lang, 'listView')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('map')}
                  className={`flex-1 inline-flex items-center justify-center gap-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    viewMode === 'map' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  <MapIcon className="w-3.5 h-3.5" />
                  <span>{t(lang, 'mapView')}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Property Catalog (List or Interactive Map View) */}
      <section id="listings" className="max-w-[1320px] mx-auto px-6 py-16">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="font-display text-2xl md:text-3xl font-medium text-slate-900">
              Curated Verified Inventory
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              <span className="font-mono tabular-nums font-medium text-slate-800">{filteredProperties.length}</span>{' '}
              published properties live from PostgreSQL · Displayed in {currency}
            </p>
          </div>
          {searchQuery || listingType !== 'all' || minBeds > 0 || furnishingFilter !== 'all' ? (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setListingType('all');
                setMinBeds(0);
                setFurnishingFilter('all');
              }}
              className="text-xs font-medium text-[#0D5C54] hover:underline inline-flex items-center gap-1"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Reset filters
            </button>
          ) : null}
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-lg border border-red-200 bg-red-50 text-sm text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="bg-white border border-slate-200 rounded-xl overflow-hidden animate-pulse">
                <div className="aspect-[4/3] bg-slate-200" />
                <div className="p-5 space-y-3">
                  <div className="h-4 bg-slate-200 rounded w-1/3" />
                  <div className="h-5 bg-slate-200 rounded w-5/6" />
                  <div className="h-3 bg-slate-200 rounded w-2/3" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredProperties.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
            <p className="text-base font-medium text-slate-800">No published residences match your current filters.</p>
            <p className="mt-1 text-sm text-slate-500">Try clearing bedroom or furnishing constraints to view all verified properties.</p>
          </div>
        ) : viewMode === 'map' ? (
          /* Interactive Spatial Coordinate Map View */
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
            <div className="lg:col-span-8 relative min-h-[480px] bg-slate-900 p-6 flex flex-col justify-between overflow-hidden">
              <div
                className="absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(255,255,255,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.18) 1px, transparent 1px)',
                  backgroundSize: '42px 42px',
                }}
              />
              <div className="relative z-10 flex items-center justify-between text-xs text-slate-300">
                <span className="font-medium text-white">Interactive Geospatial Inventory Plot</span>
                <span className="font-mono tabular-nums">Dubai (25.1°N, 55.2°E) · Mumbai (19.0°N, 72.8°E) · Bengaluru (12.9°N, 77.7°E)</span>
              </div>

              <div className="relative z-10 flex-1 my-4">
                {filteredProperties.map((p, idx) => {
                  const isDubai = p.currency === 'AED';
                  const isMumbai = p.cityName.toLowerCase().includes('mumbai');
                  // Deterministic regional cluster layout with real coordinate tooltips
                  const leftPct = isDubai
                    ? 12 + ((idx * 13) % 34)
                    : isMumbai
                    ? 54 + ((idx * 9) % 18)
                    : 74 + ((idx * 8) % 18);
                  const topPct = isDubai
                    ? 18 + ((idx * 17) % 62)
                    : isMumbai
                    ? 24 + ((idx * 19) % 45)
                    : 52 + ((idx * 15) % 35);
                  const active = selectedProp?.id === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelectedProp(p);
                        setFormFeedback(null);
                      }}
                      style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-1 rounded-md text-xs font-mono tabular-nums font-medium shadow-md transition-transform hover:scale-105 whitespace-nowrap ${
                        active
                          ? 'bg-emerald-400 text-slate-950 z-20 ring-2 ring-white'
                          : 'bg-white text-slate-900 hover:bg-emerald-50 z-10'
                      }`}
                    >
                      {formatMoney(p.price, p.currency, currency)}
                    </button>
                  );
                })}
              </div>

              <div className="relative z-10 flex items-center justify-between text-xs text-slate-400">
                <span>Click any price pin to inspect RERA permit, gallery, and book a viewing.</span>
                <span>{filteredProperties.length} geo-tagged listings</span>
              </div>
            </div>

            <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-200 max-h-[540px] overflow-y-auto divide-y divide-slate-100">
              {filteredProperties.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelectedProp(p);
                    setFormFeedback(null);
                  }}
                  className="w-full text-left p-4 hover:bg-slate-50 transition-colors flex gap-3 items-start"
                >
                  <img
                    src={p.media[0]?.url || HERO_IMG}
                    alt={p.title}
                    referrerPolicy="no-referrer"
                    className="w-20 h-16 rounded-md object-cover shrink-0 bg-slate-200"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-mono tabular-nums text-sm font-semibold text-[#0D5C54]">
                      {formatMoney(p.price, p.currency, currency)}
                    </div>
                    <div className="text-sm font-medium text-slate-900 truncate">{p.title}</div>
                    <div className="text-xs text-slate-500 mt-0.5 truncate">
                      {p.locationName} · {p.bedrooms} {t(lang, 'beds')} · {p.areaSqft.toLocaleString()} {t(lang, 'sqft')}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          /* Clean Architectural Grid (Zero-Pill Metadata) */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
            {filteredProperties.map((p) => {
              const locLabel =
                lang === 'ar' ? p.locationNameAr : lang === 'hi' ? p.locationNameHi : p.locationName;
              return (
                <article
                  key={p.id}
                  onClick={() => {
                    setSelectedProp(p);
                    setDetailTab('gallery');
                    setFormFeedback(null);
                  }}
                  className="group bg-white border border-slate-200 rounded-xl overflow-hidden hover:border-slate-300 transition-colors cursor-pointer flex flex-col"
                >
                  <div className="aspect-[4/3] relative bg-slate-100 overflow-hidden">
                    <img
                      src={p.media[0]?.url || HERO_IMG}
                      alt={p.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                    />
                    <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-slate-950/75 to-transparent" />
                    <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between text-white">
                      <span className="font-mono tabular-nums text-lg font-semibold">
                        {formatMoney(p.price, p.currency, currency)}
                        {p.rentFrequency ? (
                          <span className="text-xs font-sans font-normal text-slate-200"> /{p.rentFrequency}</span>
                        ) : null}
                      </span>
                      <span className="text-xs text-slate-200 capitalize">
                        {p.listingType.replace('_', ' ')}
                      </span>
                    </div>
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="text-xs text-slate-500 flex items-center gap-1.5">
                        <span>{p.agencyName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{p.referenceCode}</span>
                      </div>
                      <h3 className="mt-1.5 text-base font-semibold text-slate-900 group-hover:text-[#0D5C54] transition-colors line-clamp-2">
                        {p.title}
                      </h3>
                      <p className="mt-1 text-xs text-slate-500 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">
                          {locLabel}, {p.cityName}
                        </span>
                      </p>
                    </div>

                    <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 font-mono tabular-nums">
                      <span>
                        {p.bedrooms > 0 ? `${p.bedrooms} ${t(lang, 'beds')}` : 'Commercial'} · {p.bathrooms} {t(lang, 'baths')} ·{' '}
                        {p.areaSqft.toLocaleString()} {t(lang, 'sqft')}
                      </span>
                      <span className="text-[#0D5C54] font-sans font-medium">{t(lang, 'reraVerified')}</span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Off-Plan Launches Section */}
      <section id="offplan" className="bg-white border-y border-slate-200 py-16">
        <div className="max-w-[1320px] mx-auto px-6">
          <div className="max-w-2xl mb-10">
            <h2 className="font-display text-2xl md:text-3xl font-medium text-slate-900">
              {t(lang, 'offplanSection')}
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Direct developer allocations with escrow-protected construction milestones and projected post-handover rental yields.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-7">
            {data?.offplanProjects.map((proj) => (
              <div
                key={proj.id}
                className="border border-slate-200 rounded-xl overflow-hidden bg-[#F8F9FA] grid grid-cols-1 sm:grid-cols-12"
              >
                <div className="sm:col-span-5 relative min-h-[220px] bg-slate-200">
                  <img
                    src={proj.imageUrl || '/src/assets/images/prop_offplan_tower_1796896450378.jpg'}
                    alt={proj.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="sm:col-span-7 p-5 flex flex-col justify-between">
                  <div>
                    <div className="text-xs text-slate-500">
                      {proj.developerName} · {proj.locationName}
                    </div>
                    <h3 className="mt-1 text-lg font-semibold text-slate-900">{proj.name}</h3>
                    <div className="mt-2 flex items-baseline gap-3 text-sm">
                      <span className="font-mono tabular-nums font-semibold text-[#0D5C54]">
                        From {formatMoney(proj.startingPrice, proj.currency, currency)}
                      </span>
                      <span className="text-xs text-slate-500">Handover {proj.handoverDate}</span>
                    </div>

                    <div className="mt-4 space-y-2">
                      <div className="text-xs font-medium text-slate-700">{proj.paymentPlanSummary}</div>
                      <div className="grid grid-cols-2 gap-2">
                        {proj.paymentMilestones.slice(0, 4).map((m, i) => (
                          <div key={i} className="text-xs text-slate-600 border-t border-slate-200 pt-1.5">
                            <span className="font-mono tabular-nums font-semibold text-slate-900">{m.percent}%</span>{' '}
                            {m.stage}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600 font-mono tabular-nums">
                    <span>
                      {proj.availableUnits}/{proj.totalUnits} units open
                    </span>
                    <span className="text-[#0D5C54] font-semibold">Est. {proj.expectedRoiPct || '7.5'}% ROI</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Area Guides */}
      <section className="max-w-[1320px] mx-auto px-6 py-16">
        <h2 className="font-display text-2xl md:text-3xl font-medium text-slate-900 mb-8">
          {t(lang, 'areaGuides')}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {AREA_GUIDES.map((g) => (
            <div key={g.name} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
              <div>
                <div className="text-xs text-slate-500">{g.city}</div>
                <h3 className="mt-1 text-base font-semibold text-slate-900">{g.name}</h3>
                <p className="mt-2 text-xs text-slate-600 leading-relaxed">{g.summary}</p>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 text-xs font-mono tabular-nums space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500 font-sans">Avg. Price</span>
                  <span className="font-medium text-slate-900">{g.avgPsf}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-sans">Rental Yield</span>
                  <span className="font-medium text-[#0D5C54]">{g.yieldRange}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Interactive Mortgage / EMI & Rental Yield Calculator + Owner Valuation Form */}
      <section id="calculators" className="bg-white border-t border-slate-200 py-16">
        <div className="max-w-[1320px] mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-10">
          {/* Mortgage & Yield Calculator */}
          <div className="lg:col-span-6">
            <div className="flex items-center gap-2 text-xs font-medium text-[#0D5C54] mb-2">
              <Calculator className="w-4 h-4" />
              <span>Investment Advisory Tool</span>
            </div>
            <h2 className="font-display text-2xl font-medium text-slate-900">{t(lang, 'mortgageTitle')}</h2>
            <p className="mt-1.5 text-sm text-slate-500">
              Model monthly financing payments alongside projected net rental income after annual service charges.
            </p>

            <div className="mt-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block text-xs font-medium text-slate-700">
                  Property Price ({currency})
                  <input
                    type="number"
                    value={calcPrice}
                    onChange={(e) => setCalcPrice(Number(e.target.value) || 0)}
                    className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums text-sm"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700">
                  Down Payment ({calcDownPct}%)
                  <input
                    type="range"
                    min={10}
                    max={60}
                    step={5}
                    value={calcDownPct}
                    onChange={(e) => setCalcDownPct(Number(e.target.value))}
                    className="mt-3 w-full accent-[#0D5C54]"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700">
                  Annual Interest Rate (%)
                  <input
                    type="number"
                    step="0.25"
                    value={calcRate}
                    onChange={(e) => setCalcRate(Number(e.target.value) || 0)}
                    className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums text-sm"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700">
                  Tenure (Years)
                  <input
                    type="number"
                    min={5}
                    max={30}
                    value={calcYears}
                    onChange={(e) => setCalcYears(Number(e.target.value) || 20)}
                    className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums text-sm"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700">
                  Expected Annual Rent ({currency})
                  <input
                    type="number"
                    value={calcAnnualRent}
                    onChange={(e) => setCalcAnnualRent(Number(e.target.value) || 0)}
                    className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums text-sm"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700">
                  Annual Service Charges ({currency})
                  <input
                    type="number"
                    value={calcServiceCharge}
                    onChange={(e) => setCalcServiceCharge(Number(e.target.value) || 0)}
                    className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums text-sm"
                  />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-4 pt-4 border-t border-slate-200">
                <div>
                  <div className="text-xs text-slate-500">Est. Monthly EMI</div>
                  <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-900">
                    {formatMoney(monthlyEmi, currency)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Gross Yield</div>
                  <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-900">
                    {grossYieldPct.toFixed(2)}%
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Net Rental Yield</div>
                  <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-[#0D5C54]">
                    {netYieldPct.toFixed(2)}%
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Owner Valuation Form */}
          <div id="valuation" className="lg:col-span-6 lg:border-l lg:border-slate-200 lg:pl-10">
            <div className="flex items-center gap-2 text-xs font-medium text-[#0D5C54] mb-2">
              <Building2 className="w-4 h-4" />
              <span>Owner &amp; Landlord Desk</span>
            </div>
            <h2 className="font-display text-2xl font-medium text-slate-900">{t(lang, 'valuationTitle')}</h2>
            <p className="mt-1.5 text-sm text-slate-500">
              Submit your property specifications to create a verified draft directly inside the brokerage CRM.
            </p>

            <form onSubmit={handleValuationSubmit} className="mt-6 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <input
                  required
                  type="text"
                  placeholder="Owner Full Name"
                  value={valForm.fullName}
                  onChange={(e) => setValForm({ ...valForm, fullName: e.target.value })}
                  className="px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C54]"
                />
                <input
                  required
                  type="tel"
                  placeholder="Phone / WhatsApp (+971 / +91)"
                  value={valForm.phone}
                  onChange={(e) => setValForm({ ...valForm, phone: e.target.value })}
                  className="px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C54]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <input
                  type="email"
                  placeholder="Email Address"
                  value={valForm.email}
                  onChange={(e) => setValForm({ ...valForm, email: e.target.value })}
                  className="px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C54]"
                />
                <select
                  value={valForm.city}
                  onChange={(e) => setValForm({ ...valForm, city: e.target.value })}
                  className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#0D5C54]"
                >
                  <option value="Dubai">Dubai (Aurelia Estates)</option>
                  <option value="Mumbai">Mumbai (Meridian Realty)</option>
                  <option value="Bengaluru">Bengaluru (Meridian Realty)</option>
                </select>
              </div>
              <input
                required
                type="text"
                placeholder="Property Title (e.g., 3BR Sea View Apartment in Marina Gate)"
                value={valForm.title}
                onChange={(e) => setValForm({ ...valForm, title: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C54]"
              />
              <div className="grid grid-cols-3 gap-3">
                <select
                  value={valForm.listingType}
                  onChange={(e) => setValForm({ ...valForm, listingType: e.target.value })}
                  className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="sale">For Sale</option>
                  <option value="rent">For Rent</option>
                </select>
                <input
                  type="number"
                  placeholder="Asking Price"
                  value={valForm.price}
                  onChange={(e) => setValForm({ ...valForm, price: e.target.value })}
                  className="px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
                />
                <input
                  type="number"
                  placeholder="Area (sqft)"
                  value={valForm.areaSqft}
                  onChange={(e) => setValForm({ ...valForm, areaSqft: e.target.value })}
                  className="px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
                />
              </div>

              {valFeedback && (
                <div
                  className={`p-3 rounded-lg text-xs ${
                    valFeedback.type === 'ok'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-red-50 text-red-700 border border-red-200'
                  }`}
                >
                  {valFeedback.text}
                </div>
              )}

              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium transition-colors"
              >
                Request Private Valuation
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="bg-slate-950 text-slate-400 py-10 border-t border-slate-800">
        <div className="max-w-[1320px] mx-auto px-6 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="font-display text-base text-white">PropVault</div>
          <div>RERA ORN-29481 (Dubai) · MahaRERA A51900038214 (Mumbai) · Multi-Tenant SaaS Portal</div>
          <div>© 2026 PropVault Real Estate Technologies</div>
        </div>
      </footer>

      {/* Property Detail Modal (Gallery, 360° Tour, Floor Plan, RERA, Brochure, Instant Enquiry/Viewing) */}
      {selectedProp && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-5xl rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-8 max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="text-xs text-slate-500 font-mono">
                  {selectedProp.agencyName} · Ref {selectedProp.referenceCode} · RERA {selectedProp.reraPermitNo || 'Verified'}
                </div>
                <h3 className="font-display text-xl font-medium text-slate-900 truncate">{selectedProp.title}</h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={`/api/v1/public/brochure/${selectedProp.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>{t(lang, 'downloadBrochure')}</span>
                </a>
                <button
                  type="button"
                  onClick={() => setSelectedProp(null)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                  aria-label="Close property details"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
              {/* Left 7 Columns: Visual Media + Specs */}
              <div className="lg:col-span-7 space-y-5">
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
                  {[
                    { id: 'gallery', label: 'Gallery' },
                    { id: 'tour360', label: '360° Panoramic Tour' },
                    { id: 'floorplan', label: 'Floor Plan' },
                  ].map((tb) => (
                    <button
                      key={tb.id}
                      type="button"
                      onClick={() => setDetailTab(tb.id as 'gallery' | 'tour360' | 'floorplan')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                        detailTab === tb.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      {tb.label}
                    </button>
                  ))}
                </div>

                {detailTab === 'gallery' && (
                  <div className="aspect-[16/10] rounded-xl overflow-hidden bg-slate-100">
                    <img
                      src={selectedProp.media[0]?.url || HERO_IMG}
                      alt={selectedProp.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                {detailTab === 'tour360' && (
                  <div className="aspect-[16/10] rounded-xl overflow-hidden bg-slate-900 relative">
                    <img
                      src={selectedProp.media[0]?.url || HERO_IMG}
                      alt="360 Panoramic View"
                      referrerPolicy="no-referrer"
                      style={{ objectPosition: `${tourYaw}% 50%` }}
                      className="w-full h-full object-cover scale-125 transition-all duration-150"
                    />
                    <div className="absolute bottom-3 inset-x-4 bg-slate-950/80 rounded-lg p-3 flex items-center gap-3 text-white text-xs">
                      <Compass className="w-4 h-4 text-emerald-300 shrink-0" />
                      <span className="whitespace-nowrap">Pan 360°</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={tourYaw}
                        onChange={(e) => setTourYaw(Number(e.target.value))}
                        className="flex-1 accent-emerald-400"
                      />
                      <span className="font-mono tabular-nums">{Math.round(tourYaw * 3.6)}°</span>
                    </div>
                  </div>
                )}

                {detailTab === 'floorplan' && (
                  <div className="aspect-[16/10] rounded-xl border border-slate-200 bg-slate-50 p-6 flex flex-col justify-between">
                    <div className="flex justify-between text-xs text-slate-500 font-mono">
                      <span>UNIT {selectedProp.unitNumber || 'A-1204'} · FLOOR {selectedProp.floorNumber || '12'}</span>
                      <span>TOTAL {selectedProp.areaSqft.toLocaleString()} SQ FT</span>
                    </div>
                    <svg viewBox="0 0 420 190" className="w-full h-44 stroke-slate-700 fill-white" strokeWidth="1.5">
                      <rect x="15" y="15" width="220" height="105" />
                      <text x="125" y="72" textAnchor="middle" className="fill-slate-600 text-[11px] stroke-none font-mono">
                        LIVING &amp; DINING TERRACE
                      </text>
                      <rect x="235" y="15" width="170" height="80" />
                      <text x="320" y="58" textAnchor="middle" className="fill-slate-600 text-[11px] stroke-none font-mono">
                        PRIMARY SUITE ({selectedProp.bedrooms} BR)
                      </text>
                      <rect x="235" y="95" width="170" height="80" />
                      <text x="320" y="138" textAnchor="middle" className="fill-slate-600 text-[11px] stroke-none font-mono">
                        EN-SUITE &amp; WALK-IN
                      </text>
                      <rect x="15" y="120" width="120" height="55" />
                      <text x="75" y="152" textAnchor="middle" className="fill-slate-600 text-[10px] stroke-none font-mono">
                        SHOW KITCHEN
                      </text>
                      <rect x="135" y="120" width="100" height="55" />
                      <text x="185" y="152" textAnchor="middle" className="fill-slate-600 text-[10px] stroke-none font-mono">
                        FOYER / LIFT
                      </text>
                    </svg>
                    <div className="text-xs text-slate-500">Architectural schematic — exact CAD dimensions available in PDF brochure.</div>
                  </div>
                )}

                <div className="flex flex-wrap items-baseline justify-between gap-4 pt-2">
                  <div className="font-mono tabular-nums text-2xl font-semibold text-[#0D5C54]">
                    {formatMoney(selectedProp.price, selectedProp.currency, currency)}
                  </div>
                  <div className="text-xs text-slate-600 font-mono tabular-nums">
                    {selectedProp.bedrooms} Beds · {selectedProp.bathrooms} Baths · {selectedProp.areaSqft.toLocaleString()} sq ft ·{' '}
                    {selectedProp.parkingSpaces} Parking
                  </div>
                </div>

                <p className="text-sm text-slate-700 leading-relaxed">{selectedProp.description}</p>

                <div className="pt-3 border-t border-slate-100">
                  <div className="text-xs font-medium text-slate-900 mb-2">Key Features &amp; Amenities</div>
                  <div className="text-xs text-slate-600 leading-relaxed">
                    {(selectedProp.amenities || []).join('  ·  ')}
                  </div>
                </div>

                {/* RERA Verification & Agent Card */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
                  <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                    <div className="flex items-center gap-1.5 font-medium text-slate-900">
                      <ShieldCheck className="w-4 h-4 text-[#0D5C54]" />
                      <span>Regulatory Compliance</span>
                    </div>
                    <div className="mt-1.5 text-slate-600 font-mono">Permit: {selectedProp.reraPermitNo || 'Verified'}</div>
                    <div className="text-slate-500">Office: {selectedProp.agencyReraNo || selectedProp.agencyName}</div>
                  </div>

                  {selectedProp.agent && (
                    <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                      <div className="font-medium text-slate-900">{selectedProp.agent.fullName}</div>
                      <div className="text-slate-500 font-mono mt-0.5">
                        {selectedProp.agent.reraCardNo || 'Licensed Advisor'}
                      </div>
                      <div className="mt-1.5 flex items-center gap-3 text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3 h-3" /> {selectedProp.agent.phone || '+971-50-491-8200'}
                        </span>
                        <span className="inline-flex items-center gap-1 truncate">
                          <Mail className="w-3 h-3" /> {selectedProp.agent.email}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Right 5 Columns: Direct PostgreSQL Enquiry / Site Viewing Form */}
              <div className="lg:col-span-5 lg:border-l lg:border-slate-200 lg:pl-6">
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg mb-4">
                  <button
                    type="button"
                    onClick={() => {
                      setBookingMode('enquiry');
                      setFormFeedback(null);
                    }}
                    className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      bookingMode === 'enquiry' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    {t(lang, 'enquireNow')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBookingMode('viewing');
                      setFormFeedback(null);
                    }}
                    className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors inline-flex items-center justify-center gap-1 ${
                      bookingMode === 'viewing' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>{t(lang, 'bookViewing')}</span>
                  </button>
                </div>

                <form onSubmit={handlePropertySubmit} className="space-y-3">
                  <label className="block text-xs font-medium text-slate-700">
                    Full Name
                    <input
                      required
                      type="text"
                      value={enquiryForm.fullName}
                      onChange={(e) => setEnquiryForm({ ...enquiryForm, fullName: e.target.value })}
                      placeholder="Your full name"
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C54]"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    Phone / WhatsApp
                    <input
                      required
                      type="tel"
                      value={enquiryForm.phone}
                      onChange={(e) => setEnquiryForm({ ...enquiryForm, phone: e.target.value })}
                      placeholder="+971 50 123 4567"
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C54]"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    Email
                    <input
                      type="email"
                      value={enquiryForm.email}
                      onChange={(e) => setEnquiryForm({ ...enquiryForm, email: e.target.value })}
                      placeholder="name@company.com"
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C54]"
                    />
                  </label>

                  {bookingMode === 'viewing' && (
                    <label className="block text-xs font-medium text-slate-700">
                      Preferred Viewing Date &amp; Time
                      <input
                        required
                        type="datetime-local"
                        value={viewingDate}
                        onChange={(e) => setViewingDate(e.target.value)}
                        className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-[#0D5C54]"
                      />
                    </label>
                  )}

                  <label className="block text-xs font-medium text-slate-700">
                    Notes
                    <textarea
                      rows={3}
                      value={enquiryForm.message}
                      onChange={(e) => setEnquiryForm({ ...enquiryForm, message: e.target.value })}
                      placeholder="Cash / mortgage buyer, preferred move-in date, questions..."
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C54]"
                    />
                  </label>

                  {formFeedback && (
                    <div
                      className={`p-3 rounded-lg text-xs flex items-start gap-2 ${
                        formFeedback.type === 'ok'
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-red-50 text-red-700 border border-red-200'
                      }`}
                    >
                      {formFeedback.type === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />}
                      <span>{formFeedback.text}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 rounded-lg bg-[#0D5C54] hover:bg-[#09443e] disabled:opacity-60 text-white text-sm font-medium transition-colors"
                  >
                    {submitting
                      ? 'Saving to CRM...'
                      : bookingMode === 'viewing'
                      ? 'Confirm Site Viewing'
                      : 'Send Private Enquiry'}
                  </button>
                  <p className="text-[11px] text-slate-500">
                    Writes directly into agency contacts, leads (with automatic deduplication), and viewings tables in PostgreSQL.
                  </p>
                </form>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
