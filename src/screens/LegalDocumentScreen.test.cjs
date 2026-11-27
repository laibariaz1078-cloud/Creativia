const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const { test } = require('node:test');
const babel = require('@babel/core');

const filename = path.join(__dirname, 'LegalDocumentScreen.js');
const source = fs.readFileSync(filename, 'utf8');
const compiled = babel.transformSync(source, {
  filename,
  plugins: [
    require.resolve('@babel/plugin-transform-react-jsx'),
    require.resolve('@babel/plugin-transform-modules-commonjs'),
  ],
}).code;

function createScreenHarness() {
  let hookIndex = 0;
  const hooks = [];
  let layoutAnimations = 0;
  const React = {
    createElement(type, props, ...children) {
      const elementProps = { ...props, children };
      return typeof type === 'function'
        ? type(elementProps)
        : { type, props: elementProps };
    },
    useState(initialValue) {
      const index = hookIndex++;
      if (!(index in hooks)) hooks[index] = initialValue;
      return [hooks[index], (next) => {
        hooks[index] = typeof next === 'function' ? next(hooks[index]) : next;
      }];
    },
  };
  const reactNative = {
    Alert: { alert() {} },
    LayoutAnimation: { Presets: { easeInEaseOut: {} }, configureNext() { layoutAnimations += 1; } },
    Platform: { OS: 'android' },
    ScrollView: 'ScrollView',
    Text: 'Text',
    UIManager: { setLayoutAnimationEnabledExperimental() {} },
    View: 'View',
  };
  const sections = [
    { title: 'Complete policy section', paragraphs: ['Complete original policy paragraph.'] },
  ];
  const mocks = {
    react: React,
    'react-native': reactNative,
    '@react-native-async-storage/async-storage': {},
    '../components/ui': {
      C: { card: '#fff', border: '#ddd', text: '#111', muted: '#666', primary: '#24324A', accent: '#5B5BD6' },
      Primary: (props) => React.createElement('PrimaryButton', props),
      RADIUS: { lg: 16, md: 12 },
      SPACE: { md: 16, sm: 12, xs: 8, xxs: 4, xl: 32 },
      TYPE: { body: 14, bodyEmphasis: 16, caption: 12, section: 20, title: 26 },
    },
    '../config/legalDocuments': {
      LEGAL_EFFECTIVE_DATE: 'November 6, 2026',
      LEGAL_VERSION: '2026-11-06',
      PRIVACY_SECTIONS: sections,
      TERMS_SECTIONS: sections,
    },
    '../storage/privacyAcknowledgement.cjs': { acknowledgePolicy: async () => {} },
  };
  const screenModule = new Module(filename, module);
  screenModule.filename = filename;
  screenModule.paths = Module._nodeModulePaths(__dirname);
  const originalRequire = Module.prototype.require;
  Module.prototype.require = function (request) {
    return Object.hasOwn(mocks, request) ? mocks[request] : originalRequire.call(this, request);
  };
  try {
    screenModule._compile(compiled, filename);
  } finally {
    Module.prototype.require = originalRequire;
  }
  const Screen = screenModule.exports.default;
  return {
    render(routeName) {
      hookIndex = 0;
      return Screen({ route: { name: routeName }, navigation: { replace() {} } });
    },
    get layoutAnimations() { return layoutAnimations; },
  };
}

function findAll(node, type, results = []) {
  if (Array.isArray(node)) {
    for (const child of node) findAll(child, type, results);
    return results;
  }
  if (!node || typeof node !== 'object') return results;
  if (node.type === type) results.push(node);
  for (const child of node.props?.children || []) findAll(child, type, results);
  return results;
}

function textContent(node) {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textContent).join(' ');
  if (!node || typeof node !== 'object') return '';
  return (node.props?.children || []).map(textContent).join(' ');
}

test('Privacy Policy toggles between compact summary and complete policy', () => {
  const harness = createScreenHarness();
  let tree = harness.render('PrivacyPolicy');
  let content = textContent(tree);
  assert.match(content, /Privacy Policy/);
  assert.match(content, /CustomApp Studio/);
  assert.match(content, /2026-11-06/);
  assert.match(content, /Privacy at a glance/);
  assert.doesNotMatch(content, /Complete original policy paragraph/);
  assert.equal(findAll(tree, 'ScrollView').length, 1);

  let button = findAll(tree, 'PrimaryButton')[0];
  assert.equal(button.props.title, 'Read More');
  button.props.onPress();
  tree = harness.render('PrivacyPolicy');
  content = textContent(tree);
  assert.match(content, /Complete original policy paragraph/);
  button = findAll(tree, 'PrimaryButton')[0];
  assert.equal(button.props.title, 'Read Less');
  assert.equal(harness.layoutAnimations, 1);

  button.props.onPress();
  tree = harness.render('PrivacyPolicy');
  assert.doesNotMatch(textContent(tree), /Complete original policy paragraph/);
  assert.equal(findAll(tree, 'PrimaryButton')[0].props.title, 'Read More');
  assert.equal(harness.layoutAnimations, 2);
});

test('first-launch acknowledgement and Terms keep their existing full-text presentation', () => {
  const harness = createScreenHarness();
  const acknowledgement = harness.render('PrivacyAcknowledgement');
  assert.match(textContent(acknowledgement), /Complete original policy paragraph/);
  assert.equal(findAll(acknowledgement, 'PrimaryButton').length, 1);
  assert.equal(findAll(acknowledgement, 'PrimaryButton')[0].props.title, 'I have read and acknowledge the Privacy Policy');

  const terms = harness.render('TermsConditions');
  assert.match(textContent(terms), /Complete original policy paragraph/);
  assert.equal(findAll(terms, 'PrimaryButton').length, 0);
});
