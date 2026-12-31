import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adminLogout } from '../src/lib/admin-api';
import { registrationTransition } from '../src/lib/event-status';

test('registration actions follow the API lifecycle and never reopen inactive events', () => {
  assert.equal(registrationTransition('PUBLISHED'), 'REGISTRATION_OPEN');
  assert.equal(registrationTransition('REGISTRATION_OPEN'), 'REGISTRATION_CLOSED');
  for (const status of [
    'DRAFT',
    'REGISTRATION_CLOSED',
    'ONGOING',
    'COMPLETED',
    'CANCELLED',
    'UNKNOWN'
  ]) {
    assert.equal(registrationTransition(status), null, status);
  }
});

test('logout sends the session cookie to the existing invalidation endpoint', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    assert.equal(url, '/api/v1/auth/logout');
    assert.equal(options.method, 'POST');
    assert.equal(options.credentials, 'include');
    assert.equal(options.cache, 'no-store');
    return new Response(JSON.stringify({ message: 'Logged out successfully' }));
  });
  await adminLogout();
});

test('failed logout is reported so the UI does not pretend the session was cleared', async (t) => {
  t.mock.method(
    globalThis,
    'fetch',
    async () => new Response(JSON.stringify({ message: 'Unavailable' }), { status: 503 })
  );
  await assert.rejects(adminLogout(), /Unavailable/);
});

test('draft publishing is explicit and completed/cancelled events have no lifecycle action', async () => {
  const { lifecycleActions } = await import('../src/lib/event-status');
  assert.deepEqual(lifecycleActions('COMPLETED'), []);
  assert.deepEqual(lifecycleActions('CANCELLED'), []);
  assert.ok(lifecycleActions('DRAFT').some((action) => action.status === 'PUBLISHED'));
  assert.ok(!lifecycleActions('DRAFT').some((action) => action.status === 'REGISTRATION_OPEN'));
  assert.ok(!lifecycleActions('PUBLISHED').some((action) => action.status === 'COMPLETED'));
});
