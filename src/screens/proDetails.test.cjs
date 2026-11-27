const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const root = path.resolve(__dirname, '../..');
const profile = readFileSync(path.join(__dirname, 'ProfileScreen.js'), 'utf8');
const details = readFileSync(path.join(__dirname, 'ProDetailsScreen.js'), 'utf8');
const navigator = readFileSync(path.join(root, 'src/navigation/AppNavigator.js'), 'utf8');

test('Profile shows a compact current plan card followed by the Pro Details shortcut', () => {
  const currentPlanCard = profile.slice(profile.indexOf('accessibilityLabel={`Current plan:'), profile.indexOf('accessibilityLabel="Pro Details'));
  assert.match(currentPlanCard, /<Text style=\{styles\.shortcutTitle\}>Current plan<\/Text>/);
  assert.match(currentPlanCard, /<Text style=\{styles\.shortcutSubtitle\}>\{currentPlan\}<\/Text>/);
  assert.doesNotMatch(currentPlanCard, /Subscription status|Billing period|Started on:|Expires on:|Renewal:/);
  assert.match(profile, /accessibilityLabel="Pro Details, View your subscription information"/);
  assert.match(profile, /navigation\.navigate\('ProDetails'\)/);
});

test('Pro Details route has a native-stack title and uses authenticated server entitlements', () => {
  assert.match(navigator, /import ProDetails from '\.\.\/screens\/ProDetailsScreen'/);
  assert.match(navigator, /<Stack\.Screen name="ProDetails" component=\{ProDetails\} options=\{\{ title: 'Pro Details' \}\} \/>/);
  assert.match(details, /authApi\.getSubscriptionEntitlements\(\)/);
  assert.match(details, /Please log in again to view your subscription details/);
  assert.match(details, /const isPro = entitlements\?\.plan === 'pro'/);
  assert.doesNotMatch(details, /label="Price"|formatPrice\(serverPlan/);
  assert.doesNotMatch(details, /\$10|\$99|AsyncStorage|@react-native-async-storage/);
});

test('Pro Details handles loading, retry, Free upgrade, Stripe management, and Profile tabs', () => {
  assert.match(details, /ActivityIndicator/);
  assert.match(details, /onPress=\{loadDetails\}/);
  assert.match(details, /navigation\.navigate\('Subscription', \{ selectedPlan: 'monthly' \}\)/);
  assert.match(details, /subscription\?\.provider === 'stripe'/);
  assert.match(details, /navigation\.navigate\('Account'\)/);
  assert.match(details, /<BottomTabs navigation=\{navigation\} active="Profile" \/>/);
  for (const label of [
    'Current plan',
    'Subscription type',
    'Subscription status',
    'Subscription start date',
    'Current billing period',
    'Renewal status',
  ]) {
    assert.ok(details.includes(`label="${label}"`), `Expected a ${label} detail row`);
  }
  assert.doesNotMatch(details, /<DetailRow label="Price"/);
});
