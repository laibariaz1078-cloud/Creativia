const assert = require('node:assert/strict');
const { test } = require('node:test');
const { goBackOrNavigate, shouldConfirmEditorExit } = require('./backNavigation');
const fs = require('node:fs');
const path = require('node:path');

test('back action returns to the previous route when possible', () => {
  const calls = [];
  const navigation = {
    canGoBack: () => true,
    goBack: () => calls.push('goBack'),
    navigate: (route) => calls.push(`navigate:${route}`),
  };
  goBackOrNavigate(navigation, 'MiniApps');
  assert.deepEqual(calls, ['goBack']);
});

test('back action uses the provided fallback when no previous route exists', () => {
  const calls = [];
  const navigation = {
    canGoBack: () => false,
    goBack: () => calls.push('goBack'),
    navigate: (route) => calls.push(`navigate:${route}`),
  };
  goBackOrNavigate(navigation, 'MiniApps');
  assert.deepEqual(calls, ['navigate:MiniApps']);
});

test('editor exit is blocked for unsaved edits unless the user confirmed or saved', () => {
  assert.equal(shouldConfirmEditorExit({ allowLeave: false, dirty: true }), true);
  assert.equal(shouldConfirmEditorExit({ allowLeave: false, dirty: false }), false);
  assert.equal(shouldConfirmEditorExit({ allowLeave: true, dirty: true }), false);
});

test('editor back handles hardware and header removal with save, discard, and continue choices', () => {
  const editor = fs.readFileSync(path.resolve(__dirname, '../screens/DesignEditorScreen.js'), 'utf8');
  assert.match(editor, /addListener\('beforeRemove'/);
  assert.match(editor, /Save and Leave/);
  assert.match(editor, /Discard Changes/);
  assert.match(editor, /Continue Editing/);
  assert.match(editor, /await persistCurrentRef\.current\(\)/);
  assert.match(editor, /navigation\.dispatch\(event\.data\.action\)/);
  assert.match(editor, /navigation\.replace\('MiniApps'\)/);
  assert.match(editor, /const savedDesign = initialDesign\?\.id \? await getDesign\(initialDesign\.id\) : null/);
  assert.match(editor, /showToast\('Unable to save design\. Please try again\.', 'error'\)/);
  assert.match(editor, /showToast\('Changes discarded'\)/);
  assert.match(editor, /accessibilityLabel="Back" onPress=\{leave\}/);
  assert.match(editor, /const leave = useCallback\(\(\) => \{\s*if \(navigation\.canGoBack\(\)\) navigation\.goBack\(\);\s*else navigation\.replace\('MiniApps'\)/);
  assert.match(editor, /persistCurrentRef\.current = persistCurrentDesign/);
  assert.match(editor, /initialDesignRef\.current = ed\.getCurrentDesign\(\)/);
});

test('opening a different editor document creates a distinct route and reloads state', () => {
  const navigator = fs.readFileSync(path.resolve(__dirname, 'AppNavigator.js'), 'utf8');
  const editor = fs.readFileSync(path.resolve(__dirname, '../screens/DesignEditorScreen.js'), 'utf8');
  assert.match(navigator, /getId=\{\(\{ params \}\) => params\?\.editorInstanceId \|\| params\?\.designId \|\| params\?\.templateId\}/);
  assert.match(editor, /route\.params\?\.designId, route\.params\?\.templateId, route\.params\?\.editorInstanceId/);
  for (const screen of ['TemplateGalleryScreen.js', 'MyDesignsScreen.js', 'SavedDesignPreviewScreen.js']) {
    const source = fs.readFileSync(path.resolve(__dirname, `../screens/${screen}`), 'utf8');
    assert.match(source, /editorInstanceId:\s*uid\(\)/);
  }
});

test('Android keyboard uses pan mode and editor text input keeps stable identity', () => {
  const panel = fs.readFileSync(path.resolve(__dirname, '../editor/PropertyPanel.js'), 'utf8');
  const editor = fs.readFileSync(path.resolve(__dirname, '../screens/DesignEditorScreen.js'), 'utf8');
  const appConfig = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../app.json'), 'utf8'));
  assert.equal(appConfig.expo.android.softwareKeyboardLayoutMode, 'pan');
  assert.match(panel, /key=\{`text-\$\{el\.id\}`\}/);
  assert.match(panel, /function TextContentInput\(/);
  assert.match(panel, /value=\{getTextInputValue\(element\)\}/);
  assert.match(panel, /live\(element\.id, \{ text \}\)/);
  assert.match(panel, /onBlur=\{end\}/);
  assert.match(editor, /const selectElement = useCallback\(\(elementId\) => setSel\(elementId\), \[\]\)/);
  assert.match(editor, /\}, \[navigation, leave, saving, hasDesign, save\]\)/);
  assert.match(editor, /normalizeElementIds\(loadedDesign, uid\)/);
  assert.match(editor, /normalizeElementIds\(savedDesign \|\| initialDesign, uid\)/);
  assert.doesNotMatch(editor, /navigation,\s*leave,\s*saving,\s*design,\s*save/);
  assert.doesNotMatch(editor, /Keyboard\.dismiss\(/);
  assert.doesNotMatch(panel, /logTextInputDiagnostic|console\.debug/);
  assert.doesNotMatch(editor, /logEditorKeyboardDiagnostic|console\.debug/);
});

test('all configured back fallbacks name registered app routes', () => {
  const navigator = fs.readFileSync(path.resolve(__dirname, 'AppNavigator.js'), 'utf8');
  for (const route of ['Home', 'MiniApps', 'MyDesigns']) {
    assert.match(navigator, new RegExp(`<Stack\\.Screen name="${route}"`));
  }
});
