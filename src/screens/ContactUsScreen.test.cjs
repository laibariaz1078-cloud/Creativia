const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const root = path.resolve(__dirname, '../..');
const screen = readFileSync(path.join(__dirname, 'ContactUsScreen.js'), 'utf8');
const navigator = readFileSync(path.join(root, 'src/navigation/AppNavigator.js'), 'utf8');

test('Contact Us is a single screen route with only the email and message fields', () => {
  assert.equal((navigator.match(/name="ContactUs"/g) || []).length, 1);
  assert.match(navigator, /import ContactUs from '\.\.\/screens\/ContactUsScreen'/);
  assert.match(screen, /accessibilityLabel="Your email address"/);
  assert.match(screen, /accessibilityLabel="Support message"/);
  assert.match(screen, /disabled=\{!email\.trim\(\) \|\| !message\.trim\(\)\}/);
  assert.match(screen, /title="Read the FAQ"/);
  assert.match(screen, /title="What can I ask about\?"/);
});

test('Contact Us opens a prefilled email draft without a backend request', () => {
  assert.match(screen, /Linking\.canOpenURL\(mailtoUrl\)/);
  assert.match(screen, /Linking\.openURL\(mailtoUrl\)/);
  assert.match(screen, /encodeURIComponent\('CustomApp Studio Support'\)/);
  assert.match(screen, /Reply to: \$\{cleanEmail\}/);
  assert.match(screen, /No email app found on this device/);
  assert.match(screen, /Opening your email app/);
  assert.doesNotMatch(screen, /fetch\(|axios|EXPO_PUBLIC_API_URL|api\/client|sendSupportMessage|getSupportConfig|not configured/i);
  assert.doesNotMatch(screen, /setEmail\(''\)|setMessage\(''\)/);
});
