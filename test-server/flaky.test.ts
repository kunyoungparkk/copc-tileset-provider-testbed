import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFlakyGate } from './flaky.ts';

test('the first ask for a range in a session is the failing one', () => {
  const gate = createFlakyGate();
  assert.equal(gate.firstAttempt('a', 'bytes=0-588'), true);
  assert.equal(gate.firstAttempt('a', 'bytes=0-588'), false);
});

test('ranges and sessions are counted separately', () => {
  const gate = createFlakyGate();
  gate.firstAttempt('a', 'bytes=0-588');
  assert.equal(gate.firstAttempt('a', 'bytes=589-999'), true);
  assert.equal(gate.firstAttempt('b', 'bytes=0-588'), true);
});
