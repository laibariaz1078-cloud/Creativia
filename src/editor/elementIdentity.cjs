function normalizeElementIds(design, makeId) {
  if (!Array.isArray(design?.elements)) return design;

  const usedIds = new Set();
  let changed = false;
  const elements = design.elements.map((element) => {
    if (!element || typeof element !== 'object') return element;
    const currentId = element.id;
    if (currentId !== undefined && currentId !== null && currentId !== '' && !usedIds.has(currentId)) {
      usedIds.add(currentId);
      return element;
    }

    let id;
    do {
      id = makeId();
    } while (id === undefined || id === null || id === '' || usedIds.has(id));
    usedIds.add(id);
    changed = true;
    return { ...element, id };
  });

  return changed ? { ...design, elements } : design;
}

module.exports = { normalizeElementIds };
