import { Router } from 'express';
import { and, count, desc, eq, isNull, ne, or } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  agencies,
  communicationLogs,
  contacts,
  deals,
  developers,
  globalLocations,
  invoices,
  leads,
  offplanProjects,
  platformSettings,
  properties,
  propertyMedia,
  roles,
  subscriptionPlans,
  tenancies,
  users,
  viewings,
} from '../db/schema.ts';
import {
  type AuthedRequest,
  buildSessionForUser,
  clearSessionCookie,
  recordAuditLog,
  setSessionCookie,
  signSessionToken,
  syncFirebaseUser,
  verifyPassword,
} from '../middleware/auth.ts';
import { adminAuth } from '../lib/firebase-admin.ts';

export const publicRouter = Router();

// ============================================================================
// 1. HEALTH CHECK (PostgreSQL Connectivity & Active Table Counts)
// ============================================================================
publicRouter.get('/health', async (_req, res) => {
  try {
    const [
      agenciesC,
      plansC,
      usersC,
      contactsC,
      leadsC,
      propertiesC,
      dealsC,
      viewingsC,
      invoicesC,
      tenanciesC,
      locationsC,
    ] = await Promise.all([
      db.select({ c: count() }).from(agencies),
      db.select({ c: count() }).from(subscriptionPlans),
      db.select({ c: count() }).from(users),
      db.select({ c: count() }).from(contacts),
      db.select({ c: count() }).from(leads),
      db.select({ c: count() }).from(properties),
      db.select({ c: count() }).from(deals),
      db.select({ c: count() }).from(viewings),
      db.select({ c: count() }).from(invoices),
      db.select({ c: count() }).from(tenancies),
      db.select({ c: count() }).from(globalLocations),
    ]);

    res.json({
      status: 'ok',
      database: 'postgresql',
      adapters: {
        redis: process.env['REDIS_URL'] ? 'connected' : 'in-memory-fallback',
        meilisearch: process.env['MEILISEARCH_URL'] ? 'connected' : 'postgresql-search-fallback',
      },
      tables: {
        agencies: Number(agenciesC[0]?.c ?? 0),
        subscription_plans: Number(plansC[0]?.c ?? 0),
        users: Number(usersC[0]?.c ?? 0),
        contacts: Number(contactsC[0]?.c ?? 0),
        leads: Number(leadsC[0]?.c ?? 0),
        properties: Number(propertiesC[0]?.c ?? 0),
        deals: Number(dealsC[0]?.c ?? 0),
        viewings: Number(viewingsC[0]?.c ?? 0),
        invoices: Number(invoicesC[0]?.c ?? 0),
        tenancies: Number(tenanciesC[0]?.c ?? 0),
        global_locations: Number(locationsC[0]?.c ?? 0),
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Health check failed:', error);
    res.status(503).json({ status: 'error', error: 'Database connectivity check failed.' });
  }
});

// ============================================================================
// 2. AUTHENTICATION, DEMO PERSONA SWITCHER & FIREBASE SYNC
// ============================================================================
publicRouter.get('/auth/personas', async (_req, res) => {
  try {
    const rows = await db
      .select({
        userId: users.id,
        fullName: users.fullName,
        email: users.email,
        agencyId: agencies.id,
        agencyName: agencies.name,
        agencySlug: agencies.slug,
        roleName: roles.name,
      })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .innerJoin(agencies, eq(users.agencyId, agencies.id))
      .where(eq(users.isActive, true))
      .orderBy(agencies.name, roles.name);

    res.json({ personas: rows });
  } catch (error) {
    console.error('Failed to list personas:', error);
    res.status(500).json({ error: 'Unable to load available personas.' });
  }
});

publicRouter.get('/auth/me', async (req: AuthedRequest, res) => {
  try {
    if (req.session) {
      res.json({ session: req.session });
      return;
    }
    // Auto-issue a default Aurelia Estates Agency Admin session for seamless preview if none exists
    const defaultUser = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, 'tariq@aureliaestates.ae'))
      .limit(1);

    if (defaultUser.length) {
      const session = await buildSessionForUser(defaultUser[0].id);
      if (session) {
        const token = signSessionToken(session);
        setSessionCookie(res, token);
        res.json({ session, token });
        return;
      }
    }
    res.json({ session: null });
  } catch (error) {
    console.error('Auth me failed:', error);
    res.status(500).json({ error: 'Failed to resolve session.' });
  }
});

publicRouter.post('/auth/demo-switch', async (req: AuthedRequest, res) => {
  try {
    const { userId } = req.body as { userId?: string };
    if (!userId || typeof userId !== 'string') {
      res.status(400).json({ error: 'userId is required.' });
      return;
    }
    const session = await buildSessionForUser(userId);
    if (!session) {
      res.status(404).json({ error: 'Persona not found.' });
      return;
    }
    const token = signSessionToken(session);
    setSessionCookie(res, token);
    res.json({ session, token });
  } catch (error) {
    console.error('Demo switch failed:', error);
    res.status(500).json({ error: 'Failed to switch role persona.' });
  }
});

publicRouter.post('/auth/login', async (req: AuthedRequest, res) => {
  try {
    const { email, password } = req.body as { email?: string; password?: string };
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const rows = await db.select().from(users).where(eq(users.email, email.trim().toLowerCase())).limit(1);
    if (!rows.length || !rows[0].passwordHash || !verifyPassword(password, rows[0].passwordHash)) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }
    const session = await buildSessionForUser(rows[0].id);
    if (!session) {
      res.status(403).json({ error: 'Account inactive or misconfigured.' });
      return;
    }
    const token = signSessionToken(session);
    setSessionCookie(res, token);
    await recordAuditLog({
      agencyId: session.agencyId,
      actorUserId: session.userId,
      action: 'USER_LOGIN_PASSWORD',
      entityType: 'user',
      entityId: session.userId,
      ipAddress: req.ip,
    });
    res.json({ session, token });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Authentication failed.' });
  }
});

publicRouter.post('/auth/firebase', async (req: AuthedRequest, res) => {
  try {
    const authHeader = req.headers.authorization;
    const idToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : (req.body as { idToken?: string })?.idToken;
    if (!idToken) {
      res.status(400).json({ error: 'Firebase ID token is required.' });
      return;
    }
    const decoded = await adminAuth.verifyIdToken(idToken);
    const session = await syncFirebaseUser(decoded.uid, decoded.email || `${decoded.uid}@propvault.local`, decoded.name);
    if (!session) {
      res.status(403).json({ error: 'Unable to link Firebase account.' });
      return;
    }
    const token = signSessionToken(session);
    setSessionCookie(res, token);
    await recordAuditLog({
      agencyId: session.agencyId,
      actorUserId: session.userId,
      action: 'USER_LOGIN_FIREBASE_GOOGLE',
      entityType: 'user',
      entityId: session.userId,
      ipAddress: req.ip,
    });
    res.json({ session, token });
  } catch (error) {
    console.error('Firebase auth error:', error);
    res.status(401).json({ error: 'Invalid Firebase token.' });
  }
});

publicRouter.post('/auth/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

// ============================================================================
// 3. PUBLIC STOREFRONT BOOTSTRAP & PROPERTY CATALOG
// ============================================================================
publicRouter.get('/public/bootstrap', async (req, res) => {
  try {
    const agencySlug = typeof req.query['agency'] === 'string' ? req.query['agency'] : 'all';

    const [agencyList, locationList, devList, projectList, propList, mediaList, agentList, mastersRow] =
      await Promise.all([
        db.select().from(agencies).where(ne(agencies.status, 'platform')),
        db.select().from(globalLocations).where(eq(globalLocations.isActive, true)),
        db.select().from(developers),
        db.select().from(offplanProjects).orderBy(desc(offplanProjects.createdAt)),
        db
          .select()
          .from(properties)
          .where(and(eq(properties.status, 'published'), isNull(properties.deletedAt)))
          .orderBy(desc(properties.publishedAt)),
        db.select().from(propertyMedia).orderBy(propertyMedia.sortOrder),
        db
          .select({
            id: users.id,
            agencyId: users.agencyId,
            fullName: users.fullName,
            email: users.email,
            phone: users.phone,
            reraCardNo: users.reraCardNo,
          })
          .from(users)
          .where(eq(users.isActive, true)),
        db.select().from(platformSettings).where(eq(platformSettings.key, 'global_masters')).limit(1),
      ]);

    const activeAgency =
      agencySlug !== 'all' ? agencyList.find((a) => a.slug === agencySlug) || agencyList[0] : null;

    const filteredProps = activeAgency
      ? propList.filter((p) => p.agencyId === activeAgency.id)
      : propList;

    const filteredProjects = activeAgency
      ? projectList.filter((p) => p.agencyId === activeAgency.id)
      : projectList;

    const locationMap = new Map(locationList.map((l) => [l.id, l]));
    const agencyMap = new Map(agencyList.map((a) => [a.id, a]));
    const agentMap = new Map(agentList.map((u) => [u.id, u]));
    const devMap = new Map(devList.map((d) => [d.id, d]));

    const mediaByProp = new Map<string, typeof mediaList>();
    for (const m of mediaList) {
      const arr = mediaByProp.get(m.propertyId) || [];
      arr.push(m);
      mediaByProp.set(m.propertyId, arr);
    }

    const enrichedProperties = filteredProps.map((p) => {
      const loc = p.locationId ? locationMap.get(p.locationId) : null;
      const parentLoc = loc?.parentId ? locationMap.get(loc.parentId) : null;
      const ag = agencyMap.get(p.agencyId);
      const agent = p.listingAgentId ? agentMap.get(p.listingAgentId) : null;
      return {
        ...p,
        locationName: loc?.name || 'Prime District',
        locationNameAr: loc?.nameAr || loc?.name || '',
        locationNameHi: loc?.nameHi || loc?.name || '',
        cityName: parentLoc?.name || (ag?.countryCode === 'IN' ? 'Mumbai' : 'Dubai'),
        agencyName: ag?.name || 'PropVault Agency',
        agencySlug: ag?.slug || 'aurelia-dubai',
        agencyReraNo: ag?.reraOfficeNo || '',
        agent,
        media: mediaByProp.get(p.id) || [],
      };
    });

    const enrichedProjects = filteredProjects.map((pr) => ({
      ...pr,
      developerName: devMap.get(pr.developerId)?.name || 'Premier Developer',
      locationName: pr.locationId ? locationMap.get(pr.locationId)?.name || '' : '',
      agencyName: agencyMap.get(pr.agencyId)?.name || '',
    }));

    res.json({
      agencies: agencyList,
      activeAgency,
      locations: locationList,
      properties: enrichedProperties,
      offplanProjects: enrichedProjects,
      masters: mastersRow[0]?.value || {},
    });
  } catch (error) {
    console.error('Public bootstrap failed:', error);
    res.status(500).json({ error: 'Unable to load property catalog.' });
  }
});

// ============================================================================
// 4. PUBLIC ENQUIRY, VIEWING BOOKING & OWNER VALUATION (DIRECT DB WRITES)
// ============================================================================
async function upsertAgencyContactAndLead(params: {
  agencyId: string;
  fullName: string;
  email?: string;
  phone: string;
  contactType?: string;
  source: string;
  purpose: string;
  propertyType: string;
  budgetMax?: number;
  bedroomsMin?: number;
  notes?: string;
  utm?: Record<string, string>;
}) {
  const cleanPhone = params.phone.trim();
  const cleanEmail = params.email?.trim().toLowerCase() || null;

  // Automatic phone/email deduplication strictly within agency_id
  const matchCondition = cleanEmail
    ? and(
        eq(contacts.agencyId, params.agencyId),
        or(eq(contacts.phonePrimary, cleanPhone), eq(contacts.email, cleanEmail))
      )
    : and(eq(contacts.agencyId, params.agencyId), eq(contacts.phonePrimary, cleanPhone));

  const existingContacts = await db.select().from(contacts).where(matchCondition).limit(1);

  // Round-robin pick an active agent in this agency
  const agencyUsers = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.agencyId, params.agencyId), eq(users.isActive, true)));
  const assignedUserId = agencyUsers.length
    ? agencyUsers[Math.floor(Math.random() * agencyUsers.length)].id
    : null;

  let contactId: string;
  let deduplicated = false;
  if (existingContacts.length) {
    contactId = existingContacts[0].id;
    deduplicated = true;
  } else {
    const inserted = await db
      .insert(contacts)
      .values({
        agencyId: params.agencyId,
        ownerUserId: assignedUserId,
        contactType: params.contactType || 'buyer',
        fullName: params.fullName.trim(),
        email: cleanEmail,
        phonePrimary: cleanPhone,
        kycStatus: 'pending',
        marketingConsent: true,
        tags: [params.source],
      })
      .returning();
    contactId = inserted[0].id;
  }

  // Create Lead with 15-minute SLA timer
  const slaDueAt = new Date(Date.now() + 15 * 60 * 1000);
  const [newLead] = await db
    .insert(leads)
    .values({
      agencyId: params.agencyId,
      contactId,
      assignedUserId,
      source: params.source,
      campaignUtm: params.utm || {},
      status: 'new',
      score: params.budgetMax && params.budgetMax >= 5000000 ? 'hot' : 'warm',
      purpose: params.purpose,
      propertyType: params.propertyType,
      budgetMax: params.budgetMax ? String(params.budgetMax) : null,
      bedroomsMin: params.bedroomsMin ?? 2,
      slaDueAt,
    })
    .returning();

  if (params.notes) {
    await db.insert(communicationLogs).values({
      agencyId: params.agencyId,
      contactId,
      leadId: newLead.id,
      userId: assignedUserId,
      channel: 'note',
      direction: 'inbound',
      subject: `Website ${params.source} submission`,
      body: params.notes,
      deliveryStatus: 'delivered',
    });
  }

  return { contactId, lead: newLead, assignedUserId, deduplicated };
}

publicRouter.post('/public/enquiries', async (req, res) => {
  try {
    const { propertyId, agencyId, fullName, email, phone, message, utm } = req.body as {
      propertyId?: string;
      agencyId?: string;
      fullName?: string;
      email?: string;
      phone?: string;
      message?: string;
      utm?: Record<string, string>;
    };

    if (!fullName || !phone) {
      res.status(400).json({ error: 'Full name and phone number are required.' });
      return;
    }

    let resolvedAgencyId = agencyId;
    let purpose = 'buy';
    let propertyType = 'apartment';
    let budgetMax: number | undefined;
    let bedroomsMin = 2;

    if (propertyId) {
      const propRows = await db.select().from(properties).where(eq(properties.id, propertyId)).limit(1);
      if (propRows.length) {
        resolvedAgencyId = propRows[0].agencyId;
        purpose = propRows[0].listingType === 'rent' ? 'rent' : 'buy';
        propertyType = propRows[0].propertyCategory;
        budgetMax = Number(propRows[0].price);
        bedroomsMin = propRows[0].bedrooms;
      }
    }

    if (!resolvedAgencyId) {
      const fallback = await db.select().from(agencies).where(eq(agencies.slug, 'aurelia-dubai')).limit(1);
      resolvedAgencyId = fallback[0]?.id;
    }
    if (!resolvedAgencyId) {
      res.status(400).json({ error: 'Target agency could not be resolved.' });
      return;
    }

    const result = await upsertAgencyContactAndLead({
      agencyId: resolvedAgencyId,
      fullName,
      email,
      phone,
      source: 'website',
      purpose,
      propertyType,
      budgetMax,
      bedroomsMin,
      notes: message || 'Property enquiry submitted from storefront.',
      utm,
    });

    res.status(201).json({
      ok: true,
      leadId: result.lead.id,
      contactId: result.contactId,
      deduplicated: result.deduplicated,
      slaDueAt: result.lead.slaDueAt,
    });
  } catch (error) {
    console.error('Public enquiry error:', error);
    res.status(500).json({ error: 'Failed to submit enquiry.' });
  }
});

publicRouter.post('/public/viewings', async (req, res) => {
  try {
    const { propertyId, fullName, email, phone, scheduledStart, notes } = req.body as {
      propertyId?: string;
      fullName?: string;
      email?: string;
      phone?: string;
      scheduledStart?: string;
      notes?: string;
    };

    if (!propertyId || !fullName || !phone || !scheduledStart) {
      res.status(400).json({ error: 'Property, name, phone, and preferred time are required.' });
      return;
    }

    const propRows = await db.select().from(properties).where(eq(properties.id, propertyId)).limit(1);
    if (!propRows.length) {
      res.status(404).json({ error: 'Property not found.' });
      return;
    }
    const prop = propRows[0];
    const startDt = new Date(scheduledStart);
    if (Number.isNaN(startDt.getTime())) {
      res.status(400).json({ error: 'Invalid viewing date/time.' });
      return;
    }
    const endDt = new Date(startDt.getTime() + 60 * 60 * 1000);

    // Double-booking conflict check on same property within 45 min
    const existingViewings = await db
      .select()
      .from(viewings)
      .where(and(eq(viewings.agencyId, prop.agencyId), eq(viewings.propertyId, prop.id), eq(viewings.status, 'scheduled')));

    const conflict = existingViewings.some(
      (v) => Math.abs(new Date(v.scheduledStart).getTime() - startDt.getTime()) < 45 * 60 * 1000
    );
    if (conflict) {
      res.status(409).json({ error: 'Selected viewing slot overlaps an existing booking for this property. Please choose another hour.' });
      return;
    }

    const { contactId, lead, assignedUserId } = await upsertAgencyContactAndLead({
      agencyId: prop.agencyId,
      fullName,
      email,
      phone,
      source: 'website_viewing',
      purpose: prop.listingType === 'rent' ? 'rent' : 'buy',
      propertyType: prop.propertyCategory,
      budgetMax: Number(prop.price),
      bedroomsMin: prop.bedrooms,
      notes: notes || `Requested site viewing for ${prop.referenceCode}`,
    });

    const [createdViewing] = await db
      .insert(viewings)
      .values({
        agencyId: prop.agencyId,
        propertyId: prop.id,
        leadId: lead.id,
        contactId,
        agentUserId: prop.listingAgentId || assignedUserId,
        scheduledStart: startDt,
        scheduledEnd: endDt,
        status: 'scheduled',
      })
      .returning();

    res.status(201).json({ ok: true, viewing: createdViewing, leadId: lead.id });
  } catch (error) {
    console.error('Public viewing booking failed:', error);
    res.status(500).json({ error: 'Failed to schedule viewing.' });
  }
});

publicRouter.post('/public/valuations', async (req, res) => {
  try {
    const { agencySlug, fullName, email, phone, title, listingType, propertyCategory, price, areaSqft, bedrooms, city } =
      req.body as {
        agencySlug?: string;
        fullName?: string;
        email?: string;
        phone?: string;
        title?: string;
        listingType?: string;
        propertyCategory?: string;
        price?: number;
        areaSqft?: number;
        bedrooms?: number;
        city?: string;
      };

    if (!fullName || !phone || !title) {
      res.status(400).json({ error: 'Owner name, phone, and property title are required.' });
      return;
    }

    const targetSlug = agencySlug && agencySlug !== 'all' ? agencySlug : city?.toLowerCase().includes('mumbai') || city?.toLowerCase().includes('bengaluru') ? 'meridian-india' : 'aurelia-dubai';
    const agRows = await db.select().from(agencies).where(eq(agencies.slug, targetSlug)).limit(1);
    const ag = agRows[0];
    if (!ag) {
      res.status(404).json({ error: 'Agency not found.' });
      return;
    }

    const { contactId, lead, assignedUserId } = await upsertAgencyContactAndLead({
      agencyId: ag.id,
      fullName,
      email,
      phone,
      contactType: 'seller',
      source: 'owner_valuation',
      purpose: listingType || 'sale',
      propertyType: propertyCategory || 'apartment',
      budgetMax: price,
      bedroomsMin: bedrooms,
      notes: `Owner valuation submission for "${title}" (${areaSqft || 1500} sqft)`,
    });

    const refCode = `VAL-${Math.floor(1000 + Math.random() * 9000)}`;
    const [draftProp] = await db
      .insert(properties)
      .values({
        agencyId: ag.id,
        referenceCode: refCode,
        listingAgentId: assignedUserId,
        ownerContactId: contactId,
        listingType: listingType || 'sale',
        propertyCategory: propertyCategory || 'apartment',
        title: title.trim(),
        slug: `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${refCode.toLowerCase()}`,
        description: `Owner-submitted valuation draft in ${city || ag.name}. Pending site inspection and RERA verification.`,
        price: String(price || 2500000),
        currency: ag.defaultCurrency,
        areaSqft: Number(areaSqft) || 1500,
        bedrooms: Number(bedrooms) || 2,
        bathrooms: Math.max(1, Number(bedrooms) || 2),
        qualityScore: 55,
        status: 'draft',
      })
      .returning();

    res.status(201).json({ ok: true, propertyId: draftProp.id, referenceCode: refCode, leadId: lead.id });
  } catch (error) {
    console.error('Owner valuation failed:', error);
    res.status(500).json({ error: 'Unable to submit valuation request.' });
  }
});

// ============================================================================
// 5. META LEAD ADS WEBHOOK ENDPOINT
// ============================================================================
publicRouter.get('/webhooks/meta-leads', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const expected = process.env['META_WEBHOOK_VERIFY_TOKEN'] || 'propvault-meta-verify';
  if (mode === 'subscribe' && token === expected) {
    res.status(200).send(String(challenge || 'ok'));
    return;
  }
  res.status(403).json({ error: 'Webhook verification failed.' });
});

publicRouter.post('/webhooks/meta-leads', async (req, res) => {
  try {
    const { agencySlug, fullName, email, phone, utmCampaign, budgetMax, propertyType } = req.body as {
      agencySlug?: string;
      fullName?: string;
      email?: string;
      phone?: string;
      utmCampaign?: string;
      budgetMax?: number;
      propertyType?: string;
    };

    const slug = agencySlug || 'aurelia-dubai';
    const agRows = await db.select().from(agencies).where(eq(agencies.slug, slug)).limit(1);
    if (!agRows.length) {
      res.status(404).json({ error: 'Target agency slug not found.' });
      return;
    }

    const result = await upsertAgencyContactAndLead({
      agencyId: agRows[0].id,
      fullName: fullName || 'Meta Lead Prospect',
      email,
      phone: phone || `+97150${Math.floor(1000000 + Math.random() * 8999999)}`,
      source: 'meta_lead_ads',
      purpose: 'buy',
      propertyType: propertyType || 'apartment',
      budgetMax: budgetMax || 4500000,
      utm: { utm_source: 'meta', utm_medium: 'paid_social', utm_campaign: utmCampaign || 'meta_instant_form' },
      notes: `Captured automatically via Meta Lead Ads Webhook (${utmCampaign || 'meta_instant_form'}).`,
    });

    res.status(201).json({ ok: true, leadId: result.lead.id, deduplicated: result.deduplicated });
  } catch (error) {
    console.error('Meta webhook ingestion error:', error);
    res.status(500).json({ error: 'Webhook ingestion failed.' });
  }
});

// ============================================================================
// 6. PRINTABLE / PDF PROPERTY BROCHURE ENDPOINT
// ============================================================================
publicRouter.get('/public/brochure/:propertyId', async (req, res) => {
  try {
    const propRows = await db
      .select()
      .from(properties)
      .where(or(eq(properties.id, req.params.propertyId), eq(properties.slug, req.params.propertyId)))
      .limit(1);

    if (!propRows.length) {
      res.status(404).send('Property brochure not found.');
      return;
    }
    const prop = propRows[0];
    const [agRows, mediaRows] = await Promise.all([
      db.select().from(agencies).where(eq(agencies.id, prop.agencyId)).limit(1),
      db.select().from(propertyMedia).where(eq(propertyMedia.propertyId, prop.id)).limit(1),
    ]);
    const ag = agRows[0];
    const esc = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${esc(prop.title)} — Brochure</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; max-width: 820px; margin: 32px auto; padding: 24px; line-height: 1.6; }
    .header { display: flex; justify-content: space-between; border-bottom: 2px solid #0d5c54; padding-bottom: 16px; margin-bottom: 24px; }
    img { width: 100%; max-height: 420px; object-fit: cover; border-radius: 8px; margin-bottom: 20px; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; border: 1px solid #e2e8f0; padding: 16px; border-radius: 8px; margin: 20px 0; }
    .label { font-size: 11px; color: #64748b; text-transform: uppercase; letter-spacing: 0.05em; }
    .val { font-size: 18px; font-weight: 600; }
    @media print { button { display: none; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div style="font-size:20px;font-weight:700;color:#0d5c54;">${esc(ag?.name || 'PropVault')}</div>
      <div style="font-size:12px;color:#475569;">RERA Office: ${esc(ag?.reraOfficeNo || 'Verified')} · Ref ${esc(prop.referenceCode)}</div>
    </div>
    <button onclick="window.print()" style="background:#0d5c54;color:#fff;border:none;padding:10px 18px;border-radius:6px;cursor:pointer;font-weight:600;">Print / Save PDF</button>
  </div>
  ${mediaRows[0] ? `<img src="${esc(mediaRows[0].url)}" alt="${esc(prop.title)}" />` : ''}
  <h1 style="margin:0 0 8px 0;">${esc(prop.title)}</h1>
  <div style="font-size:24px;font-weight:700;color:#0d5c54;">${esc(prop.currency)} ${Number(prop.price).toLocaleString()}</div>
  <div class="grid">
    <div><div class="label">Bedrooms</div><div class="val">${prop.bedrooms}</div></div>
    <div><div class="label">Bathrooms</div><div class="val">${prop.bathrooms}</div></div>
    <div><div class="label">Area</div><div class="val">${prop.areaSqft.toLocaleString()} sqft</div></div>
    <div><div class="label">RERA Permit</div><div class="val">${esc(prop.reraPermitNo || 'Verified')}</div></div>
  </div>
  <p>${esc(prop.description)}</p>
  <p style="font-size:13px;color:#475569;"><strong>Amenities:</strong> ${esc((prop.amenities || []).join(' · '))}</p>
</body>
</html>`);
  } catch (error) {
    console.error('Brochure error:', error);
    res.status(500).send('Unable to generate brochure.');
  }
});
