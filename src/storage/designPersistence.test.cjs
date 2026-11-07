const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  createSerialQueue,
  persistDesign,
  saveDesignWithFeedback,
  saveLatestDesignWithFeedback,
} = require('./designPersistence.cjs');

function makeStore(initial) {
  let data = JSON.stringify(initial);
  return {
    get raw() { return data; },
    async readAll() { return JSON.parse(data); },
    async writeAll(list) { data = JSON.stringify(list); },
  };
}

test('persists new design and updates an existing design by its stable ID', async () => {
  const original = { id: 'existing-id', name: 'Old', elements: [{ id: 'element-1' }] };
  const store = makeStore([original, { id: 'unrelated-id', name: 'Keep me' }]);
  const saved = await persistDesign({
    design: { ...original, name: 'Updated', elements: [{ id: 'element-2' }] },
    readAll: store.readAll,
    writeAll: store.writeAll,
    makeId: () => 'new-id',
    assertCanCreate: (_list, isNew) => assert.equal(isNew, false),
  });
  assert.equal(saved.id, 'existing-id');
  assert.deepEqual(JSON.parse(store.raw), [
    { ...saved },
    { id: 'unrelated-id', name: 'Keep me' },
  ]);
});

test('generates a distinct stable ID for new designs and resolves only after persistence', async () => {
  const store = makeStore([{ id: 'collision', name: 'Existing' }]);
  let attempts = 0;
  let persisted = false;
  const saved = await persistDesign({
    design: { id: null, name: 'New design', elements: [] },
    readAll: store.readAll,
    async writeAll(list) {
      await store.writeAll(list);
      persisted = true;
    },
    makeId: () => (++attempts === 1 ? 'collision' : 'new-unique-id'),
    assertCanCreate: (_list, isNew) => assert.equal(isNew, true),
  });
  assert.equal(saved.id, 'new-unique-id');
  assert.equal(persisted, true);
  assert.equal(JSON.parse(store.raw).length, 2);
});

test('repeated saves update one My Designs record instead of creating duplicates', async () => {
  const store = makeStore([]);
  const persist = (design) => persistDesign({
    design,
    readAll: store.readAll,
    writeAll: store.writeAll,
    makeId: () => 'stable-new-id',
    assertCanCreate: () => {},
  });
  const first = await persist({ id: 'stable-new-id', name: 'Draft', elements: [] });
  const second = await persist({ ...first, name: 'Updated draft' });
  const designs = await store.readAll();

  assert.equal(second.id, first.id);
  assert.equal(designs.length, 1);
  assert.equal(designs[0].name, 'Updated draft');
});

test('failed storage write rejects and does not report a saved toast', async () => {
  const toastMessages = [];
  const saveError = new Error('device storage unavailable');
  await assert.rejects(saveDesignWithFeedback({
    design: { id: 'id-1', name: 'Design' },
    persist: () => persistDesign({
      design: { id: 'id-1', name: 'Design' },
      readAll: async () => [],
      writeAll: async () => { throw saveError; },
      makeId: () => 'unused',
      assertCanCreate: () => {},
    }),
    notify: (message) => toastMessages.push(message),
  }), saveError);
  assert.deepEqual(toastMessages, []);
});

test('shows save toast only after persistent storage succeeds', async () => {
  const events = [];
  const savedDesign = { id: 'saved-id', name: 'Portfolio' };
  const result = await saveDesignWithFeedback({
    design: savedDesign,
    persist: async (design) => {
      events.push('persist-start');
      await Promise.resolve();
      events.push('persist-complete');
      return design;
    },
    notify: (message) => events.push(message),
  });
  assert.equal(result, savedDesign);
  assert.deepEqual(events, [
    'persist-start',
    'persist-complete',
    'Design saved successfully!',
  ]);
});

test('save returns only after persisted edits can be reopened', async () => {
  const store = makeStore([{ id: 'existing-id', name: 'Draft', elements: [{ id: 'text-1', text: 'Old text' }] }]);
  const saved = await saveDesignWithFeedback({
    design: { id: 'existing-id', name: 'Draft', elements: [{ id: 'text-1', text: 'Saved text' }] },
    persist: (design) => persistDesign({
      design,
      readAll: store.readAll,
      writeAll: store.writeAll,
      makeId: () => 'unused',
      assertCanCreate: (_list, isNew) => assert.equal(isNew, false),
    }),
    notify: () => {},
  });
  const reopened = (await store.readAll()).find((design) => design.id === saved.id);
  assert.equal(reopened.elements[0].text, 'Saved text');
});

test('concurrent persistence operations execute in order and never overlap', async () => {
  const serialize = createSerialQueue();
  const events = [];
  let releaseFirst;
  const first = serialize(() => new Promise((resolve) => {
    events.push('first-start');
    releaseFirst = () => {
      events.push('first-finish');
      resolve();
    };
  }));
  const second = serialize(async () => { events.push('second'); });

  await Promise.resolve();
  assert.deepEqual(events, ['first-start']);
  releaseFirst();
  await Promise.all([first, second]);
  assert.deepEqual(events, ['first-start', 'first-finish', 'second']);
});

test('a failed persistence operation does not block later queued writes', async () => {
  const serialize = createSerialQueue();
  const expectedError = new Error('write failed');
  const failed = serialize(async () => { throw expectedError; });
  const recovered = serialize(async () => 'saved');

  await assert.rejects(failed, expectedError);
  assert.equal(await recovered, 'saved');
});

test('save waits for edits made during an in-flight write and preserves legacy properties', async () => {
  const legacy = { sourceVersion: 1, customMetadata: { keep: true } };
  const store = makeStore([{
    id: 'existing-id',
    name: 'Draft',
    ...legacy,
    elements: [{ id: 'text-1', text: 'Before' }],
  }]);
  let latest = {
    id: 'existing-id',
    name: 'Draft',
    ...legacy,
    background: { color: '#ffffff' },
    elements: [{ id: 'text-1', text: 'First edit' }],
  };
  let writes = 0;
  const notifications = [];
  const saved = await saveLatestDesignWithFeedback({
    getDesign: () => latest,
    async persist(design) {
      writes += 1;
      const persisted = await persistDesign({
        design,
        readAll: store.readAll,
        writeAll: store.writeAll,
        makeId: () => 'unused',
        assertCanCreate: (_list, isNew) => assert.equal(isNew, false),
      });
      if (writes === 1) {
        latest = {
          ...design,
          elements: [{ id: 'text-1', text: 'Latest edit' }],
          background: { color: '#123456' },
        };
        return persisted;
      }
      return persisted;
    },
    notify: (message) => notifications.push(message),
  });

  const reopened = (await store.readAll()).find((design) => design.id === saved.id);
  assert.equal(writes, 2);
  assert.equal(reopened.elements[0].text, 'Latest edit');
  assert.equal(reopened.background.color, '#123456');
  assert.deepEqual(reopened.customMetadata, legacy.customMetadata);
  assert.equal(reopened.sourceVersion, legacy.sourceVersion);
  assert.deepEqual(notifications, ['Design saved successfully!']);
});

test('latest-save flow rejects empty state and does not report success', async () => {
  const notifications = [];
  await assert.rejects(saveLatestDesignWithFeedback({
    getDesign: () => null,
    persist: async (design) => design,
    notify: (message) => notifications.push(message),
  }), /There is no active design to save/);
  assert.deepEqual(notifications, []);
});
