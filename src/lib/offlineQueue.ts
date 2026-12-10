import { apiFetch } from './api';

export interface OfflineQueueItem {
  id: string;
  type: 'field_note' | 'property_draft' | 'gps_checkin';
  createdAt: string;
  label: string;
  payload: Record<string, unknown>;
}

const DB_NAME = 'propvault-field-offline';
const STORE_NAME = 'sync_queue';
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function enqueueOfflineItem(item: Omit<OfflineQueueItem, 'id' | 'createdAt'>): Promise<OfflineQueueItem> {
  const fullItem: OfflineQueueItem = {
    ...item,
    id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
  };
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(fullItem);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return fullItem;
}

export async function listOfflineItems(): Promise<OfflineQueueItem[]> {
  if (typeof indexedDB === 'undefined') return [];
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve((req.result as OfflineQueueItem[]) || []);
    req.onerror = () => reject(req.error);
  });
}

export async function removeOfflineItems(ids: string[]): Promise<void> {
  if (!ids.length) return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    for (const id of ids) store.delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function flushOfflineQueue(): Promise<{ synced: number; remaining: number }> {
  const items = await listOfflineItems();
  if (!items.length) return { synced: 0, remaining: 0 };

  const res = await apiFetch<{ ok: boolean; syncedIds: string[] }>('/api/v1/crm/agent/sync', {
    method: 'POST',
    body: JSON.stringify({ items }),
  });

  if (res.syncedIds?.length) {
    await removeOfflineItems(res.syncedIds);
  }
  const after = await listOfflineItems();
  return { synced: res.syncedIds?.length || 0, remaining: after.length };
}
