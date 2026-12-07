import { AudioSettings, TabId } from '../audio/types';
import {
  enqueueOperation,
  QueuedOperation,
  reconcileSyncedOperations,
  sanitizeForOfflineStorage,
} from './syncQueue';

export interface PersistedAudioBinary {
  id: string;
  fileName: string;
  sampleRate: number;
  duration: number;
  channels: Float32Array[];
}

export interface PersistedProjectMeta {
  id: string;
  audioId: string;
  fileName: string;
  trimStart: number;
  trimEnd: number;
  settings: AudioSettings;
  activePreset: string;
  activeTab: TabId;
  updatedAt: number;
}

export interface PersistedStudioProject extends PersistedAudioBinary {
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
const DB_VERSION = 2;
const STORE_PROJECT = 'active_project';
const STORE_AUDIO_BIN = 'audio_binary';
const STORE_PROJECT_META = 'project_meta';
const STORE_QUEUE = 'sync_queue';
const STORE_META = 'sync_meta';
const ACTIVE_KEY = 'current';
const QUEUE_KEY = 'pending';
const META_KEY = 'state';

let dbPromise: Promise<IDBDatabase> | null = null;

function openStudioDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const name of [
        STORE_PROJECT,
        STORE_AUDIO_BIN,
        STORE_PROJECT_META,
        STORE_QUEUE,
        STORE_META,
      ]) {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name);
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error('Failed to open IndexedDB'));
    };
  });
  return dbPromise;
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


async function idbPut<T>(storeName: string, key: string, value: T): Promise<void> {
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


export async function saveAudioBinaryOffline(binary: PersistedAudioBinary): Promise<void> {
  try {
    await idbPut(STORE_AUDIO_BIN, ACTIVE_KEY, binary);
  } catch {
    // Gracefully skip if storage quota exceeded or private browsing blocks IDB
  }
}

export async function saveProjectMetaOffline(meta: PersistedProjectMeta): Promise<void> {
  try {
    const safeMeta: PersistedProjectMeta = {
      ...meta,
      settings: sanitizeForOfflineStorage(
        meta.settings as unknown as Record<string, unknown>,
      ) as unknown as AudioSettings,
    };
    await idbPut(STORE_PROJECT_META, ACTIVE_KEY, safeMeta);
  } catch {
    // Gracefully skip if storage quota exceeded
  }
}

export async function loadActiveProjectOffline(): Promise<PersistedStudioProject | null> {
  try {
    const [bin, meta] = await Promise.all([
      idbGet<PersistedAudioBinary>(STORE_AUDIO_BIN, ACTIVE_KEY),
      idbGet<PersistedProjectMeta>(STORE_PROJECT_META, ACTIVE_KEY),
    ]);
    if (bin && meta) {
      return {
        ...bin,
        trimStart: meta.trimStart,
        trimEnd: meta.trimEnd,
        settings: meta.settings,
        activePreset: meta.activePreset,
        activeTab: meta.activeTab,
        updatedAt: meta.updatedAt,
      };
    }
    // Fallback for v1 records
    return await idbGet<PersistedStudioProject>(STORE_PROJECT, ACTIVE_KEY);
  } catch {
    return null;
  }
}

export async function clearActiveProjectOffline(): Promise<void> {
  try {
    await Promise.all([
      idbDelete(STORE_AUDIO_BIN, ACTIVE_KEY),
      idbDelete(STORE_PROJECT_META, ACTIVE_KEY),
      idbDelete(STORE_PROJECT, ACTIVE_KEY),
    ]);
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
    await idbPut(STORE_QUEUE, QUEUE_KEY, updated);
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

  const syncedIds = new Set<string>(queue.map((op) => op.id));
  const remaining = reconcileSyncedOperations(queue, syncedIds);
  const nextMeta: StudioMetaState = {
    lastSyncedAt: Date.now(),
    syncedCount: prevMeta.syncedCount + syncedIds.size,
  };

  try {
    await idbPut(STORE_QUEUE, QUEUE_KEY, remaining);
    await idbPut(STORE_META, META_KEY, nextMeta);
  } catch {
    // Ignore storage write error
  }

  return { remaining, meta: nextMeta };
}
