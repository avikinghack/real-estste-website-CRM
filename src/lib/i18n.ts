export type LangCode = 'en' | 'ar' | 'hi';
export type CurrencyCode = 'AED' | 'INR' | 'USD' | 'EUR' | 'GBP';

// Approximate FX rates relative to 1 USD for real-time storefront display conversion
const RATES_FROM_USD: Record<CurrencyCode, number> = {
  USD: 1,
  AED: 3.6725,
  INR: 84.1,
  EUR: 0.92,
  GBP: 0.79,
};

const SYMBOLS: Record<CurrencyCode, string> = {
  AED: 'AED ',
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
};

export function convertAmount(amount: number, fromCurrency: string, toCurrency: CurrencyCode): number {
  const from = (fromCurrency.toUpperCase() as CurrencyCode) in RATES_FROM_USD
    ? (fromCurrency.toUpperCase() as CurrencyCode)
    : 'USD';
  if (from === toCurrency) return amount;
  const inUsd = amount / RATES_FROM_USD[from];
  return inUsd * RATES_FROM_USD[toCurrency];
}

export function formatMoney(
  amount: number | string,
  sourceCurrency: string,
  displayCurrency?: CurrencyCode
): string {
  const num = typeof amount === 'string' ? parseFloat(amount) : amount;
  if (Number.isNaN(num)) return '—';
  const target = displayCurrency || ((sourceCurrency as CurrencyCode) || 'AED');
  const converted = displayCurrency ? convertAmount(num, sourceCurrency, target) : num;
  const sym = SYMBOLS[target] || `${target} `;

  if (target === 'INR') {
    if (converted >= 10000000) return `${sym}${(converted / 10000000).toFixed(2)} Cr`;
    if (converted >= 100000) return `${sym}${(converted / 100000).toFixed(2)} L`;
    return `${sym}${Math.round(converted).toLocaleString('en-IN')}`;
  }
  if (converted >= 1000000) {
    return `${sym}${(converted / 1000000).toFixed(2)}M`;
  }
  return `${sym}${Math.round(converted).toLocaleString('en-US')}`;
}

const DICT: Record<LangCode, Record<string, string>> = {
  en: {
    brand: 'PropVault',
    navProperties: 'Properties',
    navOffplan: 'Off-Plan',
    navCalculators: 'Calculators',
    navValuation: 'List Property',
    heroTitle: 'Architectural residences across Dubai & India.',
    heroSub: 'RERA-verified waterfront villas, skyline penthouses, and high-yield off-plan allocations curated by licensed private brokerages.',
    searchPlaceholder: 'Search Dubai Marina, Palm Jumeirah, Worli, Whitefield...',
    buy: 'Buy',
    rent: 'Rent',
    offPlan: 'Off-Plan',
    commercial: 'Commercial',
    allTypes: 'All Listings',
    listView: 'List View',
    mapView: 'Map View',
    bookViewing: 'Schedule Viewing',
    enquireNow: 'Send Enquiry',
    downloadBrochure: 'PDF Brochure',
    beds: 'Beds',
    baths: 'Baths',
    sqft: 'sq ft',
    reraVerified: 'RERA Verified',
    mortgageTitle: 'Mortgage / EMI & Rental Yield Calculator',
    valuationTitle: 'List Your Property for Private Valuation',
    offplanSection: 'Featured Off-Plan Launches',
    areaGuides: 'Prime Neighbourhood Guides',
  },
  ar: {
    brand: 'بروب فولت',
    navProperties: 'العقارات',
    navOffplan: 'على الخارطة',
    navCalculators: 'الحاسبة',
    navValuation: 'أدرج عقارك',
    heroTitle: 'عقارات معمارية فاخرة في دبي والهند.',
    heroSub: 'فلل واجهة بحرية، بنتهاوس ومشاريع قيد الإنشاء معتمدة من ريرا بإشراف وسطاء مرخصين.',
    searchPlaceholder: 'ابحث في دبي مارينا، نخلة جميرا، وسط المدينة...',
    buy: 'شراء',
    rent: 'إيجار',
    offPlan: 'على الخارطة',
    commercial: 'تجاري',
    allTypes: 'جميع العقارات',
    listView: 'عرض القائمة',
    mapView: 'عرض الخريطة',
    bookViewing: 'حجز معاينة',
    enquireNow: 'إرسال استفسار',
    downloadBrochure: 'الكتيب التعريفي PDF',
    beds: 'غرف',
    baths: 'حمامات',
    sqft: 'قدم²',
    reraVerified: 'موثق من ريرا',
    mortgageTitle: 'حاسبة التمويل العقاري وعائد الإيجار',
    valuationTitle: 'أدرج عقارك للتقييم الخاص',
    offplanSection: 'أبرز المشاريع قيد الإنشاء',
    areaGuides: 'أدلة الأحياء الفاخرة',
  },
  hi: {
    brand: 'प्रॉपवॉल्ट',
    navProperties: 'प्रॉपर्टीज़',
    navOffplan: 'ऑफ-प्लान',
    navCalculators: 'कैलकुलेटर',
    navValuation: 'प्रॉपर्टी लिस्ट करें',
    heroTitle: 'दुबई और भारत के प्रमुख लग्ज़री आवास।',
    heroSub: 'RERA-सत्यापित सी-फेसिंग रेजिडेंस, विला और उच्च-रिटर्न ऑफ-प्लान प्रोजेक्ट्स।',
    searchPlaceholder: 'दुबई मरीना, वर्ली, बांद्रा, व्हाइटफील्ड खोजें...',
    buy: 'खरीदें',
    rent: 'किराया',
    offPlan: 'ऑफ-प्लान',
    commercial: 'कमर्शियल',
    allTypes: 'सभी लिस्टिंग',
    listView: 'लिस्ट व्यू',
    mapView: 'मैप व्यू',
    bookViewing: 'साइट विज़िट बुक करें',
    enquireNow: 'पूछताछ भेजें',
    downloadBrochure: 'ब्रोशर PDF',
    beds: 'बेडरूम',
    baths: 'बाथरूम',
    sqft: 'वर्ग फुट',
    reraVerified: 'RERA सत्यापित',
    mortgageTitle: 'होम लोन EMI और रेंटल यील्ड कैलकुलेटर',
    valuationTitle: 'निजी मूल्यांकन के लिए अपनी प्रॉपर्टी लिस्ट करें',
    offplanSection: 'प्रमुख ऑफ-प्लान प्रोजेक्ट्स',
    areaGuides: 'प्रमुख लोकेशन गाइड्स',
  },
};

export function t(lang: LangCode, key: string): string {
  return DICT[lang]?.[key] || DICT.en[key] || key;
}
