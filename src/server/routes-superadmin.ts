import { Router } from 'express';
import { count, desc, eq, ne } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  agencies,
  agencySubscriptions,
  auditLogs,
  globalLocations,
  leads,
  platformSettings,
  properties,
  roles,
  subscriptionPlans,
  supportTickets,
  users,
} from '../db/schema.ts';
import {
  type AuthedRequest,
  buildSessionForUser,
  hashPassword,
  recordAuditLog,
  requireSuperAdmin,
  setSessionCookie,
  signSessionToken,
} from '../middleware/auth.ts';

export const superAdminRouter = Router();
superAdminRouter.use(requireSuperAdmin);

// ============================================================================
// 1. SUPER ADMIN DASHBOARD & ALL 7 MODULE PAYLOADS
// ============================================================================
superAdminRouter.get('/overview', async (_req, res) => {
  try {
    const [
      agencyList,
      subList,
      planList,
      locationList,
      userList,
      propCountRows,
      leadCountRows,
      ticketList,
      auditList,
      settingsRows,
    ] = await Promise.all([
      db.select().from(agencies).where(ne(agencies.status, 'platform')).orderBy(desc(agencies.createdAt)),
      db.select().from(agencySubscriptions),
      db.select().from(subscriptionPlans).orderBy(subscriptionPlans.priceAmount),
      db.select().from(globalLocations).orderBy(globalLocations.level, globalLocations.name),
      db
        .select({
          id: users.id,
          agencyId: users.agencyId,
          fullName: users.fullName,
          email: users.email,
          twoFactorEnabled: users.twoFactorEnabled,
          isActive: users.isActive,
        })
        .from(users),
      db.select({ agencyId: properties.agencyId, c: count() }).from(properties).groupBy(properties.agencyId),
      db.select({ agencyId: leads.agencyId, c: count() }).from(leads).groupBy(leads.agencyId),
      db.select().from(supportTickets).orderBy(desc(supportTickets.createdAt)),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(60),
      db.select().from(platformSettings),
    ]);

    const planMap = new Map(planList.map((p) => [p.id, p]));
    const propCountMap = new Map(propCountRows.map((r) => [r.agencyId, Number(r.c)]));
    const leadCountMap = new Map(leadCountRows.map((r) => [r.agencyId, Number(r.c)]));
    const userCountMap = new Map<string, number>();
    for (const u of userList) {
      userCountMap.set(u.agencyId, (userCountMap.get(u.agencyId) || 0) + 1);
    }

    let mrrUsd = 0;
    const enrichedAgencies = agencyList.map((ag) => {
      const sub = subList.find((s) => s.agencyId === ag.id);
      const plan = sub ? planMap.get(sub.planId) : null;
      if (plan && ag.status === 'active') {
        mrrUsd += Number(plan.priceAmount);
      }
      return {
        ...ag,
        subscription: sub || null,
        planName: plan?.name || 'Trial',
        planPrice: plan ? Number(plan.priceAmount) : 0,
        usersCount: userCountMap.get(ag.id) || 0,
        listingsCount: propCountMap.get(ag.id) || 0,
        leadsCount: leadCountMap.get(ag.id) || 0,
      };
    });

    const settingsObj: Record<string, unknown> = {};
    for (const s of settingsRows) {
      settingsObj[s.key] = s.value;
    }

    res.json({
      metrics: {
        totalAgencies: agencyList.length,
        activeAgencies: agencyList.filter((a) => a.status === 'active').length,
        activeUsers: userList.filter((u) => u.isActive).length,
        publishedListings: propCountRows.reduce((acc, r) => acc + Number(r.c), 0),
        totalLeads: leadCountRows.reduce((acc, r) => acc + Number(r.c), 0),
        mrrUsd,
        churnRiskCount: agencyList.filter((a) => a.status === 'suspended' || a.status === 'trial').length,
      },
      agencies: enrichedAgencies,
      plans: planList,
      locations: locationList,
      tickets: ticketList,
      auditLogs: auditList,
      settings: settingsObj,
    });
  } catch (error) {
    console.error('Super admin overview failed:', error);
    res.status(500).json({ error: 'Unable to load Super Admin console.' });
  }
});

// ============================================================================
// 2. AGENCY PROVISIONING, STATUS TOGGLE & IMPERSONATION (LOGGED IN AUDIT_LOGS)
// ============================================================================
superAdminRouter.post('/agencies', async (req: AuthedRequest, res) => {
  try {
    const { name, slug, customDomain, countryCode, defaultCurrency, reraOfficeNo, taxRegistrationNo, planId, adminEmail, adminName } =
      req.body as Record<string, string>;

    if (!name || !slug) {
      res.status(400).json({ error: 'Agency name and slug are required.' });
      return;
    }

    const [created] = await db
      .insert(agencies)
      .values({
        name: name.trim(),
        slug: slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-'),
        customDomain: customDomain || null,
        countryCode: countryCode || 'AE',
        defaultCurrency: defaultCurrency || 'AED',
        reraOfficeNo: reraOfficeNo || null,
        taxRegistrationNo: taxRegistrationNo || null,
        status: 'active',
        trialEndsAt: new Date(Date.now() + 30 * 86400000),
        settings: {
          themeId: 'architectural-emerald',
          primaryColor: '#0D5C54',
          taxRate: countryCode === 'IN' ? 18 : 5,
          heroHeadline: `Verified luxury properties by ${name.trim()}.`,
        },
      })
      .returning();

    // Provision default Agency Admin role + Admin user so impersonation works immediately
    const [adminRole] = await db
      .insert(roles)
      .values({
        agencyId: created.id,
        name: 'Agency Admin',
        isSystemTemplate: true,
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
      })
      .returning();

    await db.insert(users).values({
      agencyId: created.id,
      roleId: adminRole.id,
      fullName: adminName || `${name.trim()} Owner`,
      email: adminEmail || `admin@${created.slug}.propvault.io`,
      passwordHash: hashPassword('PropVault@2026'),
      isActive: true,
    });

    if (planId) {
      await db.insert(agencySubscriptions).values({
        agencyId: created.id,
        planId,
        status: 'active',
        gateway: countryCode === 'IN' ? 'razorpay' : 'stripe',
        currentPeriodEnd: new Date(Date.now() + 30 * 86400000),
      });
    }

    await recordAuditLog({
      agencyId: created.id,
      actorUserId: req.session!.userId,
      action: 'AGENCY_CREATED',
      entityType: 'agency',
      entityId: created.id,
      metadata: { name: created.name, slug: created.slug },
      ipAddress: req.ip,
    });

    res.status(201).json({ agency: created });
  } catch (error) {
    console.error('Create agency failed:', error);
    res.status(500).json({ error: 'Failed to provision new agency.' });
  }
});

superAdminRouter.patch('/agencies/:id/status', async (req: AuthedRequest, res) => {
  try {
    const { status } = req.body as { status?: string };
    const [updated] = await db
      .update(agencies)
      .set({ status: status || 'active' })
      .where(eq(agencies.id, req.params.id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Agency not found.' });
      return;
    }
    await recordAuditLog({
      agencyId: updated.id,
      actorUserId: req.session!.userId,
      action: `AGENCY_STATUS_${(status || 'active').toUpperCase()}`,
      entityType: 'agency',
      entityId: updated.id,
      ipAddress: req.ip,
    });
    res.json({ agency: updated });
  } catch (error) {
    console.error('Update agency status failed:', error);
    res.status(500).json({ error: 'Failed to update agency status.' });
  }
});

superAdminRouter.post('/impersonate/:agencyId', async (req: AuthedRequest, res) => {
  try {
    const superAdminId = req.session!.impersonatedBySuperAdminId || req.session!.userId;
    const agencyRoles = await db.select().from(roles).where(eq(roles.agencyId, req.params.agencyId));
    const adminRole = agencyRoles.find((r) => r.name === 'Agency Admin') || agencyRoles[0];
    if (!adminRole) {
      res.status(404).json({ error: 'No admin role configured for this agency.' });
      return;
    }

    const agencyUsers = await db.select().from(users).where(eq(users.agencyId, req.params.agencyId));
    const targetAdmin = agencyUsers.find((u) => u.roleId === adminRole.id) || agencyUsers[0];
    if (!targetAdmin) {
      res.status(404).json({ error: 'No admin user found for this agency.' });
      return;
    }

    const session = await buildSessionForUser(targetAdmin.id, superAdminId);
    if (!session) {
      res.status(500).json({ error: 'Failed to build impersonation session.' });
      return;
    }

    const token = signSessionToken(session);
    setSessionCookie(res, token);

    await recordAuditLog({
      agencyId: req.params.agencyId,
      actorUserId: targetAdmin.id,
      impersonatedBySuperAdminId: superAdminId,
      action: 'SUPER_ADMIN_IMPERSONATION_START',
      entityType: 'agency',
      entityId: req.params.agencyId,
      metadata: { targetEmail: targetAdmin.email, targetAgency: session.agencyName },
      ipAddress: req.ip,
    });

    res.json({ session, token });
  } catch (error) {
    console.error('Impersonation failed:', error);
    res.status(500).json({ error: 'Failed to start agency impersonation.' });
  }
});

superAdminRouter.post('/stop-impersonate', async (req: AuthedRequest, res) => {
  try {
    const superAdminId = req.session!.impersonatedBySuperAdminId;
    if (!superAdminId) {
      res.status(400).json({ error: 'Not currently impersonating.' });
      return;
    }
    const session = await buildSessionForUser(superAdminId, null);
    if (!session) {
      res.status(404).json({ error: 'Super Admin session not found.' });
      return;
    }
    const token = signSessionToken(session);
    setSessionCookie(res, token);
    res.json({ session, token });
  } catch (error) {
    console.error('Stop impersonation failed:', error);
    res.status(500).json({ error: 'Failed to exit impersonation.' });
  }
});

// ============================================================================
// 3. SUBSCRIPTION PLANS, GLOBAL LOCATIONS, PLATFORM SETTINGS & SUPPORT
// ============================================================================
superAdminRouter.patch('/plans/:id', async (req: AuthedRequest, res) => {
  try {
    const { priceAmount, maxUsers, maxListings, features } = req.body as Record<string, unknown>;
    const updates: Record<string, unknown> = {};
    if (priceAmount !== undefined) updates['priceAmount'] = String(priceAmount);
    if (maxUsers !== undefined) updates['maxUsers'] = Number(maxUsers);
    if (maxListings !== undefined) updates['maxListings'] = Number(maxListings);
    if (features !== undefined) updates['features'] = features;

    const [updated] = await db
      .update(subscriptionPlans)
      .set(updates)
      .where(eq(subscriptionPlans.id, req.params.id))
      .returning();
    res.json({ plan: updated });
  } catch (error) {
    console.error('Update plan failed:', error);
    res.status(500).json({ error: 'Failed to update subscription plan.' });
  }
});

superAdminRouter.post('/locations', async (req: AuthedRequest, res) => {
  try {
    const { parentId, level, name, nameAr, nameHi, latitude, longitude } = req.body as Record<string, string>;
    if (!name || !level) {
      res.status(400).json({ error: 'Location name and level are required.' });
      return;
    }
    const [created] = await db
      .insert(globalLocations)
      .values({
        parentId: parentId || null,
        level,
        name: name.trim(),
        nameAr: nameAr || null,
        nameHi: nameHi || null,
        latitude: latitude || null,
        longitude: longitude || null,
        isActive: true,
      })
      .returning();
    res.status(201).json({ location: created });
  } catch (error) {
    console.error('Create location failed:', error);
    res.status(500).json({ error: 'Failed to add global location.' });
  }
});

superAdminRouter.patch('/settings/:key', async (req: AuthedRequest, res) => {
  try {
    const { value } = req.body as { value?: Record<string, unknown> };
    const [saved] = await db
      .insert(platformSettings)
      .values({ key: req.params.key, value: value || {}, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: platformSettings.key,
        set: { value: value || {}, updatedAt: new Date() },
      })
      .returning();

    await recordAuditLog({
      agencyId: req.session!.agencyId,
      actorUserId: req.session!.userId,
      action: 'PLATFORM_SETTINGS_UPDATED',
      entityType: 'platform_settings',
      entityId: req.params.key,
      ipAddress: req.ip,
    });

    res.json({ setting: saved });
  } catch (error) {
    console.error('Save platform setting failed:', error);
    res.status(500).json({ error: 'Failed to save platform settings.' });
  }
});

superAdminRouter.patch('/tickets/:id', async (req: AuthedRequest, res) => {
  try {
    const { status } = req.body as { status?: string };
    const [updated] = await db
      .update(supportTickets)
      .set({ status: status || 'resolved' })
      .where(eq(supportTickets.id, req.params.id))
      .returning();
    res.json({ ticket: updated });
  } catch (error) {
    console.error('Update ticket failed:', error);
    res.status(500).json({ error: 'Failed to update support ticket.' });
  }
});

superAdminRouter.get('/backup-export', async (req: AuthedRequest, res) => {
  try {
    const [agencyList, planList, auditList] = await Promise.all([
      db.select().from(agencies),
      db.select().from(subscriptionPlans),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(100),
    ]);
    await recordAuditLog({
      agencyId: req.session!.agencyId,
      actorUserId: req.session!.userId,
      action: 'PLATFORM_BACKUP_EXPORT',
      entityType: 'platform',
      metadata: { agencies: agencyList.length, plans: planList.length },
      ipAddress: req.ip,
    });
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="propvault-platform-snapshot.json"');
    res.send(JSON.stringify({ exportedAt: new Date().toISOString(), agencies: agencyList, plans: planList, auditLogs: auditList }, null, 2));
  } catch (error) {
    console.error('Backup export failed:', error);
    res.status(500).json({ error: 'Failed to export platform backup.' });
  }
});
