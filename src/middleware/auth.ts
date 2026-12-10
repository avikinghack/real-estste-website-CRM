import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { agencies, auditLogs, roles, users } from '../db/schema.ts';

// Runtime-safe JWT secret from env with ephemeral fallback (never hardcoded)
const JWT_SECRET =
  process.env['JWT_SECRET'] && process.env['JWT_SECRET'].length >= 16
    ? process.env['JWT_SECRET']
    : crypto.randomBytes(32).toString('hex');

export const SESSION_COOKIE_NAME = 'pv_session';

export interface RolePermissions {
  scope: 'all' | 'team' | 'own';
  isSuperAdmin?: boolean;
  canManageUsers?: boolean;
  canApproveListings?: boolean;
  canManageFinance?: boolean;
  canExportData?: boolean;
  canDeleteRecords?: boolean;
  canManageSettings?: boolean;
  modules?: string[];
}

export interface SessionContext {
  userId: string;
  agencyId: string;
  agencySlug: string;
  agencyName: string;
  roleId: string;
  roleName: string;
  teamId: string | null;
  email: string;
  fullName: string;
  permissions: RolePermissions;
  impersonatedBySuperAdminId?: string | null;
}

export interface AuthedRequest extends Request {
  session?: SessionContext;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function signSessionToken(payload: SessionContext): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '12h' });
}

export function verifySessionToken(token: string): SessionContext | null {
  try {
    return jwt.verify(token, JWT_SECRET) as SessionContext;
  } catch {
    return null;
  }
}

export function setSessionCookie(res: Response, token: string): void {
  const isProd = process.env['NODE_ENV'] === 'production' || Boolean(process.env['APP_URL']);
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'Max-Age=43200',
  ];
  if (isProd) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

export function clearSessionCookie(res: Response): void {
  const isProd = process.env['NODE_ENV'] === 'production' || Boolean(process.env['APP_URL']);
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (isProd) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

export async function buildSessionForUser(
  userId: string,
  impersonatedBySuperAdminId: string | null = null
): Promise<SessionContext | null> {
  const rows = await db
    .select({
      user: users,
      role: roles,
      agency: agencies,
    })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.id))
    .innerJoin(agencies, eq(users.agencyId, agencies.id))
    .where(eq(users.id, userId))
    .limit(1);

  if (!rows.length) return null;
  const { user, role, agency } = rows[0];
  const rawPerms = (role.permissions || {}) as Record<string, unknown>;
  const permissions: RolePermissions = {
    scope: (rawPerms['scope'] as 'all' | 'team' | 'own') || 'own',
    isSuperAdmin: Boolean(rawPerms['isSuperAdmin']) || role.name === 'Super Admin',
    canManageUsers: Boolean(rawPerms['canManageUsers']),
    canApproveListings: Boolean(rawPerms['canApproveListings']),
    canManageFinance: Boolean(rawPerms['canManageFinance']),
    canExportData: Boolean(rawPerms['canExportData']),
    canDeleteRecords: Boolean(rawPerms['canDeleteRecords']),
    canManageSettings: Boolean(rawPerms['canManageSettings']),
    modules: Array.isArray(rawPerms['modules']) ? (rawPerms['modules'] as string[]) : [],
  };

  return {
    userId: user.id,
    agencyId: agency.id,
    agencySlug: agency.slug,
    agencyName: agency.name,
    roleId: role.id,
    roleName: role.name,
    teamId: user.teamId,
    email: user.email,
    fullName: user.fullName,
    permissions,
    impersonatedBySuperAdminId,
  };
}

export async function syncFirebaseUser(uid: string, email: string, displayName?: string): Promise<SessionContext | null> {
  // Check if user already linked by firebaseUid or email
  const existingByUid = await db.select().from(users).where(eq(users.firebaseUid, uid)).limit(1);
  if (existingByUid.length) {
    return buildSessionForUser(existingByUid[0].id);
  }
  const existingByEmail = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (existingByEmail.length) {
    await db
      .update(users)
      .set({ firebaseUid: uid })
      .where(eq(users.id, existingByEmail[0].id));
    return buildSessionForUser(existingByEmail[0].id);
  }

  // Upsert into Aurelia Estates Dubai as Agency Admin (or Super Admin for platform owner email)
  const isOwner = email.toLowerCase() === 'souravavi12@gmail.com';
  const targetAgencySlug = isOwner ? 'propvault-platform' : 'aurelia-dubai';
  const targetRoleName = isOwner ? 'Super Admin' : 'Agency Admin';

  const agencyRows = await db.select().from(agencies).where(eq(agencies.slug, targetAgencySlug)).limit(1);
  if (!agencyRows.length) return null;
  const agency = agencyRows[0];

  const roleRows = await db.select().from(roles).where(eq(roles.agencyId, agency.id));
  const matchedRole = roleRows.find((r) => r.name === targetRoleName) || roleRows[0];
  if (!matchedRole) return null;

  const inserted = await db
    .insert(users)
    .values({
      agencyId: agency.id,
      roleId: matchedRole.id,
      firebaseUid: uid,
      fullName: displayName || email.split('@')[0],
      email,
      isActive: true,
    })
    .onConflictDoUpdate({
      target: users.firebaseUid,
      set: { email },
    })
    .returning();

  return buildSessionForUser(inserted[0].id);
}

export function verifyCsrfOnMutation(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }
  // Allow webhook endpoints and Bearer-authenticated calls
  if (req.path.startsWith('/api/v1/webhooks/') || req.headers.authorization?.startsWith('Bearer ')) {
    next();
    return;
  }
  const xrw = req.headers['x-requested-with'];
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host || '';
  if (xrw === 'XMLHttpRequest' || xrw === 'PropVault') {
    next();
    return;
  }
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        next();
        return;
      }
    } catch {
      // fall through
    }
  }
  // Same-origin fetch without Origin header (e.g., server tests)
  if (!origin) {
    next();
    return;
  }
  res.status(403).json({ error: 'CSRF validation failed: invalid request origin' });
}

export async function attachSession(req: AuthedRequest, _res: Response, next: NextFunction): Promise<void> {
  try {
    // 1. Check Authorization: Bearer (Firebase ID Token OR PropVault JWT)
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice('Bearer '.length).trim();
      if (token) {
        // First try local JWT (fast, no network)
        const jwtPayload = verifySessionToken(token);
        if (jwtPayload) {
          req.session = jwtPayload;
          next();
          return;
        }
        // Otherwise verify Firebase ID token
        try {
          const decoded = await adminAuth.verifyIdToken(token);
          const session = await syncFirebaseUser(decoded.uid, decoded.email || `${decoded.uid}@propvault.local`, decoded.name);
          if (session) {
            req.session = session;
            next();
            return;
          }
        } catch {
          // invalid token; continue unauthenticated
        }
      }
    }

    // 2. Check HttpOnly cookie
    const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
    if (cookieToken) {
      const decoded = verifySessionToken(cookieToken);
      if (decoded) {
        req.session = decoded;
        next();
        return;
      }
    }
  } catch (err) {
    console.error('Session resolution error:', err);
  }
  next();
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.session) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  next();
}

export function requireSuperAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.session) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  if (!req.session.permissions.isSuperAdmin && !req.session.impersonatedBySuperAdminId) {
    res.status(403).json({ error: 'Super Admin access required' });
    return;
  }
  next();
}

export function requirePermission(flag: keyof RolePermissions) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.session) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (req.session.permissions.isSuperAdmin || req.session.permissions[flag]) {
      next();
      return;
    }
    res.status(403).json({ error: `Permission denied: requires ${String(flag)}` });
  };
}

export async function recordAuditLog(params: {
  agencyId: string;
  actorUserId?: string | null;
  impersonatedBySuperAdminId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}): Promise<void> {
  try {
    await db.insert(auditLogs).values({
      agencyId: params.agencyId,
      actorUserId: params.actorUserId ?? null,
      impersonatedBySuperAdminId: params.impersonatedBySuperAdminId ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId ?? null,
      metadata: params.metadata ?? {},
      ipAddress: params.ipAddress ?? null,
    });
  } catch (error) {
    console.error('Failed to record audit log:', error);
  }
}
