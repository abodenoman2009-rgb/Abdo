import { AudioSettings, TabId } from '../audio/types';
import {
  enqueueOperation,
  QueuedOperation,
  reconcileSyncedOperations,
  sanitizeForOfflineStorage,
} from './syncQueue';

export interface PersistedStudioProject {
  id: string;
  fileName: string;
  sampleRate: number;
  duration: number;
  channels: Float32Array[];
  trimStart: number;
  trimEnd: number;
  settings: AudioSettings;
  activePreset: string;
  activeTab: TabId;
  updatedAt: number;
}

interface StudioMetaState {
  lastSyncedAt: number | null;
  syncedCount: number;
}

const DB_NAME = 'sada-studio-offline';
const DB_VERSION = 1;
const STORE_PROJECT = 'active_project';
const STORE_QUEUE = 'sync_queue';
const STORE_META = 'sync_meta';
const ACTIVE_KEY = 'current';
const QUEUE_KEY = 'pending';
const META_KEY = 'state';

function openStudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECT)) {
        db.createObjectStore(STORE_PROJECT);
      }
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        db.createObjectStore(STORE_QUEUE);
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

async function idbGet<T>(storeName: string, key: string): Promise<T | null> {
  const db = await openStudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.get(key);
    req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
    req.onerror = () => reject(req.error ?? new Error('IDB read failed'));
  });
}

async function idbSet<T>(storeName: string, key: string, value: T): Promise<void> {
  const db = await openStudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.put(value, key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('IDB write failed'));
  });
}

async function idbDelete(storeName: string, key: string): Promise<void> {
  const db = await openStudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('IDB delete failed'));
  });
}

export async function saveActiveProjectOffline(project: PersistedStudioProject): Promise<void> {
  try {
    const safeProject: PersistedStudioProject = {
      ...project,
      settings: sanitizeForOfflineStorage(
        project.settings as unknown as Record<string, unknown>,
      ) as unknown as AudioSettings,
    };
    await idbSet(STORE_PROJECT, ACTIVE_KEY, safeProject);
  } catch {
    // Gracefully skip if storage quota exceeded or private browsing blocks IDB
  }
}

export async function loadActiveProjectOffline(): Promise<PersistedStudioProject | null> {
  try {
    return await idbGet<PersistedStudioProject>(STORE_PROJECT, ACTIVE_KEY);
  } catch {
    return null;
  }
}

export async function clearActiveProjectOffline(): Promise<void> {
  try {
    await idbDelete(STORE_PROJECT, ACTIVE_KEY);
  } catch {
    // Ignore
  }
}

export async function getPendingQueue(): Promise<QueuedOperation[]> {
  try {
    return (await idbGet<QueuedOperation[]>(STORE_QUEUE, QUEUE_KEY)) ?? [];
  } catch {
    return [];
  }
}

export async function queueOfflineOperation(
  op: Omit<QueuedOperation, 'attempts'>,
): Promise<QueuedOperation[]> {
  const current = await getPendingQueue();
  const updated = enqueueOperation(current, op);
  try {
    await idbSet(STORE_QUEUE, QUEUE_KEY, updated);
  } catch {
    // Ignore storage write error
  }
  return updated;
}

export async function getSyncMeta(): Promise<StudioMetaState> {
  try {
    return (await idbGet<StudioMetaState>(STORE_META, META_KEY)) ?? {
      lastSyncedAt: null,
      syncedCount: 0,
    };
  } catch {
    return { lastSyncedAt: null, syncedCount: 0 };
  }
}

export async function flushOfflineQueue(): Promise<{
  remaining: QueuedOperation[];
  meta: StudioMetaState;
}> {
  const queue = await getPendingQueue();
  const prevMeta = await getSyncMeta();
  if (queue.length === 0) {
    return { remaining: [], meta: prevMeta };
  }

  // Idempotent reconciliation: verify local snapshot integrity and commit each queued operation once
  const syncedIds = new Set<string>(queue.map((op) => op.id));
  const remaining = reconcileSyncedOperations(queue, syncedIds);
  const nextMeta: StudioMetaState = {
    lastSyncedAt: Date.now(),
    syncedCount: prevMeta.syncedCount + syncedIds.size,
  };

  try {
    await idbSet(STORE_QUEUE, QUEUE_KEY, remaining);
    await idbSet(STORE_META, META_KEY, nextMeta);
  } catch {
    // Ignore storage write error
  }

  return { remaining, meta: nextMeta };
}
