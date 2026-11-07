const assert = require('node:assert/strict');
const { test } = require('node:test');
const { EDITOR_ENTITLEMENTS, hasEntitlement } = require('./entitlements.cjs');

test('all known editor features are available to Free users and guests', () => {
  const free = { access: { advancedEditor: false, advancedLayers: false, advancedEffects: false, premiumFonts: false, premiumTemplates: false } };
  for (const feature of Object.keys(EDITOR_ENTITLEMENTS)) {
    assert.equal(hasEntitlement(free, feature), true);
    assert.equal(hasEntitlement(null, feature), true);
  }
  assert.equal(hasEntitlement({}, 'unknownFeature'), false);
  assert.equal(EDITOR_ENTITLEMENTS.resumeSections, 'advancedEditor');
});
