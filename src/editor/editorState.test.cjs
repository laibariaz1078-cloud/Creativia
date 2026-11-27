const assert = require('node:assert/strict');
const { test } = require('node:test');
const { MAX_HISTORY, canRedo, canUndo, patchElement, reduceEditorState } = require('./editorState.cjs');
const { getTextInputValue } = require('./textInputValue.cjs');
const { normalizeElementIds } = require('./elementIdentity.cjs');

const original = {
  id: 'design-1',
  name: 'Draft',
  width: 400,
  background: { color: '#ffffff' },
  elements: [
    { id: 'text-1', type: 'text', text: 'Original', x: 10, y: 20, w: 100, h: 30, fontSize: 16, color: '#000000' },
    { id: 'shape-1', type: 'shape', x: 5, y: 8, w: 20, h: 20, bg: '#ff0000' },
    { id: 'image-1', type: 'image', x: 30, y: 40, w: 80, h: 60 },
  ],
};

function update(state, type, change) {
  return reduceEditorState(state, { type, update: change });
}

function replaceText(design, text) {
  return {
    ...design,
    elements: design.elements.map((element) => element.id === 'text-1' ? { ...element, text } : element),
  };
}

test('text input value supports current and legacy text element shapes', () => {
  assert.equal(getTextInputValue({
    id: 'current',
    type: 'text',
    text: 'Editable text',
    fontSize: 16,
    fontFamily: 'System',
  }), 'Editable text');
  assert.equal(getTextInputValue({
    id: 'legacy',
    type: 'text',
    text: 'Legacy text',
  }), 'Legacy text');
  assert.equal(getTextInputValue({
    id: 'missing-optionals',
    type: 'text',
    text: 'Still editable',
    locked: false,
    visible: true,
  }), 'Still editable');
  assert.equal(getTextInputValue({ id: 'missing-text', type: 'text' }), '');
  assert.equal(getTextInputValue({ id: 'null-text', type: 'text', text: null }), '');
  assert.equal(getTextInputValue({ id: 'numeric-text', type: 'text', text: 123 }), '123');
  assert.equal(getTextInputValue({ id: 'object-text', type: 'text', text: { content: 'ignored' } }), '');
});

test('editing legacy text leaves element IDs and historical properties intact', () => {
  const legacyElement = {
    id: 'legacy-text',
    type: 'text',
    text: 'Before',
    x: 10,
    y: 20,
    width: 140,
    customMetadata: { source: 'old-template' },
  };
  let state = reduceEditorState(null, {
    type: 'init',
    design: { ...original, elements: [legacyElement] },
  });
  state = reduceEditorState(state, {
    type: 'live',
    update: (design) => ({
      ...design,
      elements: design.elements.map((element) => element.id === 'legacy-text'
        ? { ...element, text: 'After' }
        : element),
    }),
  });

  const [updated] = state.present.elements;
  assert.equal(getTextInputValue(updated), 'After');
  assert.equal(updated.id, legacyElement.id);
  assert.equal(updated.width, legacyElement.width);
  assert.deepEqual(updated.customMetadata, legacyElement.customMetadata);
  assert.equal(updated.fontSize, undefined);
  assert.equal(updated.fontFamily, undefined);
});

test('editor assigns unique stable IDs only to legacy elements missing or duplicating IDs', () => {
  const existing = { id: 'existing-id', type: 'text', text: 'Keep this ID' };
  const missingId = { type: 'text', text: 'Legacy without an ID', historical: true };
  const duplicateId = { id: 'existing-id', type: 'text', text: 'Duplicate ID' };
  const design = { ...original, elements: [existing, missingId, duplicateId] };
  let nextId = 0;
  const normalized = normalizeElementIds(design, () => `generated-${++nextId}`);

  assert.equal(normalized.elements[0].id, 'existing-id');
  assert.equal(normalized.elements[1].id, 'generated-1');
  assert.equal(normalized.elements[2].id, 'generated-2');
  assert.equal(new Set(normalized.elements.map((element) => element.id)).size, 3);
  assert.equal(normalized.elements[1].historical, true);
  assert.equal(normalized.elements[1].text, missingId.text);
  assert.strictEqual(normalizeElementIds({ ...original, elements: [existing] }, () => 'unused').elements[0], existing);
});

test('rapid text changes form one history entry and preserve formatting and position', () => {
  let state = reduceEditorState(null, { type: 'init', design: original });
  state = reduceEditorState(state, { type: 'begin' });
  state = update(state, 'live', (design) => replaceText(design, 'E'));
  state = update(state, 'live', (design) => replaceText(design, 'Edited'));
  state = update(state, 'live', (design) => replaceText(design, 'Edited text'));
  state = reduceEditorState(state, { type: 'end' });

  assert.equal(state.past.length, 1);
  assert.equal(state.present.elements[0].text, 'Edited text');
  assert.equal(state.present.elements[0].fontSize, 16);
  assert.equal(state.present.elements[0].x, 10);
  assert.equal(canUndo(state), true);

  state = reduceEditorState(state, { type: 'undo' });
  assert.equal(state.present.elements[0].text, 'Original');
  state = reduceEditorState(state, { type: 'redo' });
  assert.equal(state.present.elements[0].text, 'Edited text');
});

test('live text changes start and commit history without a focus-time begin action', () => {
  let state = reduceEditorState(null, { type: 'init', design: original });
  state = update(state, 'live', (design) => replaceText(design, 'Typed text'));
  state = reduceEditorState(state, { type: 'end' });

  assert.equal(state.present.elements[0].text, 'Typed text');
  assert.equal(state.past.length, 1);
  state = reduceEditorState(state, { type: 'undo' });
  assert.equal(state.present.elements[0].text, 'Original');
});

test('undo and redo restore committed element movement without duplicate entries', () => {
  let state = reduceEditorState(null, { type: 'init', design: original });
  state = reduceEditorState(state, { type: 'begin' });
  state = update(state, 'live', (design) => ({
    ...design,
    elements: design.elements.map((element) => element.id === 'shape-1' ? { ...element, x: 45 } : element),
  }));
  state = reduceEditorState(state, { type: 'end' });
  assert.equal(state.past.length, 1);

  state = reduceEditorState(state, { type: 'undo' });
  assert.equal(state.present.elements[1].x, 5);
  state = reduceEditorState(state, { type: 'redo' });
  assert.equal(state.present.elements[1].x, 45);
  assert.equal(state.past.length, 1);
});

test('moving a grouped contact icon also moves its text by the same offset', () => {
  const design = {
    elements: [
      { id: 'phone-icon', type: 'text', x: 10, y: 20, groupId: 'phone' },
      { id: 'phone-value', type: 'text', x: 28, y: 16, groupId: 'phone' },
      { id: 'email-value', type: 'text', x: 28, y: 40, groupId: 'email' },
    ],
  };

  const moved = patchElement(design, 'phone-icon', { x: 15, y: 24 });
  assert.deepEqual(
    moved.elements.map(({ x, y }) => ({ x, y })),
    [{ x: 15, y: 24 }, { x: 33, y: 20 }, { x: 28, y: 40 }],
  );
  assert.deepEqual(
    design.elements.map(({ x, y }) => ({ x, y })),
    [{ x: 10, y: 20 }, { x: 28, y: 16 }, { x: 28, y: 40 }],
  );
});

test('clearing an optional grouped contact hides its vector icon', () => {
  const design = {
    elements: [
      { id: 'website-icon', type: 'text', text: 'globe', groupId: 'website', groupRole: 'contact-icon', visible: true },
      { id: 'website-value', type: 'text', text: 'www.company.com', groupId: 'website', groupRole: 'contact-value', visible: true },
    ],
  };

  const cleared = patchElement(design, 'website-value', { text: '  ' });
  assert.equal(cleared.elements[0].visible, false);
  assert.equal(cleared.elements[1].text, '  ');
  assert.equal(design.elements[0].visible, true);
});

test('AI-style commit during a live transaction creates one complete Undo entry', () => {
  let state = reduceEditorState(null, { type: 'init', design: original });
  state = update(state, 'live', (design) => replaceText(design, 'Typing'));
  state = update(state, 'commit', (design) => replaceText(design, 'AI applied text'));

  assert.equal(state.past.length, 1);
  assert.equal(state.past[0].elements[0].text, 'Original');
  assert.equal(state.present.elements[0].text, 'AI applied text');
  assert.equal(state.transaction, null);
});

test('a new live modification clears redo history', () => {
  let state = reduceEditorState(null, { type: 'init', design: original });
  state = update(state, 'commit', (design) => replaceText(design, 'First'));
  state = reduceEditorState(state, { type: 'undo' });
  assert.equal(canRedo(state), true);

  state = update(state, 'live', (design) => replaceText(design, 'New branch'));
  assert.equal(state.future.length, 0);
  assert.equal(canRedo(state), false);
  state = reduceEditorState(state, { type: 'end' });
  assert.equal(canRedo(state), false);
});

test('background and image source updates are undoable and redoable document changes', () => {
  let state = reduceEditorState(null, { type: 'init', design: original });
  state = update(state, 'commit', (design) => ({
    ...design,
    background: { ...design.background, color: '#123456' },
  }));
  state = update(state, 'commit', (design) => ({
    ...design,
    elements: design.elements.map((element) => element.id === 'image-1'
      ? { ...element, uri: 'file:///media/replacement.png' }
      : element),
  }));

  assert.equal(state.present.background.color, '#123456');
  assert.equal(state.present.elements[2].uri, 'file:///media/replacement.png');

  state = reduceEditorState(state, { type: 'undo' });
  assert.equal(state.present.elements[2].uri, undefined);
  assert.equal(state.present.background.color, '#123456');
  state = reduceEditorState(state, { type: 'undo' });
  assert.equal(state.present.background.color, '#ffffff');
  state = reduceEditorState(state, { type: 'redo' });
  state = reduceEditorState(state, { type: 'redo' });
  assert.equal(state.present.background.color, '#123456');
  assert.equal(state.present.elements[2].uri, 'file:///media/replacement.png');
});

test('a new edit after undo clears redo history', () => {
  let state = reduceEditorState(null, { type: 'init', design: original });
  state = update(state, 'commit', (design) => ({ ...design, name: 'First edit' }));
  state = reduceEditorState(state, { type: 'undo' });
  assert.equal(canRedo(state), true);

  state = update(state, 'commit', (design) => ({ ...design, name: 'Replacement edit' }));
  assert.equal(state.present.name, 'Replacement edit');
  assert.equal(canRedo(state), false);
  assert.deepEqual(state.future, []);
});

test('undo during an active text transaction restores its baseline once', () => {
  let state = reduceEditorState(null, { type: 'init', design: original });
  state = reduceEditorState(state, { type: 'begin' });
  state = update(state, 'live', (design) => replaceText(design, 'Unsaved'));
  state = reduceEditorState(state, { type: 'undo' });

  assert.equal(state.present.elements[0].text, 'Original');
  assert.equal(state.past.length, 0);
  assert.equal(canUndo(state), false);
  assert.equal(canRedo(state), true);
});

test('initializing another design resets history and active transactions', () => {
  let state = reduceEditorState(null, { type: 'init', design: original });
  state = update(state, 'commit', (design) => ({ ...design, name: 'Edited' }));
  state = reduceEditorState(state, { type: 'begin' });
  state = reduceEditorState(state, { type: 'init', design: { ...original, id: 'design-2' } });

  assert.equal(state.present.id, 'design-2');
  assert.deepEqual(state.past, []);
  assert.deepEqual(state.future, []);
  assert.equal(state.transaction, null);
  assert.equal(canUndo(state), false);
});

test('history remains bounded while preserving stable design and element properties', () => {
  let state = reduceEditorState(null, { type: 'init', design: original });
  for (let index = 0; index < MAX_HISTORY + 10; index += 1) {
    state = update(state, 'commit', (design) => ({ ...design, name: `Edit ${index}` }));
  }

  assert.equal(state.past.length, MAX_HISTORY);
  assert.equal(state.present.id, original.id);
  assert.equal(state.present.elements[0].fontSize, original.elements[0].fontSize);
});
