import {
  pgTable,
  uuid,
  text,
  integer,
  numeric,
  boolean,
  timestamp,
  jsonb,
  unique,
  foreignKey,
  index,
} from 'drizzle-orm/pg-core';

// ============================================================================
// 1. SUBSCRIPTION PLANS (Global Platform Table)
// ============================================================================
export const subscriptionPlans = pgTable('subscription_plans', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  billingCycle: text('billing_cycle').notNull().default('monthly'), // monthly | annual
  priceAmount: numeric('price_amount', { precision: 12, scale: 2 }).notNull(),
  currency: text('currency').notNull().default('USD'),
  pricingModel: text('pricing_model').notNull().default('per_agency'), // per_agency | per_user
  maxUsers: integer('max_users').notNull().default(10),
  maxListings: integer('max_listings').notNull().default(200),
  maxStorageGb: integer('max_storage_gb').notNull().default(25),
  monthlyWhatsappCredits: integer('monthly_whatsapp_credits').notNull().default(2500),
  features: jsonb('features').$type<Record<string, boolean>>().notNull().default({}),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ============================================================================
// 2. AGENCIES (Tenants)
// ============================================================================
export const agencies = pgTable('agencies', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  customDomain: text('custom_domain'),
  logoUrl: text('logo_url'),
  countryCode: text('country_code').notNull().default('AE'),
  defaultCurrency: text('default_currency').notNull().default('AED'),
  timezone: text('timezone').notNull().default('Asia/Dubai'),
  taxRegistrationNo: text('tax_registration_no'),
  reraOfficeNo: text('rera_office_no'),
  status: text('status').notNull().default('active'), // active | trial | suspended | platform
  trialEndsAt: timestamp('trial_ends_at'),
  settings: jsonb('settings').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ============================================================================
// 3. AGENCY SUBSCRIPTIONS
// ============================================================================
export const agencySubscriptions = pgTable(
  'agency_subscriptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agencyId: uuid('agency_id')
      .notNull()
      .references(() => agencies.id, { onDelete: 'cascade' }),
    planId: uuid('plan_id')
      .notNull()
      .references(() => subscriptionPlans.id),
    status: text('status').notNull().default('active'), // active | past_due | trialing | cancelled
    gateway: text('gateway').notNull().default('stripe'), // stripe | razorpay | manual
    gatewaySubscriptionId: text('gateway_subscription_id'),
    currentPeriodStart: timestamp('current_period_start').defaultNow().notNull(),
    currentPeriodEnd: timestamp('current_period_end').notNull(),
    addonUsers: integer('addon_users').notNull().default(0),
    addonStorageGb: integer('addon_storage_gb').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    unique('agency_subscriptions_agency_id_id_uq').on(t.agencyId, t.id),
    index('agency_subscriptions_agency_idx').on(t.agencyId),
  ]
);

// ============================================================================
// 4. GLOBAL LOCATIONS (Hierarchical Master)
// ============================================================================
export const globalLocations = pgTable(
  'global_locations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    parentId: uuid('parent_id'),
    level: text('level').notNull(), // country | city | area | community | building
    name: text('name').notNull(),
    nameAr: text('name_ar'),
    nameHi: text('name_hi'),
    latitude: numeric('latitude', { precision: 10, scale: 6 }),
    longitude: numeric('longitude', { precision: 10, scale: 6 }),
    isActive: boolean('is_active').notNull().default(true),
  },
  (t) => [index('global_locations_parent_idx').on(t.parentId)]
);

// ============================================================================
// 5. ROLES (RBAC Templates & Scopes: own | team | all)
// ============================================================================
export const roles = pgTable(
  'roles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agencyId: uuid('agency_id')
      .notNull()
      .references(() => agencies.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    isSystemTemplate: boolean('is_system_template').notNull().default(false),
    permissions: jsonb('permissions').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    unique('roles_agency_id_id_uq').on(t.agencyId, t.id),
    index('roles_agency_idx').on(t.agencyId),
  ]
);

// ============================================================================
// 6. TEAMS
// ============================================================================
export const teams = pgTable(
  'teams',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agencyId: uuid('agency_id')
      .notNull()
      .references(() => agencies.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    branchName: text('branch_name').notNull().default('Headquarters'),
    leadUserId: uuid('lead_user_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    unique('teams_agency_id_id_uq').on(t.agencyId, t.id),
    index('teams_agency_idx').on(t.agencyId),
  ]
);

// ============================================================================
// 7. USERS
// ============================================================================
export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agencyId: uuid('agency_id')
      .notNull()
      .references(() => agencies.id, { onDelete: 'cascade' }),
    roleId: uuid('role_id').notNull(),
    teamId: uuid('team_id'),
    firebaseUid: text('firebase_uid').unique(),
    fullName: text('full_name').notNull(),
    email: text('email').notNull().unique(),
    phone: text('phone'),
    passwordHash: text('password_hash'),
    twoFactorEnabled: boolean('two_factor_enabled').notNull().default(false),
    reraCardNo: text('rera_card_no'),
    reraExpiryDate: timestamp('rera_expiry_date'),
    monthlyRevenueTarget: numeric('monthly_revenue_target', { precision: 14, scale: 2 }).default('0'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    unique('users_agency_id_id_uq').on(t.agencyId, t.id),
    foreignKey({
      columns: [t.agencyId, t.roleId],
      foreignColumns: [roles.agencyId, roles.id],
      name: 'users_agency_role_fk',
    }),
    foreignKey({
      columns: [t.agencyId, t.teamId],
      foreignColumns: [teams.agencyId, teams.id],
      name: 'users_agency_team_fk',
    }),
    index('users_agency_idx').on(t.agencyId),
  ]
);

// ============================================================================
// 8. AUDIT LOGS
// ============================================================================
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agencyId: uuid('agency_id')
      .notNull()
      .references(() => agencies.id, { onDelete: 'cascade' }),
    actorUserId: uuid('actor_user_id'),
    impersonatedBySuperAdminId: uuid('impersonated_by_super_admin_id'),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    ipAddress: text('ip_address'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    unique('audit_logs_agency_id_id_uq').on(t.agencyId, t.id),
    index('audit_logs_agency_idx').on(t.agencyId),
  ]
);

// ============================================================================
// 9. CONTACTS
// ============================================================================
export const contacts = pgTable(
  'contacts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agencyId: uuid('agency_id')
      .notNull()
      .references(() => agencies.id, { onDelete: 'cascade' }),
    ownerUserId: uuid('owner_user_id'),
    contactType: text('contact_type').notNull().default('buyer'), // buyer | tenant | seller | landlord | investor | developer | partner
    fullName: text('full_name').notNull(),
    email: text('email'),
    phonePrimary: text('phone_primary').notNull(),
    phoneSecondary: text('phone_secondary'),
    nationality: text('nationality'),
    preferredLanguage: text('preferred_language').notNull().default('en'),
    kycStatus: text('kyc_status').notNull().default('pending'), // pending | submitted | verified | rejected
    marketingConsent: boolean('marketing_consent').notNull().default(true),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    customFields: jsonb('custom_fields').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    unique('contacts_agency_id_id_uq').on(t.agencyId, t.id),
    foreignKey({
      columns: [t.agencyId, t.ownerUserId],
      foreignColumns: [users.agencyId, users.id],
      name: 'contacts_agency_owner_fk',
    }),
    index('contacts_agency_phone_idx').on(t.agencyId, t.phonePrimary),
  ]
);

// ============================================================================
// 10. LEADS
// ============================================================================
export const leads = pgTable(
  'leads',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agencyId: uuid('agency_id')
      .notNull()
      .references(() => agencies.id, { onDelete: 'cascade' }),
    contactId: uuid('contact_id').notNull(),
    assignedUserId: uuid('assigned_user_id'),
    source: text('source').notNull().default('website'),
    campaignUtm: jsonb('campaign_utm').$type<Record<string, string>>().notNull().default({}),
    status: text('status').notNull().default('new'), // new | contacted | qualified | viewing | negotiation | won | lost
    score: text('score').notNull().default('warm'), // hot | warm | cold
    lostReason: text('lost_reason'),
    purpose: text('purpose').notNull().default('buy'), // buy | rent | invest
    propertyType: text('property_type').notNull().default('apartment'),
    preferredLocationIds: jsonb('preferred_location_ids').$type<string[]>().notNull().default([]),
    budgetMin: numeric('budget_min', { precision: 14, scale: 2 }),
    budgetMax: numeric('budget_max', { precision: 14, scale: 2 }),
    bedroomsMin: integer('bedrooms_min').default(1),
    moveInDate: timestamp('move_in_date'),
    slaDueAt: timestamp('sla_due_at'),
    firstContactedAt: timestamp('first_contacted_at'),
    customFields: jsonb('custom_fields').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    unique('leads_agency_id_id_uq').on(t.agencyId, t.id),
    foreignKey({
      columns: [t.agencyId, t.contactId],
      foreignColumns: [contacts.agencyId, contacts.id],
      name: 'leads_agency_contact_fk',
    }),
    foreignKey({
      columns: [t.agencyId, t.assignedUserId],
      foreignColumns: [users.agencyId, users.id],
      name: 'leads_agency_assigned_fk',
    }),
    index('leads_agency_status_idx').on(t.agencyId, t.status),
  ]
);

// ============================================================================
// 11. DEVELOPERS & OFF-PLAN PROJECTS
// ============================================================================
export const developers = pgTable(
  'developers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agencyId: uuid('agency_id')
      .notNull()
      .references(() => agencies.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    countryCode: text('country_code').notNull().default('AE'),
    website: text('website'),
    contactEmail: text('contact_email'),
    logoUrl: text('logo_url'),
    description: text('description'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    unique('developers_agency_id_id_uq').on(t.agencyId, t.id),
    index('developers_agency_idx').on(t.agencyId),
  ]
);

export const offplanProjects = pgTable(
  'offplan_projects',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agencyId: uuid('agency_id')
      .notNull()
      .references(() => agencies.id, { onDelete: 'cascade' }),
    developerId: uuid('developer_id').notNull(),
    locationId: uuid('location_id').references(() => globalLocations.id),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    startingPrice: numeric('starting_price', { precision: 14, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('AED'),
    handoverDate: text('handover_date').notNull(),
    paymentPlanSummary: text('payment_plan_summary').notNull().default('60/40 Handover Plan'),
    paymentMilestones: jsonb('payment_milestones')
      .$type<Array<{ stage: string; percent: number; timing: string }>>()
      .notNull()
      .default([]),
    brochureUrl: text('brochure_url'),
    imageUrl: text('image_url'),
    totalUnits: integer('total_units').notNull().default(120),
    availableUnits: integer('available_units').notNull().default(34),
    expectedRoiPct: numeric('expected_roi_pct', { precision: 5, scale: 2 }).default('7.8'),
    status: text('status').notNull().default('selling'), // upcoming | selling | sold_out | completed
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    unique('offplan_projects_agency_id_id_uq').on(t.agencyId, t.id),
    foreignKey({
      columns: [t.agencyId, t.developerId],
      foreignColumns: [developers.agencyId, developers.id],
      name: 'offplan_projects_agency_dev_fk',
    }),
    index('offplan_projects_agency_idx').on(t.agencyId),
  ]
);

// ============================================================================
// 12. PROPERTIES
// ============================================================================
export const properties = pgTable(
  'properties',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agencyId: uuid('agency_id')
      .notNull()
      .references(() => agencies.id, { onDelete: 'cascade' }),
    referenceCode: text('reference_code').notNull(),
    listingAgentId: uuid('listing_agent_id'),
    ownerContactId: uuid('owner_contact_id'),
    offplanProjectId: uuid('offplan_project_id'),
    locationId: uuid('location_id').references(() => globalLocations.id),
    listingType: text('listing_type').notNull().default('sale'), // sale | rent | commercial | holiday_home | off_plan
    propertyCategory: text('property_category').notNull().default('apartment'), // apartment | villa | penthouse | townhouse | office | retail
    title: text('title').notNull(),
    slug: text('slug').notNull(),
    description: text('description').notNull(),
    price: numeric('price', { precision: 14, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('AED'),
    rentFrequency: text('rent_frequency'), // yearly | monthly | weekly | daily
    areaSqft: integer('area_sqft').notNull().default(1200),
    bedrooms: integer('bedrooms').notNull().default(2),
    bathrooms: integer('bathrooms').notNull().default(2),
    parkingSpaces: integer('parking_spaces').notNull().default(1),
    furnishing: text('furnishing').notNull().default('furnished'), // furnished | semi_furnished | unfurnished
    unitNumber: text('unit_number'),
    floorNumber: text('floor_number'),
    latitude: numeric('latitude', { precision: 10, scale: 6 }),
    longitude: numeric('longitude', { precision: 10, scale: 6 }),
    amenities: jsonb('amenities').$type<string[]>().notNull().default([]),
    reraPermitNo: text('rera_permit_no'),
    reraPermitExpiry: timestamp('rera_permit_expiry'),
    qualityScore: integer('quality_score').notNull().default(85),
    status: text('status').notNull().default('published'), // draft | pending_approval | published | under_offer | sold | rented | archived
    publishedAt: timestamp('published_at'),
    deletedAt: timestamp('deleted_at'),
    customFields: jsonb('custom_fields').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    unique('properties_agency_id_id_uq').on(t.agencyId, t.id),
    foreignKey({
      columns: [t.agencyId, t.listingAgentId],
      foreignColumns: [users.agencyId, users.id],
      name: 'properties_agency_agent_fk',
    }),
    foreignKey({
      columns: [t.agencyId, t.ownerContactId],
      foreignColumns: [contacts.agencyId, contacts.id],
      name: 'properties_agency_owner_fk',
    }),
    foreignKey({
      columns: [t.agencyId, t.offplanProjectId],
      foreignColumns: [offplanProjects.agencyId, offplanProjects.id],
      name: 'properties_agency_offplan_fk',
    }),
    index('properties_agency_status_idx').on(t.agencyId, t.status),
  ]
);

// ============================================================================
// 13. PROPERTY MEDIA & PORTAL SYNCS
// ============================================================================
export const propertyMedia = pgTable(
  'property_media',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agencyId: uuid('agency_id')
      .notNull()
      .references(() => agencies.id, { onDelete: 'cascade' }),
    propertyId: uuid('property_id').notNull(),
    mediaType: text('media_type').notNull().default('photo'), // photo | floorplan | tour_360 | video
    url: text('url').notNull(),
    caption: text('caption'),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [
    unique('property_media_agency_id_id_uq').on(t.agencyId, t.id),
    foreignKey({
      columns: [t.agencyId, t.propertyId],
      foreignColumns: [properties.agencyId, properties.id],
      name: 'property_media_agency_prop_fk',
    }),
    index('property_media_prop_idx').on(t.propertyId),
  ]
);

export const propertyPortalSyncs = pgTable(
  'property_portal_syncs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agencyId: uuid('agency_id')
      .notNull()
      .references(() => agencies.id, { onDelete: 'cascade' }),
    propertyId: uuid('property_id').notNull(),
    portalName: text('portal_name').notNull(), // bayut | property_finder | dubizzle | 99acres | magicbricks | housing
    isEnabled: boolean('is_enabled').notNull().default(false),
    syncStatus: text('sync_status').notNull().default('pending'), // synced | pending | error | disabled
    externalListingId: text('external_listing_id'),
    lastSyncedAt: timestamp('last_synced_at'),
    errorMessage: text('error_message'),
  },
  (t) => [
    unique('property_portal_syncs_agency_id_id_uq').on(t.agencyId, t.id),
    foreignKey({
      columns: [t.agencyId, t.propertyId],
      foreignColumns: [properties.agencyId, properties.id],
      name: 'property_portal_syncs_agency_prop_fk',
    }),
    index('property_portal_syncs_agency_idx').on(t.agencyId),
  ]
);

// ============================================================================
// 14. DEALS
// ============================================================================
export const deals = pgTable(
  'deals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agencyId: uuid('agency_id')
      .notNull()
      .references(() => agencies.id, { onDelete: 'cascade' }),
    leadId: uuid('lead_id'),
    propertyId: uuid('property_id'),
    buyerTenantContactId: uuid('buyer_tenant_contact_id'),
    sellerLandlordContactId: uuid('seller_landlord_contact_id'),
    primaryAgentId: uuid('primary_agent_id'),
    coBrokerAgentId: uuid('co_broker_agent_id'),
    externalCoBrokerName: text('external_co_broker_name'),
    pipelineType: text('pipeline_type').notNull().default('sale'), // sale | rent | off_plan
    stage: text('stage').notNull().default('offer'), // offer | deposit | mou | noc | transfer | closed_won | closed_lost
    dealValue: numeric('deal_value', { precision: 14, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('AED'),
    grossCommissionAmount: numeric('gross_commission_amount', { precision: 14, scale: 2 }).notNull(),
    expectedCloseDate: timestamp('expected_close_date'),
    closedAt: timestamp('closed_at'),
    customFields: jsonb('custom_fields').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    unique('deals_agency_id_id_uq').on(t.agencyId, t.id),
    foreignKey({
      columns: [t.agencyId, t.leadId],
      foreignColumns: [leads.agencyId, leads.id],
      name: 'deals_agency_lead_fk',
    }),
    foreignKey({
      columns: [t.agencyId, t.propertyId],
      foreignColumns: [properties.agencyId, properties.id],
      name: 'deals_agency_prop_fk',
    }),
    foreignKey({
      columns: [t.agencyId, t.buyerTenantContactId],
      foreignColumns: [contacts.agencyId, contacts.id],
      name: 'deals_agency_buyer_fk',
    }),
    foreignKey({
      columns: [t.agencyId, t.sellerLandlordContactId],
      foreignColumns: [contacts.agencyId, contacts.id],
      name: 'deals_agency_seller_fk',
    }),
    foreignKey({
      columns: [t.agencyId, t.primaryAgentId],
      foreignColumns: [users.agencyId, users.id],
      name: 'deals_agency_primary_agent_fk',
    }),
    index('deals_agency_stage_idx').on(t.agencyId, t.stage),
  ]
);

// ============================================================================
// 15. VIEWINGS
// ============================================================================
export const viewings = pgTable(
  'viewings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agencyId: uuid('agency_id')
      .notNull()
      .references(() => agencies.id, { onDelete: 'cascade' }),
    propertyId: uuid('property_id').notNull(),
    leadId: uuid('lead_id'),
    contactId: uuid('contact_id'),
    agentUserId: uuid('agent_user_id'),
    scheduledStart: timestamp('scheduled_start').notNull(),
    scheduledEnd: timestamp('scheduled_end').notNull(),
    status: text('status').notNull().default('scheduled'), // scheduled | checked_in | completed | cancelled | no_show
    checkinLat: numeric('checkin_lat', { precision: 10, scale: 6 }),
    checkinLng: numeric('checkin_lng', { precision: 10, scale: 6 }),
    checkedInAt: timestamp('checked_in_at'),
    clientFeedback: text('client_feedback'),
    clientRating: integer('client_rating'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    unique('viewings_agency_id_id_uq').on(t.agencyId, t.id),
    foreignKey({
      columns: [t.agencyId, t.propertyId],
      foreignColumns: [properties.agencyId, properties.id],
      name: 'viewings_agency_prop_fk',
    }),
    foreignKey({
      columns: [t.agencyId, t.leadId],
      foreignColumns: [leads.agencyId, leads.id],
      name: 'viewings_agency_lead_fk',
    }),
    foreignKey({
      columns: [t.agencyId, t.contactId],
      foreignColumns: [contacts.agencyId, contacts.id],
      name: 'viewings_agency_contact_fk',
    }),
    foreignKey({
      columns: [t.agencyId, t.agentUserId],
      foreignColumns: [users.agencyId, users.id],
      name: 'viewings_agency_agent_fk',
    }),
    index('viewings_agency_start_idx').on(t.agencyId, t.scheduledStart),
  ]
);

// ============================================================================
// 16. TASKS
// ============================================================================
export const tasks = pgTable(
  'tasks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agencyId: uuid('agency_id')
      .notNull()
      .references(() => agencies.id, { onDelete: 'cascade' }),
    assignedUserId: uuid('assigned_user_id'),
    leadId: uuid('lead_id'),
    dealId: uuid('deal_id'),
    propertyId: uuid('property_id'),
    title: text('title').notNull(),
    description: text('description'),
    priority: text('priority').notNull().default('medium'), // low | medium | high | urgent
    status: text('status').notNull().default('open'), // open | in_progress | completed | escalated
    dueAt: timestamp('due_at').notNull(),
    completedAt: timestamp('completed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    unique('tasks_agency_id_id_uq').on(t.agencyId, t.id),
    foreignKey({
      columns: [t.agencyId, t.assignedUserId],
      foreignColumns: [users.agencyId, users.id],
      name: 'tasks_agency_user_fk',
    }),
    foreignKey({
      columns: [t.agencyId, t.leadId],
      foreignColumns: [leads.agencyId, leads.id],
      name: 'tasks_agency_lead_fk',
    }),
    foreignKey({
      columns: [t.agencyId, t.dealId],
      foreignColumns: [deals.agencyId, deals.id],
      name: 'tasks_agency_deal_fk',
    }),
    foreignKey({
      columns: [t.agencyId, t.propertyId],
      foreignColumns: [properties.agencyId, properties.id],
      name: 'tasks_agency_prop_fk',
    }),
    index('tasks_agency_due_idx').on(t.agencyId, t.dueAt),
  ]
);

// ============================================================================
// 17. COMMUNICATION LOGS
// ============================================================================
export const communicationLogs = pgTable(
  'communication_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agencyId: uuid('agency_id')
      .notNull()
      .references(() => agencies.id, { onDelete: 'cascade' }),
    contactId: uuid('contact_id'),
    leadId: uuid('lead_id'),
    userId: uuid('user_id'),
    channel: text('channel').notNull().default('whatsapp'), // whatsapp | email | sms | call | note
    direction: text('direction').notNull().default('outbound'), // inbound | outbound | internal
    subject: text('subject'),
    body: text('body').notNull(),
    deliveryStatus: text('delivery_status').notNull().default('delivered'), // queued | sent | delivered | read | failed
    callDurationSec: integer('call_duration_sec'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    unique('communication_logs_agency_id_id_uq').on(t.agencyId, t.id),
    foreignKey({
      columns: [t.agencyId, t.contactId],
      foreignColumns: [contacts.agencyId, contacts.id],
      name: 'comm_logs_agency_contact_fk',
    }),
    foreignKey({
      columns: [t.agencyId, t.leadId],
      foreignColumns: [leads.agencyId, leads.id],
      name: 'comm_logs_agency_lead_fk',
    }),
    foreignKey({
      columns: [t.agencyId, t.userId],
      foreignColumns: [users.agencyId, users.id],
      name: 'comm_logs_agency_user_fk',
    }),
    index('comm_logs_agency_idx').on(t.agencyId),
  ]
);

// ============================================================================
// 18. DOCUMENTS
// ============================================================================
export const documents = pgTable(
  'documents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agencyId: uuid('agency_id')
      .notNull()
      .references(() => agencies.id, { onDelete: 'cascade' }),
    contactId: uuid('contact_id'),
    propertyId: uuid('property_id'),
    dealId: uuid('deal_id'),
    docType: text('doc_type').notNull().default('mou'), // kyc | title_deed | mou | tenancy_contract | rera_form_a | noc
    fileName: text('file_name').notNull(),
    fileUrl: text('file_url').notNull(),
    expiryDate: timestamp('expiry_date'),
    esignProvider: text('esign_provider').default('docusign'),
    esignStatus: text('esign_status').notNull().default('draft'), // draft | sent | viewed | signed | expired
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    unique('documents_agency_id_id_uq').on(t.agencyId, t.id),
    foreignKey({
      columns: [t.agencyId, t.contactId],
      foreignColumns: [contacts.agencyId, contacts.id],
      name: 'documents_agency_contact_fk',
    }),
    foreignKey({
      columns: [t.agencyId, t.propertyId],
      foreignColumns: [properties.agencyId, properties.id],
      name: 'documents_agency_prop_fk',
    }),
    foreignKey({
      columns: [t.agencyId, t.dealId],
      foreignColumns: [deals.agencyId, deals.id],
      name: 'documents_agency_deal_fk',
    }),
    index('documents_agency_idx').on(t.agencyId),
  ]
);

// ============================================================================
// 19. COMMISSION SPLITS & INVOICES
// ============================================================================
export const commissionSplits = pgTable(
  'commission_splits',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agencyId: uuid('agency_id')
      .notNull()
      .references(() => agencies.id, { onDelete: 'cascade' }),
    dealId: uuid('deal_id').notNull(),
    userId: uuid('user_id'),
    recipientName: text('recipient_name').notNull(),
    roleLabel: text('role_label').notNull().default('Primary Agent'), // Primary Agent | Co-Broker | Agency House | Referral
    splitPercent: numeric('split_percent', { precision: 5, scale: 2 }).notNull(),
    amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('AED'),
    status: text('status').notNull().default('approved'), // pending | approved | paid
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    unique('commission_splits_agency_id_id_uq').on(t.agencyId, t.id),
    foreignKey({
      columns: [t.agencyId, t.dealId],
      foreignColumns: [deals.agencyId, deals.id],
      name: 'commission_splits_agency_deal_fk',
    }),
    foreignKey({
      columns: [t.agencyId, t.userId],
      foreignColumns: [users.agencyId, users.id],
      name: 'commission_splits_agency_user_fk',
    }),
    index('commission_splits_agency_idx').on(t.agencyId),
  ]
);

export const invoices = pgTable(
  'invoices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agencyId: uuid('agency_id')
      .notNull()
      .references(() => agencies.id, { onDelete: 'cascade' }),
    dealId: uuid('deal_id'),
    contactId: uuid('contact_id'),
    invoiceNumber: text('invoice_number').notNull(),
    subtotalAmount: numeric('subtotal_amount', { precision: 14, scale: 2 }).notNull(),
    taxRate: numeric('tax_rate', { precision: 5, scale: 2 }).notNull().default('5.00'), // VAT 5% or GST 18%
    taxAmount: numeric('tax_amount', { precision: 14, scale: 2 }).notNull(),
    totalAmount: numeric('total_amount', { precision: 14, scale: 2 }).notNull(),
    amountPaid: numeric('amount_paid', { precision: 14, scale: 2 }).notNull().default('0'),
    currency: text('currency').notNull().default('AED'),
    status: text('status').notNull().default('issued'), // draft | issued | partial | paid | overdue
    dueDate: timestamp('due_date'),
    accountingSyncId: text('accounting_sync_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    unique('invoices_agency_id_id_uq').on(t.agencyId, t.id),
    foreignKey({
      columns: [t.agencyId, t.dealId],
      foreignColumns: [deals.agencyId, deals.id],
      name: 'invoices_agency_deal_fk',
    }),
    foreignKey({
      columns: [t.agencyId, t.contactId],
      foreignColumns: [contacts.agencyId, contacts.id],
      name: 'invoices_agency_contact_fk',
    }),
    index('invoices_agency_idx').on(t.agencyId),
  ]
);

// ============================================================================
// 20. TENANCIES & RENTAL MANAGEMENT
// ============================================================================
export const tenancies = pgTable(
  'tenancies',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agencyId: uuid('agency_id')
      .notNull()
      .references(() => agencies.id, { onDelete: 'cascade' }),
    propertyId: uuid('property_id').notNull(),
    tenantContactId: uuid('tenant_contact_id').notNull(),
    landlordContactId: uuid('landlord_contact_id').notNull(),
    startDate: timestamp('start_date').notNull(),
    endDate: timestamp('end_date').notNull(),
    annualRent: numeric('annual_rent', { precision: 14, scale: 2 }).notNull(),
    securityDeposit: numeric('security_deposit', { precision: 14, scale: 2 }).notNull(),
    chequesCount: integer('cheques_count').notNull().default(4),
    currency: text('currency').notNull().default('AED'),
    status: text('status').notNull().default('active'), // active | renewal_due | renewed | vacated
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    unique('tenancies_agency_id_id_uq').on(t.agencyId, t.id),
    foreignKey({
      columns: [t.agencyId, t.propertyId],
      foreignColumns: [properties.agencyId, properties.id],
      name: 'tenancies_agency_prop_fk',
    }),
    foreignKey({
      columns: [t.agencyId, t.tenantContactId],
      foreignColumns: [contacts.agencyId, contacts.id],
      name: 'tenancies_agency_tenant_fk',
    }),
    foreignKey({
      columns: [t.agencyId, t.landlordContactId],
      foreignColumns: [contacts.agencyId, contacts.id],
      name: 'tenancies_agency_landlord_fk',
    }),
    index('tenancies_agency_idx').on(t.agencyId),
  ]
);

// ============================================================================
// 21–24. AUTOMATION RULES, CAMPAIGNS, MAINTENANCE TICKETS, SUPPORT TICKETS
// ============================================================================
export const automationRules = pgTable(
  'automation_rules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agencyId: uuid('agency_id')
      .notNull()
      .references(() => agencies.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    triggerEvent: text('trigger_event').notNull(), // lead_created | sla_breached | deal_stage_changed | rera_expiring | tenancy_renewal_90d
    conditionJson: jsonb('condition_json').$type<Record<string, unknown>>().notNull().default({}),
    actionType: text('action_type').notNull(), // round_robin_assign | create_task | send_whatsapp | escalate_manager
    actionConfig: jsonb('action_config').$type<Record<string, unknown>>().notNull().default({}),
    isActive: boolean('is_active').notNull().default(true),
    runsCount: integer('runs_count').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    unique('automation_rules_agency_id_id_uq').on(t.agencyId, t.id),
    index('automation_rules_agency_idx').on(t.agencyId),
  ]
);

export const campaigns = pgTable(
  'campaigns',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agencyId: uuid('agency_id')
      .notNull()
      .references(() => agencies.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    channel: text('channel').notNull().default('whatsapp'), // whatsapp | email | meta_ads | sms
    segmentFilter: text('segment_filter').notNull().default('All Active Buyers'),
    utmCampaign: text('utm_campaign').notNull(),
    budgetAmount: numeric('budget_amount', { precision: 12, scale: 2 }).default('0'),
    sentCount: integer('sent_count').notNull().default(0),
    leadsGenerated: integer('leads_generated').notNull().default(0),
    status: text('status').notNull().default('active'), // draft | active | paused | completed
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    unique('campaigns_agency_id_id_uq').on(t.agencyId, t.id),
    index('campaigns_agency_idx').on(t.agencyId),
  ]
);

export const maintenanceTickets = pgTable(
  'maintenance_tickets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agencyId: uuid('agency_id')
      .notNull()
      .references(() => agencies.id, { onDelete: 'cascade' }),
    tenancyId: uuid('tenancy_id').notNull(),
    title: text('title').notNull(),
    category: text('category').notNull().default('hvac'), // hvac | plumbing | electrical | structural
    priority: text('priority').notNull().default('medium'),
    status: text('status').notNull().default('open'), // open | assigned | resolved
    estimatedCost: numeric('estimated_cost', { precision: 12, scale: 2 }).default('0'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    unique('maintenance_tickets_agency_id_id_uq').on(t.agencyId, t.id),
    foreignKey({
      columns: [t.agencyId, t.tenancyId],
      foreignColumns: [tenancies.agencyId, tenancies.id],
      name: 'maintenance_tickets_agency_tenancy_fk',
    }),
    index('maintenance_tickets_agency_idx').on(t.agencyId),
  ]
);

export const supportTickets = pgTable(
  'support_tickets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agencyId: uuid('agency_id')
      .notNull()
      .references(() => agencies.id, { onDelete: 'cascade' }),
    subject: text('subject').notNull(),
    priority: text('priority').notNull().default('medium'),
    status: text('status').notNull().default('open'), // open | in_progress | resolved
    createdByEmail: text('created_by_email').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('support_tickets_agency_idx').on(t.agencyId)]
);

export const platformSettings = pgTable('platform_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').$type<Record<string, unknown>>().notNull().default({}),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});
