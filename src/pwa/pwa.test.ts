import test from 'node:test';
import assert from 'node:assert/strict';
import {
  enqueueOperation,
  QueuedOperation,
  reconcileSyncedOperations,
  sanitizeForOfflineStorage,
} from './syncQueue';

test('enqueueOperation deduplicates operations sharing the same dedupeKey', () => {
  const initial: QueuedOperation[] = [];
  const first = enqueueOperation(initial, {
    id: 'op-1',
    dedupeKey: 'project:current',
    type: 'save_project',
    payload: { activePreset: 'الأصلي' },
    createdAt: 1000,
  });
  assert.equal(first.length, 1);

  const second = enqueueOperation(first, {
    id: 'op-2',
    dedupeKey: 'project:current',
    type: 'save_project',
    payload: { activePreset: 'روبوت' },
    createdAt: 2000,
  });
  assert.equal(second.length, 1);
  assert.equal(second[0].id, 'op-2');
  assert.equal(second[0].payload.activePreset, 'روبوت');
});

test('reconcileSyncedOperations removes only acknowledged operations', () => {
  const q: QueuedOperation[] = [
    { id: '1', dedupeKey: 'a', type: 'save_project', payload: {}, createdAt: 1, attempts: 0 },
    { id: '2', dedupeKey: 'b', type: 'record_export', payload: {}, createdAt: 2, attempts: 0 },
  ];
  const remaining = reconcileSyncedOperations(q, new Set(['1']));
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].id, '2');
});

test('sanitizeForOfflineStorage strips sensitive keys recursively', () => {
  const unsafe = {
    fileName: 'voice.mp3',
    password: 'secret-password',
    token: 'jwt-123',
    nested: {
      secret: 'nested-secret',
      preset: 'صوت نقي',
    },
  };
  const safe = sanitizeForOfflineStorage(unsafe);
  assert.equal(safe.fileName, 'voice.mp3');
  assert.equal('password' in safe, false);
  assert.equal('token' in safe, false);
  assert.equal((safe.nested as Record<string, unknown>).preset, 'صوت نقي');
  assert.equal('secret' in (safe.nested as Record<string, unknown>), false);
});
