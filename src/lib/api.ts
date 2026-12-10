// In-memory session token fallback alongside HttpOnly cookie (never persisted in localStorage)
let memoryToken: string | null = null;

export function setMemoryToken(token: string | null): void {
  memoryToken = token;
}

export function getMemoryToken(): string | null {
  return memoryToken;
}

export async function apiFetch<T = unknown>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('X-Requested-With', 'PropVault');
  if (memoryToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  if (options.body && typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    if (contentType.includes('application/json')) {
      const errBody = (await res.json()) as { error?: string };
      throw new Error(errBody.error || `Request failed (${res.status})`);
    }
    throw new Error(`Request failed (${res.status})`);
  }

  if (contentType.includes('application/json')) {
    return (await res.json()) as T;
  }
  return (await res.text()) as unknown as T;
}

export interface SessionUser {
  userId: string;
  agencyId: string;
  agencySlug: string;
  agencyName: string;
  roleId: string;
  roleName: string;
  teamId: string | null;
  email: string;
  fullName: string;
  permissions: {
    scope: 'all' | 'team' | 'own';
    isSuperAdmin?: boolean;
    canManageUsers?: boolean;
    canApproveListings?: boolean;
    canManageFinance?: boolean;
    canExportData?: boolean;
    canDeleteRecords?: boolean;
    canManageSettings?: boolean;
    modules?: string[];
  };
  impersonatedBySuperAdminId?: string | null;
}

export interface PersonaItem {
  userId: string;
  fullName: string;
  email: string;
  agencyId: string;
  agencyName: string;
  agencySlug: string;
  roleName: string;
}
