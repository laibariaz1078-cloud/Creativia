const DEFAULT_PROFILE = {
  name: '',
  email: '',
  phone: '',
  jobTitle: '',
  photoUri: '',
  accountSyncPending: false,
  accountSyncUserId: null,
};

function nonEmpty(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function mergeProfile(localProfile = {}, account = {}) {
  const local = { ...DEFAULT_PROFILE, ...localProfile };
  return {
    ...DEFAULT_PROFILE,
    ...local,
    name: nonEmpty(account.name) ? account.name : local.name,
    email: nonEmpty(account.email) ? account.email : local.email,
    phone: nonEmpty(local.phone) ? local.phone : (account.phone || ''),
    jobTitle: nonEmpty(local.jobTitle) ? local.jobTitle : (account.jobTitle || ''),
    photoUri: local.photoUri,
    accountSyncPending: local.accountSyncPending === true,
  };
}

function isProfilePhotoReferenced(photoUri, designs) {
  if (!photoUri || !Array.isArray(designs)) return false;
  return designs.some((design) => Array.isArray(design.elements)
    && design.elements.some((element) => element.type === 'image' && element.uri === photoUri));
}

module.exports = { isProfilePhotoReferenced, mergeProfile };
