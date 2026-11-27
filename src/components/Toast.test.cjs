const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const root = path.resolve(__dirname, '../..');

test('toast context wraps navigation and editor consumes the shared provider', () => {
  const app = readFileSync(path.join(root, 'App.js'), 'utf8');
  const editor = readFileSync(path.join(__dirname, '../screens/DesignEditorScreen.js'), 'utf8');
  assert.match(app, /<ToastProvider>\s*<NavigationContainer(?:\s[^>]*)?>/);
  assert.match(editor, /const showToast = useToast\(\)/);
});

test('toast overlay is stacked above navigation and safe-area positioned', () => {
  const toast = readFileSync(path.join(__dirname, 'Toast.js'), 'utf8');
  assert.match(toast, /pointerEvents="box-none"/);
  assert.match(toast, /zIndex:\s*10000/);
  assert.match(toast, /elevation:\s*10000/);
  assert.match(toast, /useSafeAreaInsets/);
  assert.match(toast, /onPress=\{\(\) => dismissToast\(toast\.id\)\}/);
});

test('editor Save persists the latest design, remains in the editor, and reports failures', () => {
  const editor = readFileSync(path.join(root, 'src/screens/DesignEditorScreen.js'), 'utf8');
  assert.match(editor, /const operation = saveLatestDesignWithFeedback\(/);
  assert.match(editor, /getDesign: ed\.getCurrentDesign/);
  assert.match(editor, /const save = useCallback\(async \(\) => \{\s*try \{\s*await persistCurrentDesign\(\)/);
  assert.doesNotMatch(editor, /navigation\.replace\('Preview'/);
  assert.match(editor, /persistCurrentRef\.current = persistCurrentDesign/);
  assert.match(editor, /await persistCurrentRef\.current\(\)/);
  assert.match(editor, /showToast\('Unable to save design\. Please try again\.', 'error'\)/);
  assert.match(editor, /label=\{saving \? 'Saving' : 'Save'\} primary disabled=\{saving \|\| !hasDesign\}/);
  assert.match(editor, /if \(savePromise\.current\) return savePromise\.current/);
});

test('editor top bar contains only protected Back and Save actions', () => {
  const editor = readFileSync(path.join(root, 'src/screens/DesignEditorScreen.js'), 'utf8');
  assert.match(editor, /accessibilityLabel="Back" onPress=\{leave\}/);
  assert.match(editor, /headerRight: \(\) => \(\s*<EditorHeaderAction[^>]+label=\{saving \? 'Saving' : 'Save'\}/);
  assert.doesNotMatch(editor, /arrow-undo|arrow-redo|const undo =|const redo =/);
  assert.match(editor, /\.\.\.ed,/);
});

test('toast provider supports all notification variants and queues consecutive messages', () => {
  const toast = readFileSync(path.join(__dirname, 'Toast.js'), 'utf8');
  for (const variant of ['success', 'error', 'warning', 'info']) {
    assert.match(toast, new RegExp(`${variant}:\\s*\\{`));
  }
  assert.match(toast, /enqueueToast/);
});

test('toast provider stays available above app navigation', () => {
  const app = readFileSync(path.join(root, 'App.js'), 'utf8');
  assert.match(app, /<ToastProvider>\s*<NavigationContainer(?:\s[^>]*)?>/);
});
