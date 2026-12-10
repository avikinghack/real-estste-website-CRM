import { count } from 'drizzle-orm';
import { db } from './index.ts';
import {
  agencies,
  agencySubscriptions,
  auditLogs,
  automationRules,
  campaigns,
  commissionSplits,
  communicationLogs,
  contacts,
  deals,
  developers,
  documents,
  globalLocations,
  invoices,
  leads,
  maintenanceTickets,
  offplanProjects,
  platformSettings,
  properties,
  propertyMedia,
  propertyPortalSyncs,
  roles,
  subscriptionPlans,
  supportTickets,
  tasks,
  teams,
  tenancies,
  users,
  viewings,
} from './schema.ts';
import { hashPassword } from '../middleware/auth.ts';

let seedPromise: Promise<void> | null = null;
let seededDone = false;

const IMG_HERO = '/src/assets/images/hero_dubai_penthouse_1796896445166.jpg';
const IMG_PALM = '/src/assets/images/prop_palm_villa_1796896448039.jpg';
const IMG_DOWNTOWN = '/src/assets/images/prop_downtown_skyline_1796896447583.jpg';
const IMG_MUMBAI = '/src/assets/images/prop_mumbai_seaface_1796896448324.jpg';
const IMG_BENGALURU = '/src/assets/images/prop_bengaluru_estate_1796896453684.jpg';
const IMG_OFFPLAN = '/src/assets/images/prop_offplan_tower_1796896450378.jpg';

const ROLE_TEMPLATES = [
  {
    name: 'Agency Admin',
    permissions: {
      scope: 'all',
      canManageUsers: true,
      canApproveListings: true,
      canManageFinance: true,
      canExportData: true,
      canDeleteRecords: true,
      canManageSettings: true,
      modules: ['all'],
    },
  },
  {
    name: 'Sales Manager',
    permissions: {
      scope: 'team',
      canManageUsers: false,
      canApproveListings: true,
      canManageFinance: false,
      canExportData: true,
      canDeleteRecords: false,
      canManageSettings: false,
      modules: ['dashboard', 'leads', 'contacts', 'properties', 'offplan', 'matching', 'deals', 'viewings', 'tasks', 'comms', 'reports'],
    },
  },
  {
    name: 'Agent / Broker',
    permissions: {
      scope: 'own',
      canManageUsers: false,
      canApproveListings: false,
      canManageFinance: false,
      canExportData: false,
      canDeleteRecords: false,
      canManageSettings: false,
      modules: ['dashboard', 'leads', 'contacts', 'properties', 'offplan', 'matching', 'deals', 'viewings', 'tasks', 'comms', 'documents'],
    },
  },
  {
    name: 'Listing / Marketing Executive',
    permissions: {
      scope: 'all',
      canManageUsers: false,
      canApproveListings: true,
      canManageFinance: false,
      canExportData: true,
      canDeleteRecords: false,
      canManageSettings: false,
      modules: ['dashboard', 'properties', 'offplan', 'portals', 'campaigns', 'cms'],
    },
  },
  {
    name: 'Accountant / Finance',
    permissions: {
      scope: 'all',
      canManageUsers: false,
      canApproveListings: false,
      canManageFinance: true,
      canExportData: true,
      canDeleteRecords: false,
      canManageSettings: false,
      modules: ['dashboard', 'deals', 'finance', 'tenancies', 'reports'],
    },
  },
  {
    name: 'Telecaller / Lead Qualifier',
    permissions: {
      scope: 'all',
      canManageUsers: false,
      canApproveListings: false,
      canManageFinance: false,
      canExportData: false,
      canDeleteRecords: false,
      canManageSettings: false,
      modules: ['dashboard', 'leads', 'contacts', 'viewings', 'tasks', 'comms'],
    },
  },
  {
    name: 'Property Owner / Landlord',
    permissions: {
      scope: 'own',
      canManageUsers: false,
      canApproveListings: false,
      canManageFinance: false,
      canExportData: false,
      canDeleteRecords: false,
      canManageSettings: false,
      modules: ['properties', 'tenancies', 'documents'],
    },
  },
];

export async function ensureSeeded(): Promise<void> {
  if (seededDone) return;
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    const existing = await db.select({ total: count() }).from(subscriptionPlans);
    if (Number(existing[0]?.total ?? 0) > 0) {
      seededDone = true;
      return;
    }

    console.log('Seeding PropVault multi-tenant PostgreSQL database...');
    const now = new Date();
    const daysFromNow = (d: number) => new Date(now.getTime() + d * 86400 * 1000);
    const minsFromNow = (m: number) => new Date(now.getTime() + m * 60 * 1000);
    const hoursFromNow = (h: number) => new Date(now.getTime() + h * 3600 * 1000);

    // 1. Subscription Plans
    const [planStd, planPro, planEnt] = await db
      .insert(subscriptionPlans)
      .values([
        {
          name: 'Standard',
          billingCycle: 'monthly',
          priceAmount: '199.00',
          currency: 'USD',
          pricingModel: 'per_agency',
          maxUsers: 10,
          maxListings: 150,
          maxStorageGb: 25,
          monthlyWhatsappCredits: 1500,
          features: {
            portalSync: true,
            offplanModule: true,
            customDomain: false,
            automationRules: false,
            accountingExport: true,
            apiWebhooks: false,
            multiBranch: false,
          },
          isActive: true,
        },
        {
          name: 'Pro',
          billingCycle: 'monthly',
          priceAmount: '499.00',
          currency: 'USD',
          pricingModel: 'per_agency',
          maxUsers: 35,
          maxListings: 750,
          maxStorageGb: 100,
          monthlyWhatsappCredits: 7500,
          features: {
            portalSync: true,
            offplanModule: true,
            customDomain: true,
            automationRules: true,
            accountingExport: true,
            apiWebhooks: true,
            multiBranch: true,
          },
          isActive: true,
        },
        {
          name: 'Enterprise',
          billingCycle: 'annual',
          priceAmount: '1299.00',
          currency: 'USD',
          pricingModel: 'per_user',
          maxUsers: 150,
          maxListings: 5000,
          maxStorageGb: 500,
          monthlyWhatsappCredits: 30000,
          features: {
            portalSync: true,
            offplanModule: true,
            customDomain: true,
            automationRules: true,
            accountingExport: true,
            apiWebhooks: true,
            multiBranch: true,
          },
          isActive: true,
        },
      ])
      .returning();

    // 2. Platform Settings (Global Masters, Integrations Hub, Platform CMS)
    await db
      .insert(platformSettings)
      .values([
        {
          key: 'integrations_hub',
          value: {
            bayut: { enabled: true, endpoint: 'https://feeds.bayut.com/xml/v2', status: 'configured' },
            property_finder: { enabled: true, endpoint: 'https://atlas.propertyfinder.ae/api/v1', status: 'configured' },
            dubizzle: { enabled: true, endpoint: 'https://sync.dubizzle.com/v2', status: 'configured' },
            '99acres': { enabled: true, endpoint: 'https://api.99acres.com/listings/v1', status: 'configured' },
            magicbricks: { enabled: true, endpoint: 'https://feeds.magicbricks.com/v2', status: 'configured' },
            housing: { enabled: false, endpoint: 'https://partners.housing.com/api', status: 'standby' },
            whatsapp_business: { enabled: true, provider: 'Meta Cloud API v20', senderId: '+971-4-512-9000' },
            smtp_gateway: { enabled: true, host: 'smtp.postmarkapp.com', from: 'alerts@propvault.io' },
            google_maps: { enabled: true, geocoding: true, placesAutocomplete: true },
            meta_lead_ads: { enabled: true, webhookPath: '/api/v1/webhooks/meta-leads' },
            payment_gateways: { stripe: true, razorpay: true },
          },
        },
        {
          key: 'global_masters',
          value: {
            propertyTypes: ['apartment', 'villa', 'penthouse', 'townhouse', 'office', 'retail', 'plot'],
            amenities: [
              'Private Infinity Pool',
              'Sea View',
              'Concierge 24/7',
              'Smart Home System',
              'Private Beach Access',
              'Gymnasium & Spa',
              'EV Charging Bay',
              'Maid Room',
              'Vastu Compliant',
              'High-Speed Elevators',
              'Sky Lounge',
              'Covered Parking',
            ],
            leadSources: ['website', 'meta_lead_ads', 'bayut', 'property_finder', '99acres', 'magicbricks', 'whatsapp', 'referral', 'walk_in'],
            lostReasons: ['Budget Mismatch', 'Bought with Competitor', 'Unresponsive', 'Financing Declined', 'Relocation Delayed'],
            currencies: [
              { code: 'AED', symbol: 'AED', rateFromUsd: 3.6725 },
              { code: 'INR', symbol: '₹', rateFromUsd: 84.1 },
              { code: 'USD', symbol: '$', rateFromUsd: 1 },
              { code: 'EUR', symbol: '€', rateFromUsd: 0.92 },
              { code: 'GBP', symbol: '£', rateFromUsd: 0.79 },
            ],
            languages: [
              { code: 'en', name: 'English', rtl: false },
              { code: 'ar', name: 'العربية', rtl: true },
              { code: 'hi', name: 'हिन्दी', rtl: false },
            ],
          },
        },
        {
          key: 'platform_cms',
          value: {
            defaultTheme: 'Architectural Emerald',
            templates: [
              { id: 'architectural-emerald', name: 'Architectural Emerald', accent: '#0D5C54', style: 'Editorial Luxury' },
              { id: 'obsidian-skyline', name: 'Obsidian Skyline', accent: '#0F172A', style: 'High-Rise Modern' },
              { id: 'coastal-sandstone', name: 'Coastal Sandstone', accent: '#9A3412', style: 'Resort & Villas' },
            ],
            seoDefaults: {
              titleTemplate: '%s | Verified Luxury Real Estate',
              robots: 'index, follow',
              structuredDataEnabled: true,
            },
            faqs: [
              { q: 'How does tenant data isolation work?', a: 'Every agency table uses composite (agency_id, id) foreign keys so records are cryptographically and relationally isolated.' },
              { q: 'Are RERA and MahaRERA compliance permits tracked?', a: 'Yes, permit numbers, expiry alerts, and broker card renewals are built into listing publication workflows.' },
            ],
          },
        },
      ])
      .onConflictDoNothing();

    // 3. Global Locations (Country -> City -> Area -> Community -> Building)
    const [locUae, locInd] = await db
      .insert(globalLocations)
      .values([
        { level: 'country', name: 'United Arab Emirates', nameAr: 'الإمارات العربية المتحدة', nameHi: 'संयुक्त अरब अमीरात', latitude: '25.204800', longitude: '55.270800' },
        { level: 'country', name: 'India', nameAr: 'الهند', nameHi: 'भारत', latitude: '20.593700', longitude: '78.962900' },
      ])
      .returning();

    const [locDubai, locMumbai, locBengaluru] = await db
      .insert(globalLocations)
      .values([
        { parentId: locUae.id, level: 'city', name: 'Dubai', nameAr: 'دبي', nameHi: 'दुबई', latitude: '25.204800', longitude: '55.270800' },
        { parentId: locInd.id, level: 'city', name: 'Mumbai', nameAr: 'مومباي', nameHi: 'मुंबई', latitude: '19.076000', longitude: '72.877700' },
        { parentId: locInd.id, level: 'city', name: 'Bengaluru', nameAr: 'بنغالور', nameHi: 'बेंगलुरु', latitude: '12.971600', longitude: '77.594600' },
      ])
      .returning();

    const [locMarina, locPalm, locDowntown, locCreek, locWorli, locBandra, locWhitefield, locIndiranagar] = await db
      .insert(globalLocations)
      .values([
        { parentId: locDubai.id, level: 'area', name: 'Dubai Marina', nameAr: 'دبي مارينا', nameHi: 'दुबई मरीना', latitude: '25.080500', longitude: '55.140300' },
        { parentId: locDubai.id, level: 'area', name: 'Palm Jumeirah', nameAr: 'نخلة جميرا', nameHi: 'पाम जुमेराह', latitude: '25.112400', longitude: '55.139000' },
        { parentId: locDubai.id, level: 'area', name: 'Downtown Dubai', nameAr: 'وسط مدينة دبي', nameHi: 'डाउनटाउन दुबई', latitude: '25.197200', longitude: '55.274400' },
        { parentId: locDubai.id, level: 'community', name: 'Dubai Creek Harbour', nameAr: 'خور دبي', nameHi: 'दुबई क्रीक हार्बर', latitude: '25.205500', longitude: '55.344600' },
        { parentId: locMumbai.id, level: 'area', name: 'Worli Sea Face', nameAr: 'ورلي سي فيس', nameHi: 'वर्ली सी फेस', latitude: '19.009600', longitude: '72.815600' },
        { parentId: locMumbai.id, level: 'area', name: 'Bandra West', nameAr: 'باندرا الغربية', nameHi: 'बांद्रा वेस्ट', latitude: '19.059600', longitude: '72.829500' },
        { parentId: locBengaluru.id, level: 'area', name: 'Whitefield', nameAr: 'وايتفيلد', nameHi: 'व्हाइटफील्ड', latitude: '12.969800', longitude: '77.750000' },
        { parentId: locBengaluru.id, level: 'community', name: 'Indiranagar', nameAr: 'إنديراناجار', nameHi: 'इंदिरानगर', latitude: '12.978400', longitude: '77.640800' },
      ])
      .returning();

    // Building level example
    await db.insert(globalLocations).values([
      { parentId: locMarina.id, level: 'building', name: 'Marina Gate Residence II', nameAr: 'مارينا جيت ريزيدنس ٢', nameHi: 'मरीना गेट रेजिडेंस II', latitude: '25.086900', longitude: '55.146600' },
      { parentId: locWorli.id, level: 'building', name: 'Three Sixty West Tower B', nameAr: 'ثري سيكستي ويست', nameHi: 'थ्री सिक्सटी वेस्ट टावर B', latitude: '19.007200', longitude: '72.816900' },
    ]);

    // 4. Agencies (Platform + 2 Live Multi-Tenant Brokerages)
    const [platformAgency, aureliaAgency, meridianAgency] = await db
      .insert(agencies)
      .values([
        {
          name: 'PropVault Platform HQ',
          slug: 'propvault-platform',
          customDomain: 'app.propvault.io',
          countryCode: 'AE',
          defaultCurrency: 'USD',
          timezone: 'UTC',
          status: 'platform',
          settings: { platformRoot: true },
        },
        {
          name: 'Aurelia Estates Dubai',
          slug: 'aurelia-dubai',
          customDomain: 'aureliaestates.ae',
          countryCode: 'AE',
          defaultCurrency: 'AED',
          timezone: 'Asia/Dubai',
          taxRegistrationNo: 'TRN-100482910400003',
          reraOfficeNo: 'ORN-29481',
          status: 'active',
          trialEndsAt: daysFromNow(365),
          settings: {
            themeId: 'architectural-emerald',
            primaryColor: '#0D5C54',
            taxRate: 5,
            taxLabel: 'UAE VAT',
            heroHeadline: 'Architectural waterfront residences across Dubai.',
            heroSubheadline: 'RERA-verified prime villas, penthouses, and high-yield off-plan investments curated by private advisors.',
            heroImage: IMG_HERO,
            seoTitle: 'Aurelia Estates Dubai — Luxury Homes & Off-Plan Residences',
            seoDescription: 'Explore verified RERA properties for sale, rent, and off-plan investment across Palm Jumeirah, Dubai Marina, and Downtown Dubai.',
            whatsappNumber: '+971504918200',
            slaMinutes: 15,
            pipelineStages: ['offer', 'deposit', 'mou', 'noc', 'transfer', 'closed_won'],
          },
        },
        {
          name: 'Meridian Realty India',
          slug: 'meridian-india',
          customDomain: 'meridianrealty.in',
          countryCode: 'IN',
          defaultCurrency: 'INR',
          timezone: 'Asia/Kolkata',
          taxRegistrationNo: '27AABCM8492K1Z5',
          reraOfficeNo: 'A51900038214',
          status: 'active',
          trialEndsAt: daysFromNow(180),
          settings: {
            themeId: 'obsidian-skyline',
            primaryColor: '#0F172A',
            taxRate: 18,
            taxLabel: 'India GST',
            heroHeadline: 'Sea-facing residences & courtyard estates in India.',
            heroSubheadline: 'MahaRERA and K-RERA verified residences in Worli, Bandra West, Whitefield, and Indiranagar.',
            heroImage: IMG_MUMBAI,
            seoTitle: 'Meridian Realty India — Luxury Homes in Mumbai & Bengaluru',
            seoDescription: 'Discover verified luxury apartments, tropical villas, and commercial spaces in Mumbai and Bengaluru.',
            whatsappNumber: '+919820411890',
            slaMinutes: 15,
            pipelineStages: ['offer', 'deposit', 'mou', 'noc', 'transfer', 'closed_won'],
          },
        },
      ])
      .returning();

    // 5. Agency Subscriptions
    await db.insert(agencySubscriptions).values([
      {
        agencyId: aureliaAgency.id,
        planId: planEnt.id,
        status: 'active',
        gateway: 'stripe',
        gatewaySubscriptionId: 'sub_1Q9xAureliaDubai',
        currentPeriodStart: daysFromNow(-18),
        currentPeriodEnd: daysFromNow(347),
        addonUsers: 10,
        addonStorageGb: 100,
      },
      {
        agencyId: meridianAgency.id,
        planId: planPro.id,
        status: 'active',
        gateway: 'razorpay',
        gatewaySubscriptionId: 'sub_RzpMeridianIN09',
        currentPeriodStart: daysFromNow(-10),
        currentPeriodEnd: daysFromNow(20),
        addonUsers: 5,
        addonStorageGb: 25,
      },
    ]);

    // 6. Roles per agency
    const [superAdminRole] = await db
      .insert(roles)
      .values({
        agencyId: platformAgency.id,
        name: 'Super Admin',
        isSystemTemplate: true,
        permissions: {
          scope: 'all',
          isSuperAdmin: true,
          canManageUsers: true,
          canApproveListings: true,
          canManageFinance: true,
          canExportData: true,
          canDeleteRecords: true,
          canManageSettings: true,
          modules: ['all'],
        },
      })
      .returning();

    const aureliaRoles = await db
      .insert(roles)
      .values(
        ROLE_TEMPLATES.map((tpl) => ({
          agencyId: aureliaAgency.id,
          name: tpl.name,
          isSystemTemplate: true,
          permissions: tpl.permissions,
        }))
      )
      .returning();

    const meridianRoles = await db
      .insert(roles)
      .values(
        ROLE_TEMPLATES.map((tpl) => ({
          agencyId: meridianAgency.id,
          name: tpl.name,
          isSystemTemplate: true,
          permissions: tpl.permissions,
        }))
      )
      .returning();

    const findRole = (list: typeof aureliaRoles, name: string) =>
      list.find((r) => r.name === name)!.id;

    // 7. Teams
    const [teamDubaiMarina, teamDubaiDowntown] = await db
      .insert(teams)
      .values([
        { agencyId: aureliaAgency.id, name: 'Waterfront & Marina Desk', branchName: 'Dubai Marina HQ' },
        { agencyId: aureliaAgency.id, name: 'Downtown & Off-Plan Desk', branchName: 'DIFC Gate Avenue' },
      ])
      .returning();

    const [teamMumbai, teamBengaluru] = await db
      .insert(teams)
      .values([
        { agencyId: meridianAgency.id, name: 'South Mumbai Private Desk', branchName: 'Worli Sea Face' },
        { agencyId: meridianAgency.id, name: 'Bengaluru Estates Desk', branchName: 'Indiranagar Branch' },
      ])
      .returning();

    // 8. Users (hashed passwords via scrypt)
    const demoHash = hashPassword('PropVault@2026');

    const [superAdminUser] = await db
      .insert(users)
      .values({
        agencyId: platformAgency.id,
        roleId: superAdminRole.id,
        fullName: 'Elena Vance',
        email: 'superadmin@propvault.io',
        phone: '+971500001000',
        passwordHash: demoHash,
        twoFactorEnabled: true,
        isActive: true,
      })
      .returning();

    const [
      userAureliaAdmin,
      userAureliaManager,
      userAureliaAgent1,
      userAureliaAgent2,
      userAureliaMkt,
      userAureliaFinance,
      userAureliaTele,
    ] = await db
      .insert(users)
      .values([
        {
          agencyId: aureliaAgency.id,
          roleId: findRole(aureliaRoles, 'Agency Admin'),
          teamId: teamDubaiMarina.id,
          fullName: 'Tariq Al-Mansoor',
          email: 'tariq@aureliaestates.ae',
          phone: '+971504918201',
          passwordHash: demoHash,
          twoFactorEnabled: true,
          reraCardNo: 'BRN-44102',
          reraExpiryDate: daysFromNow(210),
          monthlyRevenueTarget: '850000',
        },
        {
          agencyId: aureliaAgency.id,
          roleId: findRole(aureliaRoles, 'Sales Manager'),
          teamId: teamDubaiMarina.id,
          fullName: 'Layla Haddad',
          email: 'layla@aureliaestates.ae',
          phone: '+971504918202',
          passwordHash: demoHash,
          reraCardNo: 'BRN-48911',
          reraExpiryDate: daysFromNow(24), // Expiring soon alert!
          monthlyRevenueTarget: '600000',
        },
        {
          agencyId: aureliaAgency.id,
          roleId: findRole(aureliaRoles, 'Agent / Broker'),
          teamId: teamDubaiMarina.id,
          fullName: 'Omar Farooq',
          email: 'omar@aureliaestates.ae',
          phone: '+971504918203',
          passwordHash: demoHash,
          reraCardNo: 'BRN-51209',
          reraExpiryDate: daysFromNow(145),
          monthlyRevenueTarget: '450000',
        },
        {
          agencyId: aureliaAgency.id,
          roleId: findRole(aureliaRoles, 'Agent / Broker'),
          teamId: teamDubaiDowntown.id,
          fullName: 'Chloe Bennett',
          email: 'chloe@aureliaestates.ae',
          phone: '+971504918204',
          passwordHash: demoHash,
          reraCardNo: 'BRN-53884',
          reraExpiryDate: daysFromNow(312),
          monthlyRevenueTarget: '400000',
        },
        {
          agencyId: aureliaAgency.id,
          roleId: findRole(aureliaRoles, 'Listing / Marketing Executive'),
          teamId: teamDubaiDowntown.id,
          fullName: 'Nadia Karim',
          email: 'nadia@aureliaestates.ae',
          phone: '+971504918205',
          passwordHash: demoHash,
          monthlyRevenueTarget: '0',
        },
        {
          agencyId: aureliaAgency.id,
          roleId: findRole(aureliaRoles, 'Accountant / Finance'),
          teamId: teamDubaiMarina.id,
          fullName: 'Rami Khoury',
          email: 'rami@aureliaestates.ae',
          phone: '+971504918206',
          passwordHash: demoHash,
          monthlyRevenueTarget: '0',
        },
        {
          agencyId: aureliaAgency.id,
          roleId: findRole(aureliaRoles, 'Telecaller / Lead Qualifier'),
          teamId: teamDubaiMarina.id,
          fullName: 'Sara Malik',
          email: 'sara@aureliaestates.ae',
          phone: '+971504918207',
          passwordHash: demoHash,
          monthlyRevenueTarget: '0',
        },
      ])
      .returning();

    const [userMeridianAdmin, userMeridianManager, userMeridianAgent, userMeridianFinance] = await db
      .insert(users)
      .values([
        {
          agencyId: meridianAgency.id,
          roleId: findRole(meridianRoles, 'Agency Admin'),
          teamId: teamMumbai.id,
          fullName: 'Vikram Deshmukh',
          email: 'vikram@meridianrealty.in',
          phone: '+919820411891',
          passwordHash: demoHash,
          twoFactorEnabled: true,
          reraCardNo: 'MAHA-A51900038214',
          reraExpiryDate: daysFromNow(180),
          monthlyRevenueTarget: '9500000',
        },
        {
          agencyId: meridianAgency.id,
          roleId: findRole(meridianRoles, 'Sales Manager'),
          teamId: teamMumbai.id,
          fullName: 'Ananya Iyer',
          email: 'ananya@meridianrealty.in',
          phone: '+919820411892',
          passwordHash: demoHash,
          reraCardNo: 'MAHA-A51900041920',
          reraExpiryDate: daysFromNow(18),
          monthlyRevenueTarget: '6500000',
        },
        {
          agencyId: meridianAgency.id,
          roleId: findRole(meridianRoles, 'Agent / Broker'),
          teamId: teamBengaluru.id,
          fullName: 'Rohan Kapoor',
          email: 'rohan@meridianrealty.in',
          phone: '+919845120933',
          passwordHash: demoHash,
          reraCardNo: 'KRERA-AG0009182',
          reraExpiryDate: daysFromNow(260),
          monthlyRevenueTarget: '5200000',
        },
        {
          agencyId: meridianAgency.id,
          roleId: findRole(meridianRoles, 'Accountant / Finance'),
          teamId: teamMumbai.id,
          fullName: 'Meera Nair',
          email: 'meera@meridianrealty.in',
          phone: '+919820411894',
          passwordHash: demoHash,
          monthlyRevenueTarget: '0',
        },
      ])
      .returning();

    // 9. Developers & Off-Plan Projects
    const [devEmaar, devNakheel] = await db
      .insert(developers)
      .values([
        {
          agencyId: aureliaAgency.id,
          name: 'Emaar Properties',
          countryCode: 'AE',
          website: 'https://properties.emaar.com',
          contactEmail: 'brokerdesk@emaar.ae',
          description: 'Master developer behind Downtown Dubai, Dubai Marina, and Dubai Creek Harbour.',
        },
        {
          agencyId: aureliaAgency.id,
          name: 'Nakheel Waterfront',
          countryCode: 'AE',
          website: 'https://www.nakheel.com',
          contactEmail: 'partners@nakheel.ae',
          description: 'Creator of Palm Jumeirah and ultra-prime island communities.',
        },
      ])
      .returning();

    const [devOberoi, devPrestige] = await db
      .insert(developers)
      .values([
        {
          agencyId: meridianAgency.id,
          name: 'Oberoi Realty',
          countryCode: 'IN',
          website: 'https://www.oberoirealty.com',
          contactEmail: 'channel@oberoirealty.com',
          description: 'Luxury sea-facing residential and Grade-A commercial developer in Mumbai.',
        },
        {
          agencyId: meridianAgency.id,
          name: 'Prestige Estates',
          countryCode: 'IN',
          website: 'https://www.prestigeconstructions.com',
          contactEmail: 'partners@prestigeconstructions.com',
          description: 'Premier South India luxury residential villa and township developer.',
        },
      ])
      .returning();

    const [projCreek, projPalmCrown] = await db
      .insert(offplanProjects)
      .values([
        {
          agencyId: aureliaAgency.id,
          developerId: devEmaar.id,
          locationId: locCreek.id,
          name: 'Creek Horizon Sky Terraces',
          slug: 'creek-horizon-sky-terraces',
          startingPrice: '2450000',
          currency: 'AED',
          handoverDate: 'Q4 2027',
          paymentPlanSummary: '60/40 Construction-Linked Plan',
          paymentMilestones: [
            { stage: 'Booking Deposit', percent: 10, timing: 'Immediate' },
            { stage: '20% Construction', percent: 20, timing: 'Q3 2026' },
            { stage: '60% Superstructure', percent: 30, timing: 'Q1 2027' },
            { stage: 'On Handover', percent: 40, timing: 'Q4 2027' },
          ],
          brochureUrl: '/api/v1/public/brochure/creek-horizon',
          imageUrl: IMG_OFFPLAN,
          totalUnits: 180,
          availableUnits: 42,
          expectedRoiPct: '8.40',
          status: 'selling',
        },
        {
          agencyId: aureliaAgency.id,
          developerId: devNakheel.id,
          locationId: locPalm.id,
          name: 'Palm Crown Beach Villas',
          slug: 'palm-crown-beach-villas',
          startingPrice: '28500000',
          currency: 'AED',
          handoverDate: 'Q2 2028',
          paymentPlanSummary: '70/30 Waterfront Milestone Plan',
          paymentMilestones: [
            { stage: 'Reservation', percent: 15, timing: 'Immediate' },
            { stage: 'Foundation Complete', percent: 25, timing: 'Q4 2026' },
            { stage: 'Facade & MEP', percent: 30, timing: 'Q3 2027' },
            { stage: 'Key Handover', percent: 30, timing: 'Q2 2028' },
          ],
          brochureUrl: '/api/v1/public/brochure/palm-crown',
          imageUrl: IMG_PALM,
          totalUnits: 32,
          availableUnits: 7,
          expectedRoiPct: '7.20',
          status: 'selling',
        },
      ])
      .returning();

    const [projWorliSky, projWhitefieldCourtyard] = await db
      .insert(offplanProjects)
      .values([
        {
          agencyId: meridianAgency.id,
          developerId: devOberoi.id,
          locationId: locWorli.id,
          name: 'Worli Horizon Sea Residences',
          slug: 'worli-horizon-sea-residences',
          startingPrice: '185000000',
          currency: 'INR',
          handoverDate: 'Q3 2027',
          paymentPlanSummary: '50/50 Possession Linked',
          paymentMilestones: [
            { stage: 'Allotment', percent: 10, timing: 'Immediate' },
            { stage: 'Plinth & 20th Slab', percent: 20, timing: 'Q3 2026' },
            { stage: 'Top-Out Slab', percent: 20, timing: 'Q1 2027' },
            { stage: 'Occupation Certificate', percent: 50, timing: 'Q3 2027' },
          ],
          brochureUrl: '/api/v1/public/brochure/worli-horizon',
          imageUrl: IMG_MUMBAI,
          totalUnits: 96,
          availableUnits: 19,
          expectedRoiPct: '6.90',
          status: 'selling',
        },
        {
          agencyId: meridianAgency.id,
          developerId: devPrestige.id,
          locationId: locWhitefield.id,
          name: 'Whitefield Teak Courtyard Villas',
          slug: 'whitefield-teak-courtyard-villas',
          startingPrice: '68000000',
          currency: 'INR',
          handoverDate: 'Q1 2028',
          paymentPlanSummary: '40/60 Milestone Plan',
          paymentMilestones: [
            { stage: 'Booking', percent: 10, timing: 'Immediate' },
            { stage: 'Structure Complete', percent: 30, timing: 'Q2 2027' },
            { stage: 'Handover', percent: 60, timing: 'Q1 2028' },
          ],
          brochureUrl: '/api/v1/public/brochure/whitefield-courtyard',
          imageUrl: IMG_BENGALURU,
          totalUnits: 48,
          availableUnits: 11,
          expectedRoiPct: '7.50',
          status: 'selling',
        },
      ])
      .returning();

    // 10. Contacts (Agency 1 & Agency 2)
    const [cAurBuyer1, cAurBuyer2, cAurTenant1, cAurSeller1, cAurInvestor1] = await db
      .insert(contacts)
      .values([
        {
          agencyId: aureliaAgency.id,
          ownerUserId: userAureliaAgent1.id,
          contactType: 'buyer',
          fullName: 'Alexander Sterling',
          email: 'a.sterling@sterlingcap.co.uk',
          phonePrimary: '+447700900412',
          nationality: 'United Kingdom',
          preferredLanguage: 'en',
          kycStatus: 'verified',
          marketingConsent: true,
          tags: ['Cash Buyer', 'Palm Jumeirah'],
        },
        {
          agencyId: aureliaAgency.id,
          ownerUserId: userAureliaAgent2.id,
          contactType: 'investor',
          fullName: 'Rashid Al-Maktoum Family Office',
          email: 'acquisitions@rmfo.ae',
          phonePrimary: '+971508821144',
          nationality: 'UAE',
          preferredLanguage: 'ar',
          kycStatus: 'verified',
          marketingConsent: true,
          tags: ['Off-Plan Bulk', 'VIP'],
        },
        {
          agencyId: aureliaAgency.id,
          ownerUserId: userAureliaAgent1.id,
          contactType: 'tenant',
          fullName: 'Sofia Lindqvist',
          email: 'sofia.lindqvist@nordicventures.se',
          phonePrimary: '+971529014412',
          nationality: 'Sweden',
          preferredLanguage: 'en',
          kycStatus: 'verified',
          marketingConsent: true,
          tags: ['Corporate Relocation'],
        },
        {
          agencyId: aureliaAgency.id,
          ownerUserId: userAureliaAdmin.id,
          contactType: 'landlord',
          fullName: 'Karim Al-Futtaim',
          email: 'karim.owner@emiratesmail.ae',
          phonePrimary: '+971501142890',
          nationality: 'UAE',
          preferredLanguage: 'ar',
          kycStatus: 'verified',
          marketingConsent: true,
          tags: ['Exclusive Mandate'],
        },
        {
          agencyId: aureliaAgency.id,
          ownerUserId: userAureliaAgent2.id,
          contactType: 'buyer',
          fullName: 'Priya Menon',
          email: 'priya.menon@globaltech.io',
          phonePrimary: '+971583301920',
          nationality: 'India',
          preferredLanguage: 'en',
          kycStatus: 'submitted',
          marketingConsent: true,
          tags: ['Golden Visa'],
        },
      ])
      .returning();

    const [cMerBuyer1, cMerTenant1, cMerSeller1, cMerInvestor1] = await db
      .insert(contacts)
      .values([
        {
          agencyId: meridianAgency.id,
          ownerUserId: userMeridianAdmin.id,
          contactType: 'buyer',
          fullName: 'Siddharth Singhania',
          email: 'siddharth@singhaniagroup.in',
          phonePrimary: '+919820112233',
          nationality: 'India',
          preferredLanguage: 'en',
          kycStatus: 'verified',
          marketingConsent: true,
          tags: ['Ultra HNI', 'Sea Facing'],
        },
        {
          agencyId: meridianAgency.id,
          ownerUserId: userMeridianAgent.id,
          contactType: 'tenant',
          fullName: 'Aditi Rao',
          email: 'aditi.rao@finscale.in',
          phonePrimary: '+919845001199',
          nationality: 'India',
          preferredLanguage: 'hi',
          kycStatus: 'verified',
          marketingConsent: true,
          tags: ['CXO Lease'],
        },
        {
          agencyId: meridianAgency.id,
          ownerUserId: userMeridianAdmin.id,
          contactType: 'landlord',
          fullName: 'Rajeshwari Kulkarni',
          email: 'rkulkarni@mumbaiholdings.in',
          phonePrimary: '+919820998811',
          nationality: 'India',
          preferredLanguage: 'en',
          kycStatus: 'verified',
          marketingConsent: true,
          tags: ['Prime Landlord'],
        },
        {
          agencyId: meridianAgency.id,
          ownerUserId: userMeridianAgent.id,
          contactType: 'investor',
          fullName: 'Arjun Malhotra',
          email: 'arjun@malhotracapital.in',
          phonePrimary: '+919900112244',
          nationality: 'India',
          preferredLanguage: 'en',
          kycStatus: 'pending',
          marketingConsent: true,
          tags: ['NRI Investor'],
        },
      ])
      .returning();

    // 11. 15 Realistic Properties across Dubai (9) & India (6)
    const dubaiProps = await db
      .insert(properties)
      .values([
        {
          agencyId: aureliaAgency.id,
          referenceCode: 'AUR-DXB-101',
          listingAgentId: userAureliaAgent1.id,
          ownerContactId: cAurSeller1.id,
          locationId: locMarina.id,
          listingType: 'sale',
          propertyCategory: 'penthouse',
          title: 'Skyline Infinity Penthouse at Marina Gate II',
          slug: 'skyline-infinity-penthouse-marina-gate-ii',
          description: 'Full-floor duplex penthouse with private travertine plunge pool, 270-degree Dubai Marina and Palm horizon views, Poggenpohl kitchen, and private lift lobby.',
          price: '16800000',
          currency: 'AED',
          areaSqft: 6420,
          bedrooms: 4,
          bathrooms: 5,
          parkingSpaces: 4,
          furnishing: 'furnished',
          unitNumber: 'PH-5401',
          floorNumber: '54',
          latitude: '25.086900',
          longitude: '55.146600',
          amenities: ['Private Infinity Pool', 'Sea View', 'Concierge 24/7', 'Smart Home System', 'Maid Room', 'Covered Parking'],
          reraPermitNo: '7129481022',
          reraPermitExpiry: daysFromNow(160),
          qualityScore: 98,
          status: 'published',
          publishedAt: daysFromNow(-12),
        },
        {
          agencyId: aureliaAgency.id,
          referenceCode: 'AUR-DXB-102',
          listingAgentId: userAureliaAgent1.id,
          ownerContactId: cAurSeller1.id,
          locationId: locPalm.id,
          listingType: 'sale',
          propertyCategory: 'villa',
          title: 'Signature Frond M Beachfront Limestone Villa',
          slug: 'signature-frond-m-beachfront-limestone-villa',
          description: 'Custom-built cantilevered limestone and Burma teak villa on a high-number Palm Jumeirah frond with 30m private sandy beach, sunken fire pit, and Atlantis skyline view.',
          price: '42500000',
          currency: 'AED',
          areaSqft: 11200,
          bedrooms: 6,
          bathrooms: 7,
          parkingSpaces: 6,
          furnishing: 'furnished',
          unitNumber: 'Villa 48',
          floorNumber: 'G+2',
          latitude: '25.119100',
          longitude: '55.134200',
          amenities: ['Private Infinity Pool', 'Private Beach Access', 'Sea View', 'Smart Home System', 'Gymnasium & Spa', 'EV Charging Bay'],
          reraPermitNo: '7129481094',
          reraPermitExpiry: daysFromNow(195),
          qualityScore: 99,
          status: 'published',
          publishedAt: daysFromNow(-9),
        },
        {
          agencyId: aureliaAgency.id,
          referenceCode: 'AUR-DXB-103',
          listingAgentId: userAureliaAgent2.id,
          ownerContactId: cAurSeller1.id,
          locationId: locDowntown.id,
          listingType: 'sale',
          propertyCategory: 'apartment',
          title: 'Burj Khalifa View 3BR Residence in Opera District',
          slug: 'burj-khalifa-view-3br-opera-district',
          description: 'Corner sky residence with uninterrupted Burj Khalifa and Fountain views, brushed European oak floors, travertine island, and direct Dubai Mall air-conditioned link.',
          price: '6950000',
          currency: 'AED',
          areaSqft: 2480,
          bedrooms: 3,
          bathrooms: 4,
          parkingSpaces: 2,
          furnishing: 'furnished',
          unitNumber: '3804',
          floorNumber: '38',
          latitude: '25.193200',
          longitude: '55.271800',
          amenities: ['Concierge 24/7', 'Gymnasium & Spa', 'Smart Home System', 'Sky Lounge', 'Covered Parking'],
          reraPermitNo: '7129481140',
          reraPermitExpiry: daysFromNow(22), // Expiring soon!
          qualityScore: 94,
          status: 'published',
          publishedAt: daysFromNow(-6),
        },
        {
          agencyId: aureliaAgency.id,
          referenceCode: 'AUR-DXB-104',
          listingAgentId: userAureliaAgent2.id,
          ownerContactId: cAurSeller1.id,
          offplanProjectId: projCreek.id,
          locationId: locCreek.id,
          listingType: 'off_plan',
          propertyCategory: 'apartment',
          title: 'Creek Horizon Sky Terrace 2BR Waterfront Unit',
          slug: 'creek-horizon-sky-terrace-2br',
          description: 'Direct developer allocation in Creek Horizon Sky Terraces with 60/40 handover payment plan, cantilevered landscaped balcony, and marina promenade frontage.',
          price: '2890000',
          currency: 'AED',
          areaSqft: 1410,
          bedrooms: 2,
          bathrooms: 3,
          parkingSpaces: 1,
          furnishing: 'unfurnished',
          unitNumber: 'CH-2209',
          floorNumber: '22',
          latitude: '25.205500',
          longitude: '55.344600',
          amenities: ['Sea View', 'Gymnasium & Spa', 'Sky Lounge', 'EV Charging Bay'],
          reraPermitNo: '7129481205',
          reraPermitExpiry: daysFromNow(300),
          qualityScore: 92,
          status: 'published',
          publishedAt: daysFromNow(-4),
        },
        {
          agencyId: aureliaAgency.id,
          referenceCode: 'AUR-DXB-105',
          listingAgentId: userAureliaAgent1.id,
          ownerContactId: cAurSeller1.id,
          locationId: locMarina.id,
          listingType: 'rent',
          propertyCategory: 'apartment',
          title: 'Panoramic Marina Promenade 2BR Designer Flat',
          slug: 'panoramic-marina-promenade-2br-rent',
          description: 'Turnkey Scandinavian-furnished residence overlooking the yacht club with spacious wrap-around terrace, integrated Miele appliances, and chiller included.',
          price: '240000',
          currency: 'AED',
          rentFrequency: 'yearly',
          areaSqft: 1580,
          bedrooms: 2,
          bathrooms: 3,
          parkingSpaces: 1,
          furnishing: 'furnished',
          unitNumber: '1902',
          floorNumber: '19',
          latitude: '25.078900',
          longitude: '55.138100',
          amenities: ['Sea View', 'Concierge 24/7', 'Gymnasium & Spa', 'Covered Parking'],
          reraPermitNo: '7129481288',
          reraPermitExpiry: daysFromNow(140),
          qualityScore: 91,
          status: 'published',
          publishedAt: daysFromNow(-8),
        },
        {
          agencyId: aureliaAgency.id,
          referenceCode: 'AUR-DXB-106',
          listingAgentId: userAureliaAgent2.id,
          ownerContactId: cAurSeller1.id,
          locationId: locDowntown.id,
          listingType: 'commercial',
          propertyCategory: 'office',
          title: 'Grade-A Fitted Executive Floor — Boulevard Plaza',
          slug: 'grade-a-executive-floor-boulevard-plaza',
          description: 'CAT-A fitted private office suite with boardroom, glass executive cabins, pantry, and direct Dubai Metro skybridge access in Downtown Dubai.',
          price: '1450000',
          currency: 'AED',
          rentFrequency: 'yearly',
          areaSqft: 4800,
          bedrooms: 0,
          bathrooms: 4,
          parkingSpaces: 8,
          furnishing: 'semi_furnished',
          unitNumber: 'Suite 1601',
          floorNumber: '16',
          latitude: '25.199500',
          longitude: '55.276200',
          amenities: ['High-Speed Elevators', 'Concierge 24/7', 'EV Charging Bay', 'Covered Parking'],
          reraPermitNo: '7129481312',
          reraPermitExpiry: daysFromNow(210),
          qualityScore: 88,
          status: 'published',
          publishedAt: daysFromNow(-15),
        },
        {
          agencyId: aureliaAgency.id,
          referenceCode: 'AUR-DXB-107',
          listingAgentId: userAureliaAgent1.id,
          ownerContactId: cAurSeller1.id,
          locationId: locPalm.id,
          listingType: 'holiday_home',
          propertyCategory: 'villa',
          title: 'Sunset Lagoon 5BR Resort Retreat — Palm West',
          slug: 'sunset-lagoon-5br-resort-retreat',
          description: 'DTCM-licensed luxury holiday villa with heated infinity pool, private chef kitchen, housekeeping service, and direct sunset beach frontage.',
          price: '8500',
          currency: 'AED',
          rentFrequency: 'daily',
          areaSqft: 7600,
          bedrooms: 5,
          bathrooms: 6,
          parkingSpaces: 4,
          furnishing: 'furnished',
          unitNumber: 'Lagoon 12',
          floorNumber: 'G+1',
          latitude: '25.108800',
          longitude: '55.141900',
          amenities: ['Private Infinity Pool', 'Private Beach Access', 'Sea View', 'Concierge 24/7'],
          reraPermitNo: 'DTCM-902811',
          reraPermitExpiry: daysFromNow(240),
          qualityScore: 95,
          status: 'published',
          publishedAt: daysFromNow(-5),
        },
        {
          agencyId: aureliaAgency.id,
          referenceCode: 'AUR-DXB-108',
          listingAgentId: userAureliaAgent2.id,
          ownerContactId: cAurSeller1.id,
          offplanProjectId: projPalmCrown.id,
          locationId: locPalm.id,
          listingType: 'off_plan',
          propertyCategory: 'villa',
          title: 'Palm Crown Ultra-Prime 6BR Waterfront Residence',
          slug: 'palm-crown-6br-waterfront-residence',
          description: 'Limited-edition Nakheel waterfront estate featuring triple-height glass atrium, underground private gallery garage, and private berth mooring.',
          price: '31200000',
          currency: 'AED',
          areaSqft: 10400,
          bedrooms: 6,
          bathrooms: 8,
          parkingSpaces: 6,
          furnishing: 'unfurnished',
          unitNumber: 'PC-09',
          floorNumber: 'G+2',
          latitude: '25.125400',
          longitude: '55.131000',
          amenities: ['Private Infinity Pool', 'Private Beach Access', 'Smart Home System', 'Gymnasium & Spa'],
          reraPermitNo: '7129481490',
          reraPermitExpiry: daysFromNow(360),
          qualityScore: 96,
          status: 'published',
          publishedAt: daysFromNow(-3),
        },
        {
          agencyId: aureliaAgency.id,
          referenceCode: 'AUR-DXB-109',
          listingAgentId: userAureliaAgent1.id,
          ownerContactId: cAurSeller1.id,
          locationId: locDowntown.id,
          listingType: 'sale',
          propertyCategory: 'apartment',
          title: 'Fountain Boulevard 2BR Corner Loft (Pending Review)',
          slug: 'fountain-boulevard-2br-corner-loft',
          description: 'Newly instructed high-floor corner unit awaiting final RERA permit sign-off and manager publication approval.',
          price: '4150000',
          currency: 'AED',
          areaSqft: 1620,
          bedrooms: 2,
          bathrooms: 2,
          parkingSpaces: 1,
          furnishing: 'semi_furnished',
          unitNumber: '2408',
          floorNumber: '24',
          latitude: '25.195100',
          longitude: '55.274000',
          amenities: ['Concierge 24/7', 'Gymnasium & Spa'],
          reraPermitNo: '7129481522',
          reraPermitExpiry: daysFromNow(180),
          qualityScore: 76,
          status: 'pending_approval',
        },
      ])
      .returning();

    const indiaProps = await db
      .insert(properties)
      .values([
        {
          agencyId: meridianAgency.id,
          referenceCode: 'MER-BOM-201',
          listingAgentId: userMeridianAdmin.id,
          ownerContactId: cMerSeller1.id,
          locationId: locWorli.id,
          listingType: 'sale',
          propertyCategory: 'apartment',
          title: 'Three Sixty West Sea-Facing 4BHK Sky Residence',
          slug: 'three-sixty-west-sea-facing-4bhk',
          description: 'Expansive double-height living deck overlooking the Arabian Sea and Bandra-Worli Sea Link, crafted with natural Jaisalmer sandstone, Burma teak joinery, and private lift foyer.',
          price: '345000000',
          currency: 'INR',
          areaSqft: 5450,
          bedrooms: 4,
          bathrooms: 5,
          parkingSpaces: 4,
          furnishing: 'furnished',
          unitNumber: 'B-4201',
          floorNumber: '42',
          latitude: '19.007200',
          longitude: '72.816900',
          amenities: ['Sea View', 'Concierge 24/7', 'Vastu Compliant', 'High-Speed Elevators', 'Gymnasium & Spa', 'Covered Parking'],
          reraPermitNo: 'P51900001482',
          reraPermitExpiry: daysFromNow(220),
          qualityScore: 97,
          status: 'published',
          publishedAt: daysFromNow(-11),
        },
        {
          agencyId: meridianAgency.id,
          referenceCode: 'MER-BOM-202',
          listingAgentId: userMeridianManager.id,
          ownerContactId: cMerSeller1.id,
          locationId: locBandra.id,
          listingType: 'rent',
          propertyCategory: 'apartment',
          title: 'Pali Hill Boutique 3BHK Heritage-Modern Flat',
          slug: 'pali-hill-boutique-3bhk-rent',
          description: 'Sunlit tree-lined luxury residence in Pali Hill Bandra West featuring wrap-around veranda, Italian marble flooring, staff quarters, and quiet single-floor privacy.',
          price: '485000',
          currency: 'INR',
          rentFrequency: 'monthly',
          areaSqft: 2650,
          bedrooms: 3,
          bathrooms: 4,
          parkingSpaces: 2,
          furnishing: 'semi_furnished',
          unitNumber: '701',
          floorNumber: '7',
          latitude: '19.064200',
          longitude: '72.826400',
          amenities: ['Vastu Compliant', 'Maid Room', 'Covered Parking', 'Concierge 24/7'],
          reraPermitNo: 'P51900009811',
          reraPermitExpiry: daysFromNow(140),
          qualityScore: 93,
          status: 'published',
          publishedAt: daysFromNow(-7),
        },
        {
          agencyId: meridianAgency.id,
          referenceCode: 'MER-BLR-203',
          listingAgentId: userMeridianAgent.id,
          ownerContactId: cMerSeller1.id,
          locationId: locWhitefield.id,
          listingType: 'sale',
          propertyCategory: 'villa',
          title: 'Palm Meadows Tropical Courtyard 5BHK Estate',
          slug: 'palm-meadows-tropical-courtyard-5bhk',
          description: 'Architect-designed board-formed concrete and teak louver villa built around a tranquil reflection pool and native courtyard garden in gated Whitefield enclave.',
          price: '128000000',
          currency: 'INR',
          areaSqft: 6800,
          bedrooms: 5,
          bathrooms: 6,
          parkingSpaces: 4,
          furnishing: 'furnished',
          unitNumber: 'Plot 19',
          floorNumber: 'G+1',
          latitude: '12.966500',
          longitude: '77.747800',
          amenities: ['Private Infinity Pool', 'Vastu Compliant', 'Smart Home System', 'EV Charging Bay', 'Maid Room'],
          reraPermitNo: 'PRM/KA/RERA/1251/446',
          reraPermitExpiry: daysFromNow(280),
          qualityScore: 96,
          status: 'published',
          publishedAt: daysFromNow(-10),
        },
        {
          agencyId: meridianAgency.id,
          referenceCode: 'MER-BLR-204',
          listingAgentId: userMeridianAgent.id,
          ownerContactId: cMerSeller1.id,
          offplanProjectId: projWhitefieldCourtyard.id,
          locationId: locWhitefield.id,
          listingType: 'off_plan',
          propertyCategory: 'villa',
          title: 'Whitefield Teak Courtyard 4BHK Smart Villa',
          slug: 'whitefield-teak-courtyard-4bhk',
          description: 'RERA-approved off-plan courtyard residence with rainwater harvesting, double-height dining court, and 40/60 developer milestone payment schedule.',
          price: '74000000',
          currency: 'INR',
          areaSqft: 4250,
          bedrooms: 4,
          bathrooms: 5,
          parkingSpaces: 3,
          furnishing: 'unfurnished',
          unitNumber: 'V-14',
          floorNumber: 'G+1',
          latitude: '12.971200',
          longitude: '77.752100',
          amenities: ['Vastu Compliant', 'Smart Home System', 'Gymnasium & Spa', 'EV Charging Bay'],
          reraPermitNo: 'PRM/KA/RERA/1251/882',
          reraPermitExpiry: daysFromNow(340),
          qualityScore: 90,
          status: 'published',
          publishedAt: daysFromNow(-2),
        },
        {
          agencyId: meridianAgency.id,
          referenceCode: 'MER-BOM-205',
          listingAgentId: userMeridianAdmin.id,
          ownerContactId: cMerSeller1.id,
          offplanProjectId: projWorliSky.id,
          locationId: locWorli.id,
          listingType: 'off_plan',
          propertyCategory: 'penthouse',
          title: 'Worli Horizon 4BHK Ocean Deck Allocation',
          slug: 'worli-horizon-ocean-deck-allocation',
          description: 'Limited developer release with panoramic Arabian Sea sunset aspect, 13-foot ceiling heights, and 50/50 occupation-linked payment plan.',
          price: '215000000',
          currency: 'INR',
          areaSqft: 4100,
          bedrooms: 4,
          bathrooms: 5,
          parkingSpaces: 3,
          furnishing: 'unfurnished',
          unitNumber: 'WH-3402',
          floorNumber: '34',
          latitude: '19.011000',
          longitude: '72.814200',
          amenities: ['Sea View', 'Sky Lounge', 'High-Speed Elevators', 'Concierge 24/7'],
          reraPermitNo: 'P51900049102',
          reraPermitExpiry: daysFromNow(390),
          qualityScore: 94,
          status: 'published',
          publishedAt: daysFromNow(-6),
        },
        {
          agencyId: meridianAgency.id,
          referenceCode: 'MER-BLR-206',
          listingAgentId: userMeridianAgent.id,
          ownerContactId: cMerSeller1.id,
          locationId: locIndiranagar.id,
          listingType: 'commercial',
          propertyCategory: 'office',
          title: 'Indiranagar 100ft Road Boutique Tech Floor',
          slug: 'indiranagar-100ft-road-tech-floor',
          description: 'Plug-and-play architectural studio office floor on 100 Feet Road Indiranagar with exposed concrete soffits, 60 workstations, and private terrace cafeteria.',
          price: '825000',
          currency: 'INR',
          rentFrequency: 'monthly',
          areaSqft: 5500,
          bedrooms: 0,
          bathrooms: 4,
          parkingSpaces: 12,
          furnishing: 'furnished',
          unitNumber: 'Floor 4',
          floorNumber: '4',
          latitude: '12.978400',
          longitude: '77.640800',
          amenities: ['High-Speed Elevators', 'EV Charging Bay', 'Covered Parking'],
          reraPermitNo: 'PRM/KA/RERA/1251/910',
          reraPermitExpiry: daysFromNow(190),
          qualityScore: 89,
          status: 'published',
          publishedAt: daysFromNow(-9),
        },
      ])
      .returning();

    // 12. Property Media (using our 6 high-res generated architectural assets!)
    const dubaiImgs = [IMG_HERO, IMG_PALM, IMG_DOWNTOWN, IMG_OFFPLAN, IMG_HERO, IMG_DOWNTOWN, IMG_PALM, IMG_PALM, IMG_DOWNTOWN];
    const indiaImgs = [IMG_MUMBAI, IMG_MUMBAI, IMG_BENGALURU, IMG_BENGALURU, IMG_MUMBAI, IMG_BENGALURU];

    await db.insert(propertyMedia).values([
      ...dubaiProps.map((p, i) => ({
        agencyId: aureliaAgency.id,
        propertyId: p.id,
        mediaType: 'photo',
        url: dubaiImgs[i % dubaiImgs.length],
        caption: `${p.title} — Primary View`,
        sortOrder: 0,
      })),
      ...dubaiProps.slice(0, 4).map((p, i) => ({
        agencyId: aureliaAgency.id,
        propertyId: p.id,
        mediaType: 'photo',
        url: dubaiImgs[(i + 2) % dubaiImgs.length],
        caption: `${p.title} — Interior Perspective`,
        sortOrder: 1,
      })),
      ...indiaProps.map((p, i) => ({
        agencyId: meridianAgency.id,
        propertyId: p.id,
        mediaType: 'photo',
        url: indiaImgs[i % indiaImgs.length],
        caption: `${p.title} — Primary View`,
        sortOrder: 0,
      })),
    ]);

    // 13. Portal Syndication Rows
    const uaePortals = ['bayut', 'property_finder', 'dubizzle'];
    const inPortals = ['99acres', 'magicbricks', 'housing'];
    await db.insert(propertyPortalSyncs).values([
      ...dubaiProps.slice(0, 6).flatMap((p) =>
        uaePortals.map((portal, idx) => ({
          agencyId: aureliaAgency.id,
          propertyId: p.id,
          portalName: portal,
          isEnabled: idx < 2 || p.qualityScore >= 94,
          syncStatus: idx === 2 && p.qualityScore < 92 ? 'error' : 'synced',
          externalListingId: `${portal.slice(0, 3).toUpperCase()}-${p.referenceCode}`,
          lastSyncedAt: hoursFromNow(-2),
          errorMessage: idx === 2 && p.qualityScore < 92 ? 'Missing floorplan XML node required by Dubizzle feed' : null,
        }))
      ),
      ...indiaProps.slice(0, 5).flatMap((p) =>
        inPortals.map((portal, idx) => ({
          agencyId: meridianAgency.id,
          propertyId: p.id,
          portalName: portal,
          isEnabled: idx < 2,
          syncStatus: idx < 2 ? 'synced' : 'disabled',
          externalListingId: idx < 2 ? `${portal.slice(0, 3).toUpperCase()}-${p.referenceCode}` : null,
          lastSyncedAt: idx < 2 ? hoursFromNow(-3) : null,
        }))
      ),
    ]);

    // 14. Leads (including active 15-min SLA countdown timers!)
    const [leadAur1, leadAur2, leadAur3, leadAur4] = await db
      .insert(leads)
      .values([
        {
          agencyId: aureliaAgency.id,
          contactId: cAurBuyer1.id,
          assignedUserId: userAureliaAgent1.id,
          source: 'property_finder',
          campaignUtm: { utm_source: 'property_finder', utm_campaign: 'palm_villas_q4' },
          status: 'viewing',
          score: 'hot',
          purpose: 'buy',
          propertyType: 'villa',
          preferredLocationIds: [locPalm.id, locMarina.id],
          budgetMin: '25000000',
          budgetMax: '45000000',
          bedroomsMin: 5,
          moveInDate: daysFromNow(45),
          slaDueAt: hoursFromNow(-2),
          firstContactedAt: hoursFromNow(-2.1),
        },
        {
          agencyId: aureliaAgency.id,
          contactId: cAurInvestor1.id,
          assignedUserId: userAureliaAgent2.id,
          source: 'meta_lead_ads',
          campaignUtm: { utm_source: 'meta', utm_medium: 'paid_social', utm_campaign: 'creek_offplan_launch' },
          status: 'new',
          score: 'hot',
          purpose: 'invest',
          propertyType: 'apartment',
          preferredLocationIds: [locCreek.id, locDowntown.id],
          budgetMin: '2500000',
          budgetMax: '7500000',
          bedroomsMin: 2,
          slaDueAt: minsFromNow(11), // Live 11-min SLA countdown!
        },
        {
          agencyId: aureliaAgency.id,
          contactId: cAurBuyer2.id,
          assignedUserId: userAureliaAgent2.id,
          source: 'website',
          campaignUtm: { utm_source: 'organic', utm_campaign: 'golden_visa_guide' },
          status: 'qualified',
          score: 'warm',
          purpose: 'buy',
          propertyType: 'penthouse',
          preferredLocationIds: [locMarina.id, locDowntown.id],
          budgetMin: '10000000',
          budgetMax: '20000000',
          bedroomsMin: 3,
          slaDueAt: hoursFromNow(-5),
          firstContactedAt: hoursFromNow(-5.2),
        },
        {
          agencyId: aureliaAgency.id,
          contactId: cAurTenant1.id,
          assignedUserId: userAureliaAgent1.id,
          source: 'bayut',
          campaignUtm: { utm_source: 'bayut', utm_campaign: 'marina_rentals' },
          status: 'new',
          score: 'warm',
          purpose: 'rent',
          propertyType: 'apartment',
          preferredLocationIds: [locMarina.id],
          budgetMin: '180000',
          budgetMax: '280000',
          bedroomsMin: 2,
          slaDueAt: minsFromNow(6), // Live 6-min SLA countdown!
        },
      ])
      .returning();

    const [leadMer1, leadMer2] = await db
      .insert(leads)
      .values([
        {
          agencyId: meridianAgency.id,
          contactId: cMerBuyer1.id,
          assignedUserId: userMeridianAdmin.id,
          source: '99acres',
          campaignUtm: { utm_source: '99acres', utm_campaign: 'worli_luxury' },
          status: 'negotiation',
          score: 'hot',
          purpose: 'buy',
          propertyType: 'apartment',
          preferredLocationIds: [locWorli.id, locBandra.id],
          budgetMin: '200000000',
          budgetMax: '360000000',
          bedroomsMin: 4,
          slaDueAt: hoursFromNow(-6),
          firstContactedAt: hoursFromNow(-6.1),
        },
        {
          agencyId: meridianAgency.id,
          contactId: cMerInvestor1.id,
          assignedUserId: userMeridianAgent.id,
          source: 'meta_lead_ads',
          campaignUtm: { utm_source: 'meta', utm_campaign: 'bengaluru_villas' },
          status: 'new',
          score: 'hot',
          purpose: 'buy',
          propertyType: 'villa',
          preferredLocationIds: [locWhitefield.id],
          budgetMin: '65000000',
          budgetMax: '140000000',
          bedroomsMin: 4,
          slaDueAt: minsFromNow(13), // Live 13-min SLA countdown!
        },
      ])
      .returning();

    // 15. Deals (Kanban pipeline)
    const [dealAur1, dealAur2, dealAur3] = await db
      .insert(deals)
      .values([
        {
          agencyId: aureliaAgency.id,
          leadId: leadAur1.id,
          propertyId: dubaiProps[1].id,
          buyerTenantContactId: cAurBuyer1.id,
          sellerLandlordContactId: cAurSeller1.id,
          primaryAgentId: userAureliaAgent1.id,
          coBrokerAgentId: userAureliaManager.id,
          pipelineType: 'sale',
          stage: 'mou',
          dealValue: '41800000',
          currency: 'AED',
          grossCommissionAmount: '836000',
          expectedCloseDate: daysFromNow(14),
        },
        {
          agencyId: aureliaAgency.id,
          leadId: leadAur3.id,
          propertyId: dubaiProps[0].id,
          buyerTenantContactId: cAurBuyer2.id,
          sellerLandlordContactId: cAurSeller1.id,
          primaryAgentId: userAureliaAgent2.id,
          pipelineType: 'sale',
          stage: 'closed_won',
          dealValue: '16500000',
          currency: 'AED',
          grossCommissionAmount: '330000',
          expectedCloseDate: daysFromNow(-4),
          closedAt: daysFromNow(-4),
        },
        {
          agencyId: aureliaAgency.id,
          leadId: leadAur2.id,
          propertyId: dubaiProps[3].id,
          buyerTenantContactId: cAurInvestor1.id,
          primaryAgentId: userAureliaAgent2.id,
          pipelineType: 'off_plan',
          stage: 'deposit',
          dealValue: '2890000',
          currency: 'AED',
          grossCommissionAmount: '144500',
          expectedCloseDate: daysFromNow(21),
        },
      ])
      .returning();

    const [dealMer1] = await db
      .insert(deals)
      .values([
        {
          agencyId: meridianAgency.id,
          leadId: leadMer1.id,
          propertyId: indiaProps[0].id,
          buyerTenantContactId: cMerBuyer1.id,
          sellerLandlordContactId: cMerSeller1.id,
          primaryAgentId: userMeridianAdmin.id,
          coBrokerAgentId: userMeridianManager.id,
          pipelineType: 'sale',
          stage: 'noc',
          dealValue: '338000000',
          currency: 'INR',
          grossCommissionAmount: '6760000',
          expectedCloseDate: daysFromNow(10),
        },
      ])
      .returning();

    // 16. Viewings (Today's schedule + completed with GPS check-in)
    await db.insert(viewings).values([
      {
        agencyId: aureliaAgency.id,
        propertyId: dubaiProps[1].id,
        leadId: leadAur1.id,
        contactId: cAurBuyer1.id,
        agentUserId: userAureliaAgent1.id,
        scheduledStart: hoursFromNow(1),
        scheduledEnd: hoursFromNow(2),
        status: 'scheduled',
      },
      {
        agencyId: aureliaAgency.id,
        propertyId: dubaiProps[0].id,
        leadId: leadAur3.id,
        contactId: cAurBuyer2.id,
        agentUserId: userAureliaAgent1.id,
        scheduledStart: hoursFromNow(3),
        scheduledEnd: hoursFromNow(4),
        status: 'scheduled',
      },
      {
        agencyId: aureliaAgency.id,
        propertyId: dubaiProps[2].id,
        leadId: leadAur2.id,
        contactId: cAurInvestor1.id,
        agentUserId: userAureliaAgent2.id,
        scheduledStart: hoursFromNow(-4),
        scheduledEnd: hoursFromNow(-3),
        status: 'completed',
        checkinLat: '25.193200',
        checkinLng: '55.271800',
        checkedInAt: hoursFromNow(-4),
        clientFeedback: 'Impressed by the unobstructed Burj Khalifa sunset orientation; requesting floorplan & service charge sheet.',
        clientRating: 5,
      },
      {
        agencyId: meridianAgency.id,
        propertyId: indiaProps[2].id,
        leadId: leadMer2.id,
        contactId: cMerInvestor1.id,
        agentUserId: userMeridianAgent.id,
        scheduledStart: hoursFromNow(2),
        scheduledEnd: hoursFromNow(3),
        status: 'scheduled',
      },
    ]);

    // 17. Tasks
    await db.insert(tasks).values([
      {
        agencyId: aureliaAgency.id,
        assignedUserId: userAureliaAgent1.id,
        leadId: leadAur1.id,
        dealId: dealAur1.id,
        title: 'Collect signed Form F MOU & 10% manager cheque',
        description: 'Confirm Emirates ID and source-of-funds KYC before DLD Trustee appointment.',
        priority: 'urgent',
        status: 'open',
        dueAt: hoursFromNow(5),
      },
      {
        agencyId: aureliaAgency.id,
        assignedUserId: userAureliaManager.id,
        propertyId: dubaiProps[8].id,
        title: 'Approve pending Downtown loft listing & verify Trakheesi permit',
        priority: 'high',
        status: 'open',
        dueAt: hoursFromNow(-3), // Overdue escalation demo!
      },
      {
        agencyId: meridianAgency.id,
        assignedUserId: userMeridianAdmin.id,
        dealId: dealMer1.id,
        title: 'Obtain Society NOC for Three Sixty West B-4201',
        priority: 'high',
        status: 'in_progress',
        dueAt: daysFromNow(2),
      },
    ]);

    // 18. Communication Logs
    await db.insert(communicationLogs).values([
      {
        agencyId: aureliaAgency.id,
        contactId: cAurBuyer1.id,
        leadId: leadAur1.id,
        userId: userAureliaAgent1.id,
        channel: 'whatsapp',
        direction: 'outbound',
        subject: 'Palm Frond M Private Viewing Confirmation',
        body: 'Good afternoon Alexander — your private chauffeur & site tour for Signature Frond M Villa 48 is confirmed for today. Brochure attached.',
        deliveryStatus: 'read',
      },
      {
        agencyId: aureliaAgency.id,
        contactId: cAurBuyer1.id,
        leadId: leadAur1.id,
        userId: userAureliaAgent1.id,
        channel: 'call',
        direction: 'inbound',
        subject: 'Negotiation Call — Cash Offer AED 41.8M',
        body: 'Client confirmed readiness for 10% escrow deposit upon MOU signature this week.',
        deliveryStatus: 'delivered',
        callDurationSec: 412,
      },
      {
        agencyId: aureliaAgency.id,
        contactId: cAurInvestor1.id,
        leadId: leadAur2.id,
        userId: userAureliaAgent2.id,
        channel: 'email',
        direction: 'outbound',
        subject: 'Creek Horizon Sky Terraces — 60/40 Payment Schedule & ROI Brief',
        body: 'Attached is the Emaar Creek Horizon 2BR allocation sheet projecting 8.4% net rental yield post-handover.',
        deliveryStatus: 'delivered',
      },
      {
        agencyId: meridianAgency.id,
        contactId: cMerBuyer1.id,
        leadId: leadMer1.id,
        userId: userMeridianAdmin.id,
        channel: 'whatsapp',
        direction: 'outbound',
        subject: 'Draft Agreement for Sale — Worli Sea Face',
        body: 'Namaste Siddharth ji, our legal desk has uploaded the vetted draft AFS and MahaRERA title clearance certificate.',
        deliveryStatus: 'read',
      },
    ]);

    // 19. Documents
    await db.insert(documents).values([
      {
        agencyId: aureliaAgency.id,
        contactId: cAurBuyer1.id,
        propertyId: dubaiProps[1].id,
        dealId: dealAur1.id,
        docType: 'mou',
        fileName: 'DLD_Form_F_MOU_AUR-DXB-102.pdf',
        fileUrl: '/docs/DLD_Form_F_MOU_AUR-DXB-102.pdf',
        expiryDate: daysFromNow(30),
        esignProvider: 'docusign',
        esignStatus: 'sent',
      },
      {
        agencyId: aureliaAgency.id,
        contactId: cAurSeller1.id,
        propertyId: dubaiProps[0].id,
        docType: 'title_deed',
        fileName: 'Title_Deed_MarinaGate_PH5401.pdf',
        fileUrl: '/docs/Title_Deed_MarinaGate_PH5401.pdf',
        expiryDate: daysFromNow(365),
        esignProvider: 'docusign',
        esignStatus: 'signed',
      },
      {
        agencyId: meridianAgency.id,
        contactId: cMerBuyer1.id,
        propertyId: indiaProps[0].id,
        dealId: dealMer1.id,
        docType: 'noc',
        fileName: 'Society_NOC_ThreeSixtyWest_B4201.pdf',
        fileUrl: '/docs/Society_NOC_ThreeSixtyWest_B4201.pdf',
        expiryDate: daysFromNow(45),
        esignProvider: 'digio',
        esignStatus: 'viewed',
      },
    ]);

    // 20. Commission Splits & Invoices
    await db.insert(commissionSplits).values([
      {
        agencyId: aureliaAgency.id,
        dealId: dealAur2.id,
        userId: userAureliaAgent2.id,
        recipientName: 'Chloe Bennett',
        roleLabel: 'Primary Agent',
        splitPercent: '55.00',
        amount: '181500.00',
        currency: 'AED',
        status: 'paid',
      },
      {
        agencyId: aureliaAgency.id,
        dealId: dealAur2.id,
        recipientName: 'Aurelia Estates House Share',
        roleLabel: 'Agency House',
        splitPercent: '45.00',
        amount: '148500.00',
        currency: 'AED',
        status: 'paid',
      },
      {
        agencyId: aureliaAgency.id,
        dealId: dealAur1.id,
        userId: userAureliaAgent1.id,
        recipientName: 'Omar Farooq',
        roleLabel: 'Primary Agent',
        splitPercent: '50.00',
        amount: '418000.00',
        currency: 'AED',
        status: 'pending',
      },
      {
        agencyId: meridianAgency.id,
        dealId: dealMer1.id,
        userId: userMeridianAdmin.id,
        recipientName: 'Vikram Deshmukh',
        roleLabel: 'Primary Agent',
        splitPercent: '60.00',
        amount: '4056000.00',
        currency: 'INR',
        status: 'approved',
      },
    ]);

    await db.insert(invoices).values([
      {
        agencyId: aureliaAgency.id,
        dealId: dealAur2.id,
        contactId: cAurBuyer2.id,
        invoiceNumber: 'INV-AUR-2026-014',
        subtotalAmount: '330000.00',
        taxRate: '5.00',
        taxAmount: '16500.00',
        totalAmount: '346500.00',
        amountPaid: '346500.00',
        currency: 'AED',
        status: 'paid',
        dueDate: daysFromNow(-2),
        accountingSyncId: 'ZOHOBOOKS-99812',
      },
      {
        agencyId: aureliaAgency.id,
        dealId: dealAur1.id,
        contactId: cAurBuyer1.id,
        invoiceNumber: 'INV-AUR-2026-015',
        subtotalAmount: '836000.00',
        taxRate: '5.00',
        taxAmount: '41800.00',
        totalAmount: '877800.00',
        amountPaid: '200000.00',
        currency: 'AED',
        status: 'partial',
        dueDate: daysFromNow(14),
      },
      {
        agencyId: meridianAgency.id,
        dealId: dealMer1.id,
        contactId: cMerBuyer1.id,
        invoiceNumber: 'INV-MER-2026-088',
        subtotalAmount: '6760000.00',
        taxRate: '18.00',
        taxAmount: '1216800.00',
        totalAmount: '7976800.00',
        amountPaid: '0.00',
        currency: 'INR',
        status: 'issued',
        dueDate: daysFromNow(12),
        accountingSyncId: 'TALLY-PRIME-4410',
      },
    ]);

    // 21. Tenancies & Maintenance Tickets (including 60-day renewal alert!)
    const [tenAur1] = await db
      .insert(tenancies)
      .values([
        {
          agencyId: aureliaAgency.id,
          propertyId: dubaiProps[4].id,
          tenantContactId: cAurTenant1.id,
          landlordContactId: cAurSeller1.id,
          startDate: daysFromNow(-315),
          endDate: daysFromNow(50), // 60-day renewal alert window!
          annualRent: '240000.00',
          securityDeposit: '24000.00',
          chequesCount: 4,
          currency: 'AED',
          status: 'renewal_due',
        },
      ])
      .returning();

    const [tenMer1] = await db
      .insert(tenancies)
      .values([
        {
          agencyId: meridianAgency.id,
          propertyId: indiaProps[1].id,
          tenantContactId: cMerTenant1.id,
          landlordContactId: cMerSeller1.id,
          startDate: daysFromNow(-290),
          endDate: daysFromNow(75), // 90-day renewal alert window!
          annualRent: '5820000.00',
          securityDeposit: '2910000.00',
          chequesCount: 12,
          currency: 'INR',
          status: 'active',
        },
      ])
      .returning();

    await db.insert(maintenanceTickets).values([
      {
        agencyId: aureliaAgency.id,
        tenancyId: tenAur1.id,
        title: 'Master bedroom VRF chiller thermostat calibration',
        category: 'hvac',
        priority: 'medium',
        status: 'assigned',
        estimatedCost: '1250.00',
      },
      {
        agencyId: meridianAgency.id,
        tenancyId: tenMer1.id,
        title: 'Balcony monsoon weather-strip resealing',
        category: 'structural',
        priority: 'high',
        status: 'open',
        estimatedCost: '28000.00',
      },
    ]);

    // 22. Campaigns & Automation Rules
    await db.insert(campaigns).values([
      {
        agencyId: aureliaAgency.id,
        name: 'Dubai Creek Off-Plan Investor Launch',
        channel: 'meta_ads',
        segmentFilter: 'GCC & European HNI Investors',
        utmCampaign: 'creek_offplan_launch',
        budgetAmount: '45000',
        sentCount: 1840,
        leadsGenerated: 64,
        status: 'active',
      },
      {
        agencyId: aureliaAgency.id,
        name: 'Palm Jumeirah Q4 Private Catalogue Drip',
        channel: 'whatsapp',
        segmentFilter: 'Verified Cash Buyers > AED 15M',
        utmCampaign: 'palm_q4_whatsapp',
        budgetAmount: '8500',
        sentCount: 420,
        leadsGenerated: 19,
        status: 'active',
      },
      {
        agencyId: meridianAgency.id,
        name: 'Worli Sea-Facing Sky Residences Showcase',
        channel: 'email',
        segmentFilter: 'South Mumbai & NRI Families',
        utmCampaign: 'worli_sky_2026',
        budgetAmount: '650000',
        sentCount: 2300,
        leadsGenerated: 41,
        status: 'active',
      },
    ]);

    await db.insert(automationRules).values([
      {
        agencyId: aureliaAgency.id,
        name: '15-Minute Lead SLA Manager Escalation',
        triggerEvent: 'sla_breached',
        conditionJson: { minutesUncontacted: 15, score: 'hot' },
        actionType: 'escalate_manager',
        actionConfig: { notifyRole: 'Sales Manager', channel: 'whatsapp' },
        isActive: true,
        runsCount: 14,
      },
      {
        agencyId: aureliaAgency.id,
        name: 'Round-Robin Marina Website Lead Routing',
        triggerEvent: 'lead_created',
        conditionJson: { source: 'website', area: 'Dubai Marina' },
        actionType: 'round_robin_assign',
        actionConfig: { teamName: 'Waterfront & Marina Desk' },
        isActive: true,
        runsCount: 52,
      },
      {
        agencyId: aureliaAgency.id,
        name: 'RERA Permit 30-Day Renewal Reminder',
        triggerEvent: 'rera_expiring',
        conditionJson: { daysBeforeExpiry: 30 },
        actionType: 'create_task',
        actionConfig: { assignTo: 'Listing / Marketing Executive' },
        isActive: true,
        runsCount: 7,
      },
      {
        agencyId: meridianAgency.id,
        name: 'Auto-Assign Bengaluru Meta Ads Leads',
        triggerEvent: 'lead_created',
        conditionJson: { source: 'meta_lead_ads' },
        actionType: 'round_robin_assign',
        actionConfig: { teamName: 'Bengaluru Estates Desk' },
        isActive: true,
        runsCount: 28,
      },
    ]);

    // 23. Support Tickets & Initial Audit Logs
    await db.insert(supportTickets).values([
      {
        agencyId: aureliaAgency.id,
        subject: 'Request custom SSL certificate verification for aureliaestates.ae',
        priority: 'high',
        status: 'in_progress',
        createdByEmail: 'tariq@aureliaestates.ae',
      },
      {
        agencyId: meridianAgency.id,
        subject: 'Enable automated Razorpay GST invoice webhook sync',
        priority: 'medium',
        status: 'open',
        createdByEmail: 'vikram@meridianrealty.in',
      },
    ]);

    await db.insert(auditLogs).values([
      {
        agencyId: aureliaAgency.id,
        actorUserId: superAdminUser.id,
        action: 'AGENCY_PROVISIONED',
        entityType: 'agency',
        entityId: aureliaAgency.id,
        metadata: { plan: 'Enterprise', reraOfficeNo: 'ORN-29481' },
        ipAddress: '10.0.0.1',
      },
      {
        agencyId: meridianAgency.id,
        actorUserId: superAdminUser.id,
        action: 'AGENCY_PROVISIONED',
        entityType: 'agency',
        entityId: meridianAgency.id,
        metadata: { plan: 'Pro', reraOfficeNo: 'A51900038214' },
        ipAddress: '10.0.0.1',
      },
      {
        agencyId: aureliaAgency.id,
        actorUserId: userAureliaAdmin.id,
        action: 'RBAC_PERMISSIONS_VERIFIED',
        entityType: 'role',
        metadata: { rolesConfigured: 7 },
        ipAddress: '10.0.0.1',
      },
    ]);

    seededDone = true;
    console.log('PropVault multi-tenant PostgreSQL database seeded successfully.');
  })().catch((err) => {
    seedPromise = null;
    throw err;
  });

  return seedPromise;
}
