const assert = require('node:assert/strict');
const { test } = require('node:test');
const { isProfilePhotoReferenced, mergeProfile } = require('./profileData');

test('account identity fills profile fields while guest details remain as fallback', () => {
  const merged = mergeProfile({
    name: 'Locally Saved Name',
    email: 'local@example.com',
    phone: '555-0100',
    jobTitle: 'Designer',
    photoUri: 'file:///profile.png',
    accountSyncPending: false,
    accountSyncUserId: null,
  }, {
    name: 'Account Name',
    email: 'account@example.com',
  });

  assert.deepEqual(merged, {
    name: 'Account Name',
    email: 'account@example.com',
    phone: '555-0100',
    jobTitle: 'Designer',
    photoUri: 'file:///profile.png',
    accountSyncPending: false,
    accountSyncUserId: null,
  });
});

test('empty account fields never erase existing local profile data', () => {
  const local = {
    name: 'Saved Name',
    email: 'saved@example.com',
    phone: '555-0199',
    jobTitle: 'Writer',
    photoUri: 'file:///saved.png',
    accountSyncPending: false,
    accountSyncUserId: null,
  };

  assert.deepEqual(mergeProfile(local, {
    name: '',
    email: '   ',
    phone: null,
    jobTitle: '',
  }), { ...local, accountSyncPending: false, accountSyncUserId: null });
});

test('missing local profile and account properties produce safe empty fields', () => {
  assert.deepEqual(mergeProfile(), {
    name: '',
    email: '',
    phone: '',
    jobTitle: '',
    photoUri: '',
    accountSyncPending: false,
    accountSyncUserId: null,
  });
});

test('locally saved phone and job title remain authoritative when accounts contain older values', () => {
  const merged = mergeProfile({
    phone: 'local phone',
    jobTitle: 'Local title',
  }, {
    phone: 'older account phone',
    jobTitle: 'Older account title',
  });

  assert.equal(merged.phone, 'local phone');
  assert.equal(merged.jobTitle, 'Local title');
});

test('pending local profile sync remains associated with its original account', () => {
  const merged = mergeProfile({
    name: 'Locally Saved Name',
    email: 'local@example.com',
    phone: 'local phone',
    jobTitle: 'Local title',
    accountSyncPending: true,
    accountSyncUserId: 'original-user-id',
  }, {
    name: 'Other Account Name',
    email: 'other@example.com',
  });

  assert.equal(merged.accountSyncPending, true);
  assert.equal(merged.accountSyncUserId, 'original-user-id');
  assert.equal(merged.name, 'Other Account Name');
  assert.equal(merged.email, 'other@example.com');
  assert.equal(merged.phone, 'local phone');
  assert.equal(merged.jobTitle, 'Local title');
});

test('profile photo stays on disk while a saved design references it', () => {
  const photoUri = 'file:///media/profile.png';
  assert.equal(isProfilePhotoReferenced(photoUri, [
    { elements: [{ type: 'image', uri: photoUri }] },
  ]), true);
  assert.equal(isProfilePhotoReferenced(photoUri, [
    { elements: [{ type: 'image', uri: 'file:///media/other.png' }] },
  ]), false);
  assert.equal(isProfilePhotoReferenced(photoUri, []), false);
});
