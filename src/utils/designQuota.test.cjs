const assert = require('node:assert/strict');
const { test } = require('node:test');
const { assertCanSaveDesign, countUniqueDesigns } = require('./designQuota.cjs');

test('Free accounts can create up to five local designs, while Pro is unlimited', () => {
  for (let count = 0; count < 5; count += 1) assert.doesNotThrow(() => assertCanSaveDesign(count, false, true));
  assert.throws(() => assertCanSaveDesign(5, false, true), { code: 'DESIGN_LIMIT_REACHED' });
  assert.doesNotThrow(() => assertCanSaveDesign(50, true, true));
});

test('over-limit existing designs remain editable without being deleted', () => {
  assert.doesNotThrow(() => assertCanSaveDesign(7, false, false));
});

test('local design quota counts each stable design ID once', () => {
  const designs = [
    { id: 'one' },
    { id: 'two' },
    { id: 'three' },
    { id: 'four' },
    { id: 'five' },
    { id: 'one' },
  ];
  assert.equal(countUniqueDesigns(designs), 5);
  assert.throws(() => assertCanSaveDesign(countUniqueDesigns(designs), false, true), {
    code: 'DESIGN_LIMIT_REACHED',
    message: /Upgrade to Pro/,
  });
});
