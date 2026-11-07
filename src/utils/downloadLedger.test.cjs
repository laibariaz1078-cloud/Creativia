const assert = require('node:assert/strict');
const { test } = require('node:test');
const { finish, getUsage, reserve } = require('./downloadLedger.cjs');

function emptyLedger() {
  return { completed: {}, reservations: {} };
}

function completeOne(ledger, id, now) {
  const reserved = reserve(ledger, id, now).ledger;
  return finish(reserved, id, true, now).ledger;
}

test('download usage follows UTC calendar months', () => {
  const ledger = {
    completed: {
      earlier: { month: '2026-10', completedAt: '2026-10-31T23:59:59.000Z' },
      current: { month: '2026-11', completedAt: '2026-11-01T00:00:00.000Z' },
    },
    reservations: {},
  };
  assert.equal(getUsage(ledger, new Date('2026-11-01T00:00:00.000Z')).completed, 1);
  assert.equal(getUsage(ledger, new Date('2026-12-01T00:00:00.000Z')).completed, 0);
});

test('failed export releases its reservation without consuming allowance', () => {
  const now = new Date('2026-11-05T00:00:00.000Z');
  const reserved = reserve(emptyLedger(), 'first-request-id', now);
  const failed = finish(reserved.ledger, 'first-request-id', false, now);
  assert.equal(getUsage(failed.ledger, now).completed, 0);
  assert.equal(getUsage(failed.ledger, now).reserved, 0);
  assert.equal(reserve(failed.ledger, 'second-request-id', now).result.remaining, 9);
});

test('repeated reservation and completion requests count only once', () => {
  const now = new Date('2026-11-05T00:00:00.000Z');
  const first = reserve(emptyLedger(), 'same-request-id', now);
  const repeatedReservation = reserve(first.ledger, 'same-request-id', now);
  const completed = finish(repeatedReservation.ledger, 'same-request-id', true, now);
  const repeatedCompletion = finish(completed.ledger, 'same-request-id', true, now);
  assert.equal(repeatedReservation.result.idempotent, true);
  assert.equal(repeatedCompletion.result.idempotent, true);
  assert.equal(getUsage(repeatedCompletion.ledger, now).completed, 1);
});

test('Free quota rejects an eleventh completion and an eleventh reservation', () => {
  const now = new Date('2026-11-05T00:00:00.000Z');
  let ledger = emptyLedger();
  for (let index = 0; index < 10; index += 1) ledger = completeOne(ledger, `download-${index}`, now);
  assert.equal(getUsage(ledger, now).remaining, 0);
  assert.throws(() => reserve(ledger, 'eleventh-download', now), { code: 'DOWNLOAD_LIMIT_REACHED' });
});

test('active reservations prevent parallel requests exceeding the quota and expire safely', () => {
  const now = new Date('2026-11-05T00:00:00.000Z');
  let ledger = emptyLedger();
  for (let index = 0; index < 10; index += 1) {
    ledger = reserve(ledger, `pending-${index}`, now).ledger;
  }
  assert.equal(getUsage(ledger, now).remaining, 0);
  assert.throws(() => reserve(ledger, 'blocked-pending', now), { code: 'DOWNLOAD_LIMIT_REACHED' });
  assert.equal(getUsage(ledger, new Date(now.getTime() + 31 * 60 * 1000)).remaining, 10);
});

test('an expired reservation cannot be completed as a successful download', () => {
  const now = new Date('2026-11-05T00:00:00.000Z');
  const pending = reserve(emptyLedger(), 'expired-request', now).ledger;
  const afterExpiry = new Date(now.getTime() + 31 * 60 * 1000);
  assert.throws(() => finish(pending, 'expired-request', true, afterExpiry), { code: 'DOWNLOAD_RESERVATION_EXPIRED' });
  assert.equal(getUsage(pending, afterExpiry).completed, 0);
  assert.equal(reserve(pending, 'new-request', afterExpiry).result.status, 'reserved');
});
