async function persistDesign({ design, readAll, writeAll, makeId, assertCanCreate }) {
  const list = await readAll();
  let id = design.id;
  if (id == null || id === '') {
    do {
      id = makeId();
    } while (list.some((item) => item.id === id));
  }

  const existing = list.findIndex((item) => item.id === id);
  assertCanCreate(list, existing < 0);
  const saved = { ...design, id, updatedAt: Date.now() };
  if (existing >= 0) list[existing] = saved;
  else list.push(saved);
  await writeAll(list);
  return saved;
}

async function saveDesignWithFeedback({ design, persist, notify }) {
  const saved = await persist(design);
  notify('Design saved successfully!');
  return saved;
}

async function saveLatestDesignWithFeedback({ getDesign, persist, notify }) {
  let design;
  let saved;
  do {
    design = getDesign();
    if (!design) throw new Error('There is no active design to save.');
    saved = await persist(design);
  } while (getDesign() !== design);
  notify('Design saved successfully!');
  return saved;
}

function createSerialQueue() {
  let queue = Promise.resolve();
  return function serialize(callback) {
    const result = queue.then(callback, callback);
    queue = result.then(() => undefined, () => undefined);
    return result;
  };
}

module.exports = {
  createSerialQueue,
  persistDesign,
  saveDesignWithFeedback,
  saveLatestDesignWithFeedback,
};
