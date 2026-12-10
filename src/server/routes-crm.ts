import { Router } from 'express';
import { and, desc, eq, isNull, or } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  agencies,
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
  properties,
  propertyMedia,
  propertyPortalSyncs,
  roles,
  tasks,
  teams,
  tenancies,
  users,
  viewings,
} from '../db/schema.ts';
import {
  type AuthedRequest,
  recordAuditLog,
  requireAuth,
  requirePermission,
} from '../middleware/auth.ts';

export const crmRouter = Router();
crmRouter.use(requireAuth);

function computeQualityScore(input: {
  title?: string;
  description?: string;
  reraPermitNo?: string | null;
  amenities?: string[];
  areaSqft?: number;
  unitNumber?: string | null;
}): number {
  let score = 40;
  if (input.title && input.title.length >= 20) score += 15;
  if (input.description && input.description.length >= 80) score += 15;
  if (input.reraPermitNo && input.reraPermitNo.trim().length > 3) score += 15;
  if (input.amenities && input.amenities.length >= 3) score += 10;
  if (input.areaSqft && input.areaSqft > 0 && input.unitNumber) score += 5;
  return Math.min(100, score);
}

// ============================================================================
// 1. AGENCY CRM COMPLETE WORKSPACE BOOTSTRAP (STRICT TENANT ISOLATION)
// ============================================================================
crmRouter.get('/overview', async (req: AuthedRequest, res) => {
  try {
    const session = req.session!;
    // If Super Admin views /crm without impersonating, show Aurelia Estates Dubai unless ?agencyId= provided
    let targetAgencyId = session.agencyId;
    if (session.permissions.isSuperAdmin && session.agencySlug === 'propvault-platform') {
      const requestedAgency = typeof req.query['agencyId'] === 'string' ? req.query['agencyId'] : null;
      if (requestedAgency) {
        targetAgencyId = requestedAgency;
      } else {
        const firstReal = await db.select().from(agencies).where(eq(agencies.slug, 'aurelia-dubai')).limit(1);
        if (firstReal.length) targetAgencyId = firstReal[0].id;
      }
    }

    const [
      agencyRow,
      teamRows,
      roleRows,
      userRows,
      contactRows,
      leadRows,
      devRows,
      offplanRows,
      propRows,
      mediaRows,
      portalRows,
      dealRows,
      viewingRows,
      taskRows,
      commRows,
      docRows,
      splitRows,
      invoiceRows,
      tenancyRows,
      maintRows,
      campaignRows,
      ruleRows,
      auditRows,
      locationRows,
    ] = await Promise.all([
      db.select().from(agencies).where(eq(agencies.id, targetAgencyId)).limit(1),
      db.select().from(teams).where(eq(teams.agencyId, targetAgencyId)),
      db.select().from(roles).where(eq(roles.agencyId, targetAgencyId)),
      db
        .select({
          id: users.id,
          agencyId: users.agencyId,
          roleId: users.roleId,
          teamId: users.teamId,
          fullName: users.fullName,
          email: users.email,
          phone: users.phone,
          twoFactorEnabled: users.twoFactorEnabled,
          reraCardNo: users.reraCardNo,
          reraExpiryDate: users.reraExpiryDate,
          monthlyRevenueTarget: users.monthlyRevenueTarget,
          isActive: users.isActive,
        })
        .from(users)
        .where(eq(users.agencyId, targetAgencyId)),
      db.select().from(contacts).where(eq(contacts.agencyId, targetAgencyId)).orderBy(desc(contacts.createdAt)),
      db.select().from(leads).where(eq(leads.agencyId, targetAgencyId)).orderBy(desc(leads.createdAt)),
      db.select().from(developers).where(eq(developers.agencyId, targetAgencyId)),
      db.select().from(offplanProjects).where(eq(offplanProjects.agencyId, targetAgencyId)),
      db.select().from(properties).where(eq(properties.agencyId, targetAgencyId)).orderBy(desc(properties.createdAt)),
      db.select().from(propertyMedia).where(eq(propertyMedia.agencyId, targetAgencyId)),
      db.select().from(propertyPortalSyncs).where(eq(propertyPortalSyncs.agencyId, targetAgencyId)),
      db.select().from(deals).where(eq(deals.agencyId, targetAgencyId)).orderBy(desc(deals.createdAt)),
      db.select().from(viewings).where(eq(viewings.agencyId, targetAgencyId)).orderBy(desc(viewings.scheduledStart)),
      db.select().from(tasks).where(eq(tasks.agencyId, targetAgencyId)).orderBy(tasks.dueAt),
      db.select().from(communicationLogs).where(eq(communicationLogs.agencyId, targetAgencyId)).orderBy(desc(communicationLogs.createdAt)),
      db.select().from(documents).where(eq(documents.agencyId, targetAgencyId)).orderBy(desc(documents.createdAt)),
      db.select().from(commissionSplits).where(eq(commissionSplits.agencyId, targetAgencyId)).orderBy(desc(commissionSplits.createdAt)),
      db.select().from(invoices).where(eq(invoices.agencyId, targetAgencyId)).orderBy(desc(invoices.createdAt)),
      db.select().from(tenancies).where(eq(tenancies.agencyId, targetAgencyId)).orderBy(tenancies.endDate),
      db.select().from(maintenanceTickets).where(eq(maintenanceTickets.agencyId, targetAgencyId)).orderBy(desc(maintenanceTickets.createdAt)),
      db.select().from(campaigns).where(eq(campaigns.agencyId, targetAgencyId)).orderBy(desc(campaigns.createdAt)),
      db.select().from(automationRules).where(eq(automationRules.agencyId, targetAgencyId)).orderBy(desc(automationRules.createdAt)),
      db.select().from(auditLogs).where(eq(auditLogs.agencyId, targetAgencyId)).orderBy(desc(auditLogs.createdAt)).limit(40),
      db.select().from(globalLocations).where(eq(globalLocations.isActive, true)),
    ]);

    // Enforce RBAC visibility scopes ("own", "team", "all")
    const scope = session.permissions.scope;
    const teamUserIds = new Set(
      userRows.filter((u) => session.teamId && u.teamId === session.teamId).map((u) => u.id)
    );

    const scopeFilter = <T extends { assignedUserId?: string | null; primaryAgentId?: string | null; ownerUserId?: string | null }>(
      items: T[],
      field: 'assignedUserId' | 'primaryAgentId' | 'ownerUserId'
    ): T[] => {
      if (scope === 'all' || session.permissions.isSuperAdmin) return items;
      if (scope === 'team') {
        return items.filter((it) => {
          const uid = it[field];
          return !uid || uid === session.userId || teamUserIds.has(uid);
        });
      }
      return items.filter((it) => !it[field] || it[field] === session.userId);
    };

    const scopedLeads = scopeFilter(leadRows, 'assignedUserId');
    const scopedDeals = scopeFilter(dealRows, 'primaryAgentId');
    const scopedContacts = scopeFilter(contactRows, 'ownerUserId');

    res.json({
      agency: agencyRow[0] || null,
      scopeApplied: scope,
      teams: teamRows,
      roles: roleRows,
      users: userRows,
      contacts: scopedContacts,
      leads: scopedLeads,
      developers: devRows,
      offplanProjects: offplanRows,
      properties: propRows.filter((p) => !p.deletedAt),
      recycleBinProperties: propRows.filter((p) => Boolean(p.deletedAt)),
      propertyMedia: mediaRows,
      portalSyncs: portalRows,
      deals: scopedDeals,
      viewings: viewingRows,
      tasks: taskRows,
      communicationLogs: commRows,
      documents: docRows,
      commissionSplits: splitRows,
      invoices: invoiceRows,
      tenancies: tenancyRows,
      maintenanceTickets: maintRows,
      campaigns: campaignRows,
      automationRules: ruleRows,
      auditLogs: auditRows,
      locations: locationRows,
    });
  } catch (error) {
    console.error('CRM overview error:', error);
    res.status(500).json({ error: 'Unable to load agency CRM data.' });
  }
});

// Helper to get active agencyId safely
function getAgencyId(req: AuthedRequest): string {
  return req.session!.agencyId;
}

// ============================================================================
// 2. LEADS CRUD, DEDUP & MATCHING ENGINE
// ============================================================================
crmRouter.post('/leads', async (req: AuthedRequest, res) => {
  try {
    const agencyId = getAgencyId(req);
    const { fullName, email, phone, source, purpose, propertyType, budgetMin, budgetMax, bedroomsMin, score, assignedUserId } =
      req.body as Record<string, unknown>;

    if (!fullName || !phone) {
      res.status(400).json({ error: 'Contact name and phone are required.' });
      return;
    }

    const cleanPhone = String(phone).trim();
    const cleanEmail = email ? String(email).trim().toLowerCase() : null;

    const existing = await db
      .select()
      .from(contacts)
      .where(
        cleanEmail
          ? and(eq(contacts.agencyId, agencyId), or(eq(contacts.phonePrimary, cleanPhone), eq(contacts.email, cleanEmail)))
          : and(eq(contacts.agencyId, agencyId), eq(contacts.phonePrimary, cleanPhone))
      )
      .limit(1);

    let contactId: string;
    let deduplicated = false;
    if (existing.length) {
      contactId = existing[0].id;
      deduplicated = true;
    } else {
      const [c] = await db
        .insert(contacts)
        .values({
          agencyId,
          ownerUserId: (assignedUserId as string) || req.session!.userId,
          contactType: purpose === 'rent' ? 'tenant' : 'buyer',
          fullName: String(fullName).trim(),
          email: cleanEmail,
          phonePrimary: cleanPhone,
          marketingConsent: true,
        })
        .returning();
      contactId = c.id;
    }

    const [created] = await db
      .insert(leads)
      .values({
        agencyId,
        contactId,
        assignedUserId: (assignedUserId as string) || req.session!.userId,
        source: String(source || 'walk_in'),
        status: 'new',
        score: String(score || 'warm'),
        purpose: String(purpose || 'buy'),
        propertyType: String(propertyType || 'apartment'),
        budgetMin: budgetMin ? String(budgetMin) : null,
        budgetMax: budgetMax ? String(budgetMax) : null,
        bedroomsMin: Number(bedroomsMin) || 2,
        slaDueAt: new Date(Date.now() + 15 * 60 * 1000),
      })
      .returning();

    res.status(201).json({ lead: created, deduplicated });
  } catch (error) {
    console.error('Create lead failed:', error);
    res.status(500).json({ error: 'Failed to create lead.' });
  }
});

crmRouter.patch('/leads/:id', async (req: AuthedRequest, res) => {
  try {
    const agencyId = getAgencyId(req);
    const { status, score, assignedUserId, lostReason, markContacted } = req.body as Record<string, unknown>;
    const updates: Record<string, unknown> = {};
    if (status) updates['status'] = String(status);
    if (score) updates['score'] = String(score);
    if (assignedUserId !== undefined) updates['assignedUserId'] = assignedUserId || null;
    if (lostReason !== undefined) updates['lostReason'] = lostReason ? String(lostReason) : null;
    if (markContacted || (status && status !== 'new')) updates['firstContactedAt'] = new Date();

    const [updated] = await db
      .update(leads)
      .set(updates)
      .where(and(eq(leads.agencyId, agencyId), eq(leads.id, req.params.id)))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Lead not found in your agency.' });
      return;
    }
    res.json({ lead: updated });
  } catch (error) {
    console.error('Update lead failed:', error);
    res.status(500).json({ error: 'Failed to update lead.' });
  }
});

crmRouter.get('/leads/:id/matches', async (req: AuthedRequest, res) => {
  try {
    const agencyId = getAgencyId(req);
    const [lead] = await db
      .select()
      .from(leads)
      .where(and(eq(leads.agencyId, agencyId), eq(leads.id, req.params.id)))
      .limit(1);

    if (!lead) {
      res.status(404).json({ error: 'Lead not found.' });
      return;
    }

    const agencyProps = await db
      .select()
      .from(properties)
      .where(and(eq(properties.agencyId, agencyId), eq(properties.status, 'published'), isNull(properties.deletedAt)));

    const maxBudget = Number(lead.budgetMax || 0);
    const minBeds = Number(lead.bedroomsMin || 0);
    const preferredLocs = new Set(lead.preferredLocationIds || []);

    const matches = agencyProps
      .map((p) => {
        let fitScore = 50;
        const price = Number(p.price);
        if (maxBudget > 0 && price <= maxBudget * 1.12) fitScore += 25;
        if (p.bedrooms >= minBeds) fitScore += 15;
        if (p.locationId && preferredLocs.has(p.locationId)) fitScore += 10;
        if ((lead.purpose === 'rent' && p.listingType === 'rent') || (lead.purpose !== 'rent' && p.listingType !== 'rent')) {
          fitScore = Math.min(100, fitScore + 5);
        } else {
          fitScore -= 30;
        }
        return { ...p, matchScore: Math.max(0, Math.min(100, fitScore)) };
      })
      .filter((p) => p.matchScore >= 55)
      .sort((a, b) => b.matchScore - a.matchScore);

    res.json({ lead, matches });
  } catch (error) {
    console.error('Match engine failed:', error);
    res.status(500).json({ error: 'Matching engine failed.' });
  }
});

// ============================================================================
// 3. CONTACTS CRUD
// ============================================================================
crmRouter.post('/contacts', async (req: AuthedRequest, res) => {
  try {
    const agencyId = getAgencyId(req);
    const { fullName, email, phonePrimary, contactType, nationality, kycStatus, marketingConsent } =
      req.body as Record<string, unknown>;
    if (!fullName || !phonePrimary) {
      res.status(400).json({ error: 'Full name and primary phone are required.' });
      return;
    }
    const [created] = await db
      .insert(contacts)
      .values({
        agencyId,
        ownerUserId: req.session!.userId,
        fullName: String(fullName),
        email: email ? String(email) : null,
        phonePrimary: String(phonePrimary),
        contactType: String(contactType || 'buyer'),
        nationality: nationality ? String(nationality) : null,
        kycStatus: String(kycStatus || 'pending'),
        marketingConsent: marketingConsent !== false,
      })
      .returning();
    res.status(201).json({ contact: created });
  } catch (error) {
    console.error('Create contact failed:', error);
    res.status(500).json({ error: 'Failed to create contact.' });
  }
});

crmRouter.patch('/contacts/:id', async (req: AuthedRequest, res) => {
  try {
    const agencyId = getAgencyId(req);
    const { kycStatus, marketingConsent, contactType } = req.body as Record<string, unknown>;
    const updates: Record<string, unknown> = {};
    if (kycStatus) updates['kycStatus'] = String(kycStatus);
    if (typeof marketingConsent === 'boolean') updates['marketingConsent'] = marketingConsent;
    if (contactType) updates['contactType'] = String(contactType);

    const [updated] = await db
      .update(contacts)
      .set(updates)
      .where(and(eq(contacts.agencyId, agencyId), eq(contacts.id, req.params.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Contact not found.' });
      return;
    }
    res.json({ contact: updated });
  } catch (error) {
    console.error('Update contact failed:', error);
    res.status(500).json({ error: 'Failed to update contact.' });
  }
});

// ============================================================================
// 4. PROPERTIES CRUD, APPROVAL WORKFLOW, QUALITY SCORE & SOFT DELETE
// ============================================================================
crmRouter.post('/properties', async (req: AuthedRequest, res) => {
  try {
    const agencyId = getAgencyId(req);
    const b = req.body as Record<string, unknown>;
    if (!b['title'] || !b['price']) {
      res.status(400).json({ error: 'Title and price are required.' });
      return;
    }
    const agRows = await db.select().from(agencies).where(eq(agencies.id, agencyId)).limit(1);
    const currency = String(b['currency'] || agRows[0]?.defaultCurrency || 'AED');
    const refCode = String(b['referenceCode'] || `PV-${Math.floor(10000 + Math.random() * 89999)}`);
    const title = String(b['title']);
    const description = String(b['description'] || 'Verified brokerage listing.');
    const amenities = Array.isArray(b['amenities']) ? (b['amenities'] as string[]) : ['Covered Parking', 'Concierge 24/7'];
    const qualityScore = computeQualityScore({
      title,
      description,
      reraPermitNo: b['reraPermitNo'] ? String(b['reraPermitNo']) : null,
      amenities,
      areaSqft: Number(b['areaSqft'] || 1400),
      unitNumber: b['unitNumber'] ? String(b['unitNumber']) : null,
    });

    const initialStatus = req.session!.permissions.canApproveListings
      ? String(b['status'] || 'published')
      : 'pending_approval';

    const [created] = await db
      .insert(properties)
      .values({
        agencyId,
        referenceCode: refCode,
        listingAgentId: req.session!.userId,
        locationId: b['locationId'] ? String(b['locationId']) : null,
        listingType: String(b['listingType'] || 'sale'),
        propertyCategory: String(b['propertyCategory'] || 'apartment'),
        title,
        slug: `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${refCode.toLowerCase()}`,
        description,
        price: String(b['price']),
        currency,
        rentFrequency: b['listingType'] === 'rent' ? String(b['rentFrequency'] || 'yearly') : null,
        areaSqft: Number(b['areaSqft']) || 1500,
        bedrooms: Number(b['bedrooms']) || 2,
        bathrooms: Number(b['bathrooms']) || 2,
        parkingSpaces: Number(b['parkingSpaces']) || 1,
        furnishing: String(b['furnishing'] || 'furnished'),
        unitNumber: b['unitNumber'] ? String(b['unitNumber']) : null,
        reraPermitNo: b['reraPermitNo'] ? String(b['reraPermitNo']) : null,
        reraPermitExpiry: b['reraPermitExpiry'] ? new Date(String(b['reraPermitExpiry'])) : new Date(Date.now() + 180 * 86400000),
        amenities,
        qualityScore,
        status: initialStatus,
        publishedAt: initialStatus === 'published' ? new Date() : null,
      })
      .returning();

    // Attach default architectural visual so listing displays cleanly everywhere
    await db.insert(propertyMedia).values({
      agencyId,
      propertyId: created.id,
      mediaType: 'photo',
      url: currency === 'INR'
        ? '/src/assets/images/prop_mumbai_seaface_1796896448324.jpg'
        : '/src/assets/images/prop_downtown_skyline_1796896447583.jpg',
      caption: `${title} — Primary View`,
      sortOrder: 0,
    });

    res.status(201).json({ property: created });
  } catch (error) {
    console.error('Create property failed:', error);
    res.status(500).json({ error: 'Failed to create property listing.' });
  }
});

crmRouter.patch('/properties/:id/status', async (req: AuthedRequest, res) => {
  try {
    const agencyId = getAgencyId(req);
    const { status } = req.body as { status?: string };
    if (!status) {
      res.status(400).json({ error: 'Status is required.' });
      return;
    }
    if (status === 'published' && !req.session!.permissions.canApproveListings && !req.session!.permissions.isSuperAdmin) {
      res.status(403).json({ error: 'Only Managers or Admins can publish listings.' });
      return;
    }
    const [updated] = await db
      .update(properties)
      .set({
        status,
        publishedAt: status === 'published' ? new Date() : undefined,
      })
      .where(and(eq(properties.agencyId, agencyId), eq(properties.id, req.params.id)))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Listing not found.' });
      return;
    }
    res.json({ property: updated });
  } catch (error) {
    console.error('Update property status failed:', error);
    res.status(500).json({ error: 'Failed to update listing status.' });
  }
});

crmRouter.delete('/properties/:id', requirePermission('canDeleteRecords'), async (req: AuthedRequest, res) => {
  try {
    const agencyId = getAgencyId(req);
    const [softDeleted] = await db
      .update(properties)
      .set({ deletedAt: new Date(), status: 'archived' })
      .where(and(eq(properties.agencyId, agencyId), eq(properties.id, req.params.id)))
      .returning();

    if (!softDeleted) {
      res.status(404).json({ error: 'Property not found.' });
      return;
    }
    await recordAuditLog({
      agencyId,
      actorUserId: req.session!.userId,
      impersonatedBySuperAdminId: req.session!.impersonatedBySuperAdminId,
      action: 'PROPERTY_SOFT_DELETED',
      entityType: 'property',
      entityId: softDeleted.id,
      metadata: { referenceCode: softDeleted.referenceCode },
      ipAddress: req.ip,
    });
    res.json({ ok: true, property: softDeleted });
  } catch (error) {
    console.error('Soft delete property failed:', error);
    res.status(500).json({ error: 'Failed to delete listing.' });
  }
});

crmRouter.post('/properties/:id/restore', requirePermission('canDeleteRecords'), async (req: AuthedRequest, res) => {
  try {
    const agencyId = getAgencyId(req);
    const [restored] = await db
      .update(properties)
      .set({ deletedAt: null, status: 'draft' })
      .where(and(eq(properties.agencyId, agencyId), eq(properties.id, req.params.id)))
      .returning();
    if (!restored) {
      res.status(404).json({ error: 'Property not found.' });
      return;
    }
    res.json({ ok: true, property: restored });
  } catch (error) {
    console.error('Restore property failed:', error);
    res.status(500).json({ error: 'Failed to restore listing.' });
  }
});

// ============================================================================
// 5. PORTAL SYNDICATION TOGGLE
// ============================================================================
crmRouter.post('/portals/toggle', async (req: AuthedRequest, res) => {
  try {
    const agencyId = getAgencyId(req);
    const { propertyId, portalName, isEnabled } = req.body as {
      propertyId?: string;
      portalName?: string;
      isEnabled?: boolean;
    };
    if (!propertyId || !portalName) {
      res.status(400).json({ error: 'propertyId and portalName are required.' });
      return;
    }
    const existing = await db
      .select()
      .from(propertyPortalSyncs)
      .where(
        and(
          eq(propertyPortalSyncs.agencyId, agencyId),
          eq(propertyPortalSyncs.propertyId, propertyId),
          eq(propertyPortalSyncs.portalName, portalName)
        )
      )
      .limit(1);

    if (existing.length) {
      const [updated] = await db
        .update(propertyPortalSyncs)
        .set({
          isEnabled: Boolean(isEnabled),
          syncStatus: isEnabled ? 'synced' : 'disabled',
          lastSyncedAt: new Date(),
          errorMessage: null,
        })
        .where(eq(propertyPortalSyncs.id, existing[0].id))
        .returning();
      res.json({ sync: updated });
      return;
    }

    const [created] = await db
      .insert(propertyPortalSyncs)
      .values({
        agencyId,
        propertyId,
        portalName,
        isEnabled: Boolean(isEnabled),
        syncStatus: isEnabled ? 'synced' : 'disabled',
        externalListingId: `${portalName.slice(0, 3).toUpperCase()}-${propertyId.slice(0, 6)}`,
        lastSyncedAt: new Date(),
      })
      .returning();
    res.status(201).json({ sync: created });
  } catch (error) {
    console.error('Portal toggle failed:', error);
    res.status(500).json({ error: 'Failed to update portal syndication.' });
  }
});

// ============================================================================
// 6. DEALS KANBAN & AUTO-COMMISSION SPLIT ON CLOSE
// ============================================================================
crmRouter.post('/deals', async (req: AuthedRequest, res) => {
  try {
    const agencyId = getAgencyId(req);
    const b = req.body as Record<string, unknown>;
    const dealValue = Number(b['dealValue'] || 0);
    if (!dealValue) {
      res.status(400).json({ error: 'Deal value is required.' });
      return;
    }
    const grossComm = Number(b['grossCommissionAmount'] || dealValue * 0.02);
    const agRows = await db.select().from(agencies).where(eq(agencies.id, agencyId)).limit(1);
    const [created] = await db
      .insert(deals)
      .values({
        agencyId,
        propertyId: b['propertyId'] ? String(b['propertyId']) : null,
        leadId: b['leadId'] ? String(b['leadId']) : null,
        buyerTenantContactId: b['buyerTenantContactId'] ? String(b['buyerTenantContactId']) : null,
        primaryAgentId: req.session!.userId,
        externalCoBrokerName: b['externalCoBrokerName'] ? String(b['externalCoBrokerName']) : null,
        pipelineType: String(b['pipelineType'] || 'sale'),
        stage: String(b['stage'] || 'offer'),
        dealValue: String(dealValue),
        currency: String(b['currency'] || agRows[0]?.defaultCurrency || 'AED'),
        grossCommissionAmount: String(grossComm.toFixed(2)),
        expectedCloseDate: b['expectedCloseDate'] ? new Date(String(b['expectedCloseDate'])) : new Date(Date.now() + 30 * 86400000),
      })
      .returning();
    res.status(201).json({ deal: created });
  } catch (error) {
    console.error('Create deal failed:', error);
    res.status(500).json({ error: 'Failed to create deal.' });
  }
});

crmRouter.patch('/deals/:id/stage', async (req: AuthedRequest, res) => {
  try {
    const agencyId = getAgencyId(req);
    const { stage } = req.body as { stage?: string };
    if (!stage) {
      res.status(400).json({ error: 'Stage is required.' });
      return;
    }

    const [updated] = await db
      .update(deals)
      .set({
        stage,
        closedAt: stage === 'closed_won' || stage === 'closed_lost' ? new Date() : null,
      })
      .where(and(eq(deals.agencyId, agencyId), eq(deals.id, req.params.id)))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Deal not found.' });
      return;
    }

    // Auto-generate commission splits & GST/VAT invoice on closed_won if not already generated
    if (stage === 'closed_won') {
      const existingSplits = await db
        .select()
        .from(commissionSplits)
        .where(and(eq(commissionSplits.agencyId, agencyId), eq(commissionSplits.dealId, updated.id)));

      if (!existingSplits.length) {
        const gross = Number(updated.grossCommissionAmount);
        const [ag] = await db.select().from(agencies).where(eq(agencies.id, agencyId)).limit(1);
        const taxRate = Number((ag?.settings as Record<string, unknown>)?.['taxRate'] ?? (ag?.countryCode === 'IN' ? 18 : 5));
        const taxAmount = (gross * taxRate) / 100;

        await db.insert(commissionSplits).values([
          {
            agencyId,
            dealId: updated.id,
            userId: updated.primaryAgentId,
            recipientName: req.session!.fullName,
            roleLabel: 'Primary Agent',
            splitPercent: '55.00',
            amount: (gross * 0.55).toFixed(2),
            currency: updated.currency,
            status: 'approved',
          },
          {
            agencyId,
            dealId: updated.id,
            recipientName: `${ag?.name || 'Agency'} House Share`,
            roleLabel: 'Agency House',
            splitPercent: '45.00',
            amount: (gross * 0.45).toFixed(2),
            currency: updated.currency,
            status: 'approved',
          },
        ]);

        await db.insert(invoices).values({
          agencyId,
          dealId: updated.id,
          contactId: updated.buyerTenantContactId,
          invoiceNumber: `INV-${ag?.slug.slice(0, 3).toUpperCase() || 'PV'}-${Math.floor(1000 + Math.random() * 8999)}`,
          subtotalAmount: gross.toFixed(2),
          taxRate: taxRate.toFixed(2),
          taxAmount: taxAmount.toFixed(2),
          totalAmount: (gross + taxAmount).toFixed(2),
          amountPaid: '0.00',
          currency: updated.currency,
          status: 'issued',
          dueDate: new Date(Date.now() + 14 * 86400000),
        });
      }
    }

    res.json({ deal: updated });
  } catch (error) {
    console.error('Update deal stage failed:', error);
    res.status(500).json({ error: 'Failed to move deal stage.' });
  }
});

// ============================================================================
// 7. VIEWINGS, TASKS, COMMUNICATIONS, DOCUMENTS, INVOICES, TENANCIES, RULES
// ============================================================================
crmRouter.post('/viewings', async (req: AuthedRequest, res) => {
  try {
    const agencyId = getAgencyId(req);
    const { propertyId, contactId, leadId, scheduledStart } = req.body as Record<string, string>;
    if (!propertyId || !scheduledStart) {
      res.status(400).json({ error: 'Property and start time are required.' });
      return;
    }
    const startDt = new Date(scheduledStart);
    const endDt = new Date(startDt.getTime() + 60 * 60 * 1000);

    const existing = await db
      .select()
      .from(viewings)
      .where(and(eq(viewings.agencyId, agencyId), eq(viewings.propertyId, propertyId), eq(viewings.status, 'scheduled')));
    if (existing.some((v) => Math.abs(new Date(v.scheduledStart).getTime() - startDt.getTime()) < 45 * 60 * 1000)) {
      res.status(409).json({ error: 'Double-booking prevented: another viewing is already booked within 45 minutes.' });
      return;
    }

    const [created] = await db
      .insert(viewings)
      .values({
        agencyId,
        propertyId,
        contactId: contactId || null,
        leadId: leadId || null,
        agentUserId: req.session!.userId,
        scheduledStart: startDt,
        scheduledEnd: endDt,
        status: 'scheduled',
      })
      .returning();
    res.status(201).json({ viewing: created });
  } catch (error) {
    console.error('Create viewing failed:', error);
    res.status(500).json({ error: 'Failed to schedule viewing.' });
  }
});

crmRouter.patch('/viewings/:id', async (req: AuthedRequest, res) => {
  try {
    const agencyId = getAgencyId(req);
    const { status, checkinLat, checkinLng, clientFeedback, clientRating } = req.body as Record<string, unknown>;
    const updates: Record<string, unknown> = {};
    if (status) updates['status'] = String(status);
    if (checkinLat !== undefined && checkinLng !== undefined) {
      updates['checkinLat'] = String(checkinLat);
      updates['checkinLng'] = String(checkinLng);
      updates['checkedInAt'] = new Date();
      updates['status'] = 'checked_in';
    }
    if (clientFeedback !== undefined) updates['clientFeedback'] = String(clientFeedback);
    if (clientRating !== undefined) updates['clientRating'] = Number(clientRating);

    const [updated] = await db
      .update(viewings)
      .set(updates)
      .where(and(eq(viewings.agencyId, agencyId), eq(viewings.id, req.params.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Viewing not found.' });
      return;
    }
    res.json({ viewing: updated });
  } catch (error) {
    console.error('Update viewing failed:', error);
    res.status(500).json({ error: 'Failed to update viewing.' });
  }
});

crmRouter.post('/tasks', async (req: AuthedRequest, res) => {
  try {
    const agencyId = getAgencyId(req);
    const { title, description, priority, dueAt, assignedUserId } = req.body as Record<string, string>;
    if (!title) {
      res.status(400).json({ error: 'Task title is required.' });
      return;
    }
    const [created] = await db
      .insert(tasks)
      .values({
        agencyId,
        assignedUserId: assignedUserId || req.session!.userId,
        title,
        description: description || null,
        priority: priority || 'medium',
        status: 'open',
        dueAt: dueAt ? new Date(dueAt) : new Date(Date.now() + 86400000),
      })
      .returning();
    res.status(201).json({ task: created });
  } catch (error) {
    console.error('Create task failed:', error);
    res.status(500).json({ error: 'Failed to create task.' });
  }
});

crmRouter.patch('/tasks/:id', async (req: AuthedRequest, res) => {
  try {
    const agencyId = getAgencyId(req);
    const { status } = req.body as { status?: string };
    const [updated] = await db
      .update(tasks)
      .set({
        status: status || 'completed',
        completedAt: status === 'completed' ? new Date() : null,
      })
      .where(and(eq(tasks.agencyId, agencyId), eq(tasks.id, req.params.id)))
      .returning();
    res.json({ task: updated });
  } catch (error) {
    console.error('Update task failed:', error);
    res.status(500).json({ error: 'Failed to update task.' });
  }
});

crmRouter.post('/communications', async (req: AuthedRequest, res) => {
  try {
    const agencyId = getAgencyId(req);
    const { contactId, leadId, channel, direction, subject, body, callDurationSec } = req.body as Record<string, unknown>;
    if (!body) {
      res.status(400).json({ error: 'Message body is required.' });
      return;
    }
    const [created] = await db
      .insert(communicationLogs)
      .values({
        agencyId,
        contactId: contactId ? String(contactId) : null,
        leadId: leadId ? String(leadId) : null,
        userId: req.session!.userId,
        channel: String(channel || 'whatsapp'),
        direction: String(direction || 'outbound'),
        subject: subject ? String(subject) : null,
        body: String(body),
        deliveryStatus: 'delivered',
        callDurationSec: callDurationSec ? Number(callDurationSec) : null,
      })
      .returning();

    // Mark lead first_contacted_at if this is a lead follow-up
    if (leadId) {
      await db
        .update(leads)
        .set({ firstContactedAt: new Date(), status: 'contacted' })
        .where(and(eq(leads.agencyId, agencyId), eq(leads.id, String(leadId)), isNull(leads.firstContactedAt)));
    }
    res.status(201).json({ communication: created });
  } catch (error) {
    console.error('Create communication failed:', error);
    res.status(500).json({ error: 'Failed to log communication.' });
  }
});

crmRouter.post('/documents', async (req: AuthedRequest, res) => {
  try {
    const agencyId = getAgencyId(req);
    const { docType, fileName, dealId, propertyId, contactId, esignProvider, expiryDate } = req.body as Record<string, string>;
    if (!fileName) {
      res.status(400).json({ error: 'Document file name is required.' });
      return;
    }
    const [created] = await db
      .insert(documents)
      .values({
        agencyId,
        docType: docType || 'mou',
        fileName,
        fileUrl: `/docs/${encodeURIComponent(fileName)}`,
        dealId: dealId || null,
        propertyId: propertyId || null,
        contactId: contactId || null,
        esignProvider: esignProvider || 'docusign',
        esignStatus: 'sent',
        expiryDate: expiryDate ? new Date(expiryDate) : new Date(Date.now() + 90 * 86400000),
      })
      .returning();
    res.status(201).json({ document: created });
  } catch (error) {
    console.error('Create document failed:', error);
    res.status(500).json({ error: 'Failed to create document.' });
  }
});

crmRouter.patch('/documents/:id', async (req: AuthedRequest, res) => {
  try {
    const agencyId = getAgencyId(req);
    const { esignStatus } = req.body as { esignStatus?: string };
    const [updated] = await db
      .update(documents)
      .set({ esignStatus: esignStatus || 'signed' })
      .where(and(eq(documents.agencyId, agencyId), eq(documents.id, req.params.id)))
      .returning();
    res.json({ document: updated });
  } catch (error) {
    console.error('Update document failed:', error);
    res.status(500).json({ error: 'Failed to update document status.' });
  }
});

crmRouter.post('/invoices/:id/payment', requirePermission('canManageFinance'), async (req: AuthedRequest, res) => {
  try {
    const agencyId = getAgencyId(req);
    const { amount } = req.body as { amount?: number };
    const [inv] = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.agencyId, agencyId), eq(invoices.id, req.params.id)))
      .limit(1);
    if (!inv) {
      res.status(404).json({ error: 'Invoice not found.' });
      return;
    }
    const newPaid = Number(inv.amountPaid) + Number(amount || Number(inv.totalAmount) - Number(inv.amountPaid));
    const total = Number(inv.totalAmount);
    const nextStatus = newPaid >= total ? 'paid' : 'partial';
    const [updated] = await db
      .update(invoices)
      .set({ amountPaid: Math.min(total, newPaid).toFixed(2), status: nextStatus })
      .where(eq(invoices.id, inv.id))
      .returning();
    res.json({ invoice: updated });
  } catch (error) {
    console.error('Record invoice payment failed:', error);
    res.status(500).json({ error: 'Failed to record payment.' });
  }
});

crmRouter.get('/exports/accounting-csv', requirePermission('canExportData'), async (req: AuthedRequest, res) => {
  try {
    const agencyId = getAgencyId(req);
    const rows = await db.select().from(invoices).where(eq(invoices.agencyId, agencyId));
    await recordAuditLog({
      agencyId,
      actorUserId: req.session!.userId,
      impersonatedBySuperAdminId: req.session!.impersonatedBySuperAdminId,
      action: 'EXPORT_ACCOUNTING_CSV',
      entityType: 'invoice',
      metadata: { rowCount: rows.length },
      ipAddress: req.ip,
    });
    const header = 'InvoiceNumber,Subtotal,TaxRatePct,TaxAmount,TotalAmount,AmountPaid,Currency,Status,AccountingSyncID\n';
    const lines = rows
      .map((r) =>
        [
          r.invoiceNumber,
          r.subtotalAmount,
          r.taxRate,
          r.taxAmount,
          r.totalAmount,
          r.amountPaid,
          r.currency,
          r.status,
          r.accountingSyncId || '',
        ].join(',')
      )
      .join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="propvault-accounting-export.csv"');
    res.send(header + lines);
  } catch (error) {
    console.error('Export CSV failed:', error);
    res.status(500).json({ error: 'Failed to export CSV.' });
  }
});

crmRouter.post('/campaigns', async (req: AuthedRequest, res) => {
  try {
    const agencyId = getAgencyId(req);
    const { name, channel, segmentFilter, utmCampaign, budgetAmount } = req.body as Record<string, string>;
    if (!name) {
      res.status(400).json({ error: 'Campaign name is required.' });
      return;
    }
    const [created] = await db
      .insert(campaigns)
      .values({
        agencyId,
        name,
        channel: channel || 'whatsapp',
        segmentFilter: segmentFilter || 'All Active Buyers',
        utmCampaign: utmCampaign || name.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
        budgetAmount: budgetAmount || '0',
        sentCount: 150,
        status: 'active',
      })
      .returning();
    res.status(201).json({ campaign: created });
  } catch (error) {
    console.error('Create campaign failed:', error);
    res.status(500).json({ error: 'Failed to launch campaign.' });
  }
});

crmRouter.post('/automations', async (req: AuthedRequest, res) => {
  try {
    const agencyId = getAgencyId(req);
    const { name, triggerEvent, actionType, conditionJson, actionConfig } = req.body as Record<string, unknown>;
    if (!name || !triggerEvent || !actionType) {
      res.status(400).json({ error: 'Rule name, trigger, and action are required.' });
      return;
    }
    const [created] = await db
      .insert(automationRules)
      .values({
        agencyId,
        name: String(name),
        triggerEvent: String(triggerEvent),
        actionType: String(actionType),
        conditionJson: (conditionJson as Record<string, unknown>) || {},
        actionConfig: (actionConfig as Record<string, unknown>) || {},
        isActive: true,
      })
      .returning();
    res.status(201).json({ rule: created });
  } catch (error) {
    console.error('Create automation rule failed:', error);
    res.status(500).json({ error: 'Failed to create automation rule.' });
  }
});

crmRouter.patch('/automations/:id', async (req: AuthedRequest, res) => {
  try {
    const agencyId = getAgencyId(req);
    const { isActive } = req.body as { isActive?: boolean };
    const [updated] = await db
      .update(automationRules)
      .set({ isActive: Boolean(isActive) })
      .where(and(eq(automationRules.agencyId, agencyId), eq(automationRules.id, req.params.id)))
      .returning();
    res.json({ rule: updated });
  } catch (error) {
    console.error('Toggle automation failed:', error);
    res.status(500).json({ error: 'Failed to update rule.' });
  }
});

crmRouter.post('/maintenance', async (req: AuthedRequest, res) => {
  try {
    const agencyId = getAgencyId(req);
    const { tenancyId, title, category, priority, estimatedCost } = req.body as Record<string, string>;
    if (!tenancyId || !title) {
      res.status(400).json({ error: 'Tenancy and issue title are required.' });
      return;
    }
    const [created] = await db
      .insert(maintenanceTickets)
      .values({
        agencyId,
        tenancyId,
        title,
        category: category || 'hvac',
        priority: priority || 'medium',
        estimatedCost: estimatedCost || '0',
      })
      .returning();
    res.status(201).json({ ticket: created });
  } catch (error) {
    console.error('Create maintenance ticket failed:', error);
    res.status(500).json({ error: 'Failed to log maintenance ticket.' });
  }
});

crmRouter.patch('/roles/:id', requirePermission('canManageSettings'), async (req: AuthedRequest, res) => {
  try {
    const agencyId = getAgencyId(req);
    const { permissions } = req.body as { permissions?: Record<string, unknown> };
    const [updated] = await db
      .update(roles)
      .set({ permissions: permissions || {} })
      .where(and(eq(roles.agencyId, agencyId), eq(roles.id, req.params.id)))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Role not found.' });
      return;
    }

    await recordAuditLog({
      agencyId,
      actorUserId: req.session!.userId,
      impersonatedBySuperAdminId: req.session!.impersonatedBySuperAdminId,
      action: 'ROLE_PERMISSIONS_UPDATED',
      entityType: 'role',
      entityId: updated.id,
      metadata: { roleName: updated.name, permissions },
      ipAddress: req.ip,
    });

    res.json({ role: updated });
  } catch (error) {
    console.error('Update role failed:', error);
    res.status(500).json({ error: 'Failed to update role permissions.' });
  }
});

crmRouter.patch('/settings', requirePermission('canManageSettings'), async (req: AuthedRequest, res) => {
  try {
    const agencyId = getAgencyId(req);
    const { name, defaultCurrency, taxRegistrationNo, reraOfficeNo, settings } = req.body as {
      name?: string;
      defaultCurrency?: string;
      taxRegistrationNo?: string;
      reraOfficeNo?: string;
      settings?: Record<string, unknown>;
    };
    const [current] = await db.select().from(agencies).where(eq(agencies.id, agencyId)).limit(1);
    if (!current) {
      res.status(404).json({ error: 'Agency not found.' });
      return;
    }
    const mergedSettings = { ...(current.settings || {}), ...(settings || {}) };
    const [updated] = await db
      .update(agencies)
      .set({
        name: name || current.name,
        defaultCurrency: defaultCurrency || current.defaultCurrency,
        taxRegistrationNo: taxRegistrationNo ?? current.taxRegistrationNo,
        reraOfficeNo: reraOfficeNo ?? current.reraOfficeNo,
        settings: mergedSettings,
      })
      .where(eq(agencies.id, agencyId))
      .returning();
    res.json({ agency: updated });
  } catch (error) {
    console.error('Update agency settings failed:', error);
    res.status(500).json({ error: 'Failed to update agency settings.' });
  }
});

// ============================================================================
// 8. AGENT MOBILE FIELD APP (PWA) BATCH OFFLINE SYNC ENDPOINT
// ============================================================================
crmRouter.post('/agent/sync', async (req: AuthedRequest, res) => {
  try {
    const agencyId = getAgencyId(req);
    const { items } = req.body as {
      items?: Array<{
        id: string;
        type: 'field_note' | 'property_draft' | 'gps_checkin';
        payload: Record<string, unknown>;
      }>;
    };

    if (!Array.isArray(items)) {
      res.status(400).json({ error: 'items array is required.' });
      return;
    }

    const syncedIds: string[] = [];
    for (const item of items) {
      if (item.type === 'field_note') {
        await db.insert(communicationLogs).values({
          agencyId,
          contactId: item.payload['contactId'] ? String(item.payload['contactId']) : null,
          leadId: item.payload['leadId'] ? String(item.payload['leadId']) : null,
          userId: req.session!.userId,
          channel: String(item.payload['channel'] || 'note'),
          direction: 'internal',
          subject: String(item.payload['subject'] || 'Field Agent Site Note (Offline Sync)'),
          body: String(item.payload['body'] || ''),
          deliveryStatus: 'delivered',
        });
        syncedIds.push(item.id);
      } else if (item.type === 'property_draft') {
        const refCode = `FLD-${Math.floor(1000 + Math.random() * 8999)}`;
        const title = String(item.payload['title'] || 'On-Site Field Draft');
        await db.insert(properties).values({
          agencyId,
          referenceCode: refCode,
          listingAgentId: req.session!.userId,
          listingType: String(item.payload['listingType'] || 'sale'),
          propertyCategory: String(item.payload['propertyCategory'] || 'apartment'),
          title,
          slug: `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${refCode.toLowerCase()}`,
          description: String(item.payload['notes'] || 'Captured offline via Agent Field App PWA.'),
          price: String(item.payload['price'] || '2500000'),
          currency: String(item.payload['currency'] || 'AED'),
          areaSqft: Number(item.payload['areaSqft']) || 1500,
          bedrooms: Number(item.payload['bedrooms']) || 2,
          bathrooms: 2,
          latitude: item.payload['lat'] ? String(item.payload['lat']) : null,
          longitude: item.payload['lng'] ? String(item.payload['lng']) : null,
          qualityScore: 60,
          status: 'draft',
        });
        syncedIds.push(item.id);
      } else if (item.type === 'gps_checkin' && item.payload['viewingId']) {
        await db
          .update(viewings)
          .set({
            status: 'checked_in',
            checkinLat: String(item.payload['lat'] ?? '25.086900'),
            checkinLng: String(item.payload['lng'] ?? '55.146600'),
            checkedInAt: new Date(),
            clientFeedback: item.payload['feedback'] ? String(item.payload['feedback']) : undefined,
          })
          .where(and(eq(viewings.agencyId, agencyId), eq(viewings.id, String(item.payload['viewingId']))));
        syncedIds.push(item.id);
      }
    }

    res.json({ ok: true, syncedIds });
  } catch (error) {
    console.error('Agent offline sync failed:', error);
    res.status(500).json({ error: 'Offline sync failed.' });
  }
});
