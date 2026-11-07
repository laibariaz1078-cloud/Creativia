const assert = require('node:assert/strict');
const { test } = require('node:test');
const { enqueueToast, removeToast } = require('./toastQueue.cjs');

test('consecutive notifications remain queued in order and dismiss independently', () => {
  const first = { id: 1, message: 'Saved' };
  const second = { id: 2, message: 'Copied' };
  let queue = enqueueToast([], first);
  queue = enqueueToast(queue, second);

  assert.deepEqual(queue, [first, second]);
  assert.deepEqual(removeToast(queue, first.id), [second]);
});

test('toast queue remains bounded during notification bursts', () => {
  let queue = [];
  for (let id = 1; id <= 25; id += 1) {
    queue = enqueueToast(queue, { id, message: String(id) });
  }

  assert.equal(queue.length, 20);
  assert.equal(queue[0].id, 6);
  assert.equal(queue[queue.length - 1].id, 25);
});
