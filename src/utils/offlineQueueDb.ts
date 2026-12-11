import type { OfflineQueueItem, OfflineQueueItemType } from '../types';

const DB_NAME = 'campuslink_offline_queue_db';
const STORE_NAME = 'offline_queue';
const SYNCED_IDS_KEY = 'campuslink_synced_client_ids_v1';
const DB_VERSION = 1;

const memoryQueue = new Map<string, OfflineQueueItem>();

function getSyncedIdSet(): Set<string> {
  try {
    const raw = localStorage.getItem(SYNCED_IDS_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return new Set(arr as string[]);
    }
  } catch {
    // ignore
  }
  return new Set();
}

function addSyncedId(clientId: string): void {
  const set = getSyncedIdSet();
  set.add(clientId);
  try {
    // Keep bounded to last 500 IDs for localStorage hygiene
    const arr = Array.from(set).slice(-500);
    localStorage.setItem(SYNCED_IDS_KEY, JSON.stringify(arr));
  } catch {
    // ignore
  }
}

function openQueueDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('INDEXEDDB_UNAVAILABLE'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'clientId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IDB_QUEUE_OPEN_FAILED'));
  });
}

export function createOfflineClientId(prefix = 'cli'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function getAllQueueItems(): Promise<OfflineQueueItem[]> {
  try {
    const db = await openQueueDB();
    const items = await new Promise<OfflineQueueItem[]>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as OfflineQueueItem[]) || []);
      req.onerror = () => resolve(Array.from(memoryQueue.values()));
    });
    db.close();
    return items.sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
  } catch {
    return Array.from(memoryQueue.values()).sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
  }
}

export async function getPendingQueueItems(): Promise<OfflineQueueItem[]> {
  const all = await getAllQueueItems();
  return all.filter((i) => i.status === 'Pending sync');
}

export async function enqueueOfflineItem(input: {
  clientId?: string;
  type: OfflineQueueItemType;
  ticketId: string;
  payload: Record<string, unknown>;
}): Promise<{ added: boolean; item: OfflineQueueItem }> {
  const clientId = input.clientId || createOfflineClientId(input.type);
  const syncedSet = getSyncedIdSet();

  const existingAll = await getAllQueueItems();
  const existing = existingAll.find((i) => i.clientId === clientId);
  if (existing || syncedSet.has(clientId)) {
    return {
      added: false,
      item: existing ?? {
        clientId,
        type: input.type,
        ticketId: input.ticketId,
        payload: input.payload,
        createdAt: new Date().toISOString(),
        status: 'Synced',
        retryCount: 0,
        nextRetryAt: 0,
      },
    };
  }

  const item: OfflineQueueItem = {
    clientId,
    type: input.type,
    ticketId: input.ticketId,
    payload: input.payload,
    createdAt: new Date().toISOString(),
    status: 'Pending sync',
    retryCount: 0,
    nextRetryAt: 0,
  };

  memoryQueue.set(clientId, item);

  try {
    const db = await openQueueDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('IDB_QUEUE_PUT_FAILED'));
    });
    db.close();
  } catch {
    // memoryQueue already updated
  }

  return { added: true, item };
}

export async function markQueueItemSynced(clientId: string): Promise<void> {
  addSyncedId(clientId);
  const existingMem = memoryQueue.get(clientId);
  if (existingMem) {
    memoryQueue.set(clientId, { ...existingMem, status: 'Synced' });
  }

  try {
    const db = await openQueueDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(clientId);
      getReq.onsuccess = () => {
        const rec = getReq.result as OfflineQueueItem | undefined;
        if (rec) {
          store.put({ ...rec, status: 'Synced' });
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function markQueueItemRetry(
  clientId: string,
  errorMsg: string
): Promise<OfflineQueueItem | null> {
  const all = await getAllQueueItems();
  const existing = all.find((i) => i.clientId === clientId);
  if (!existing || existing.status === 'Synced') return null;

  const nextRetry = existing.retryCount + 1;
  const backoffMs = Math.min(60_000, 1000 * Math.pow(2, nextRetry));
  const updated: OfflineQueueItem = {
    ...existing,
    retryCount: nextRetry,
    nextRetryAt: Date.now() + backoffMs,
    lastError: errorMsg,
  };

  memoryQueue.set(clientId, updated);
  try {
    const db = await openQueueDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(updated);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // ignore
  }
  return updated;
}

export async function clearOfflineQueue(): Promise<void> {
  memoryQueue.clear();
  try {
    localStorage.removeItem(SYNCED_IDS_KEY);
  } catch {
    // ignore
  }
  try {
    const db = await openQueueDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // ignore
  }
}
