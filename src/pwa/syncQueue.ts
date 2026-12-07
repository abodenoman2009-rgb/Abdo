export type SyncOperationType = 'save_project' | 'save_settings' | 'record_export';

export interface QueuedOperation {
  id: string;
  dedupeKey: string;
  type: SyncOperationType;
  payload: Record<string, unknown>;
  createdAt: number;
  attempts: number;
}

const FORBIDDEN_KEYS = new Set([
  'password',
  'passcode',
  'token',
  'accessToken',
  'refreshToken',
  'secret',
  'apiKey',
  'authorization',
  'cookie',
]);

export function sanitizeForOfflineStorage<T extends Record<string, unknown>>(obj: T): T {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (FORBIDDEN_KEYS.has(key)) continue;
    if (value && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Float32Array)) {
      clean[key] = sanitizeForOfflineStorage(value as Record<string, unknown>);
    } else {
      clean[key] = value;
    }
  }
  return clean as T;
}

export function enqueueOperation(
  queue: ReadonlyArray<QueuedOperation>,
  incoming: Omit<QueuedOperation, 'attempts'>,
): QueuedOperation[] {
  const sanitizedPayload = sanitizeForOfflineStorage(incoming.payload);
  const existingIdx = queue.findIndex((item) => item.dedupeKey === incoming.dedupeKey);

  if (existingIdx >= 0) {
    const next = [...queue];
    next[existingIdx] = {
      ...incoming,
      payload: sanitizedPayload,
      attempts: queue[existingIdx].attempts,
    };
    return next;
  }

  return [
    ...queue,
    {
      ...incoming,
      payload: sanitizedPayload,
      attempts: 0,
    },
  ];
}

export function reconcileSyncedOperations(
  queue: ReadonlyArray<QueuedOperation>,
  syncedIds: ReadonlySet<string>,
): QueuedOperation[] {
  return queue.filter((op) => !syncedIds.has(op.id));
}
