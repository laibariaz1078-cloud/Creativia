const EDITOR_ENTITLEMENTS = Object.freeze({
  advancedEffects: 'advancedEffects',
  advancedLayers: 'advancedLayers',
  canvasSize: 'advancedEditor',
  premiumFonts: 'premiumFonts',
  premiumTemplates: 'premiumTemplates',
  resumeSections: 'advancedEditor',
  stickers: 'advancedEditor',
});

function hasEntitlement(entitlements, feature) {
  const accessKey = EDITOR_ENTITLEMENTS[feature];
  return Boolean(accessKey);
}

module.exports = { EDITOR_ENTITLEMENTS, hasEntitlement };
