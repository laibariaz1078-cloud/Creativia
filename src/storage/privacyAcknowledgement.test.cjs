const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const {
  PRIVACY_ACKNOWLEDGEMENT_KEY,
  acknowledgePolicy,
  getLocalDataKeysToClear,
  getPrivacyLaunchRoute,
  isAcknowledgementRequired,
} = require('./privacyAcknowledgement.cjs');

function makeStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    async getItem(key) { return values.get(key) ?? null; },
    async setItem(key, value) { values.set(key, value); },
  };
}

test('requires acknowledgement on first launch and stores the accepted policy version', async () => {
  const storage = makeStorage();
  assert.equal(await isAcknowledgementRequired(storage, '2026-11-06'), true);
  assert.equal(await getPrivacyLaunchRoute(storage, '2026-11-06'), 'PrivacyAcknowledgement');

  await acknowledgePolicy(storage, '2026-11-06');
  assert.equal(storage.values.get(PRIVACY_ACKNOWLEDGEMENT_KEY), '2026-11-06');
  assert.equal(await isAcknowledgementRequired(storage, '2026-11-06'), false);
  assert.equal(await getPrivacyLaunchRoute(storage, '2026-11-06'), 'Home');
});

test('requires acknowledgement again when the policy version changes', async () => {
  const storage = makeStorage({ [PRIVACY_ACKNOWLEDGEMENT_KEY]: '2026-11-06' });
  assert.equal(await isAcknowledgementRequired(storage, '2026-11-06'), false);
  assert.equal(await isAcknowledgementRequired(storage, '2026-12-01'), true);
  assert.equal(await getPrivacyLaunchRoute(storage, '2026-12-01'), 'PrivacyAcknowledgement');
});

test('local data clearing preserves policy acknowledgement and Settings keeps legal links', () => {
  assert.deepEqual(getLocalDataKeysToClear([
    'cas.designs.v1',
    PRIVACY_ACKNOWLEDGEMENT_KEY,
    'unrelated.key',
  ]), ['cas.designs.v1']);

  const projectRoot = path.resolve(__dirname, '../..');
  const settings = readFileSync(path.join(projectRoot, 'src/screens/SettingsScreen.js'), 'utf8');
  const links = readFileSync(path.join(projectRoot, 'src/components/InfoLinks.js'), 'utf8');
  const legalScreen = readFileSync(path.join(projectRoot, 'src/screens/LegalDocumentScreen.js'), 'utf8');
  assert.match(settings, /InfoLinks navigation=\{navigation\} title="Legal & Privacy" links=\{LEGAL_INFO_LINKS\}/);
  assert.match(links, /route: 'PrivacyPolicy', label: 'Privacy Policy'/);
  assert.match(links, /route: 'TermsConditions', label: 'Terms & Conditions'/);
  assert.match(legalScreen, /route\.name === 'PrivacyPolicy' \|\| route\.name === 'PrivacyAcknowledgement'/);
});

test('first-launch acknowledgement remains separate from unchecked registration consent', () => {
  const projectRoot = path.resolve(__dirname, '../..');
  const auth = readFileSync(path.join(projectRoot, 'src/screens/AuthScreen.js'), 'utf8');
  assert.match(auth, /const \[legalAccepted, setLegalAccepted\] = useState\(false\)/);
  assert.match(auth, /legalVersion: LEGAL_VERSION/);
});
