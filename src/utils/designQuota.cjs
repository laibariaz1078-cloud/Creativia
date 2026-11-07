function countUniqueDesigns(designs) {
  return new Set(designs.map((design) => design.id)).size;
}

function assertCanSaveDesign(savedCount, isPro, isNew, limit = 5) {
  if (!isNew || isPro || savedCount < limit) return;
  const error = new Error(`The Free plan saves up to ${limit} designs. Upgrade to Pro for unlimited local designs.`);
  error.code = 'DESIGN_LIMIT_REACHED';
  throw error;
}

module.exports = { assertCanSaveDesign, countUniqueDesigns };
