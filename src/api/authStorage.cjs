function createBrowserStorageAdapter(storage) {
  if (!storage
      || typeof storage.getItem !== 'function'
      || typeof storage.setItem !== 'function'
      || typeof storage.removeItem !== 'function') {
    throw new Error('Browser storage is unavailable; authentication cannot be persisted.');
  }

  return {
    async getItemAsync(key) {
      return storage.getItem(key);
    },
    async setItemAsync(key, value) {
      storage.setItem(key, value);
    },
    async deleteItemAsync(key) {
      storage.removeItem(key);
    },
  };
}

function getAuthStorage({ secureStore, platform, webStorage } = {}) {
  if (secureStore) return secureStore;

  const runtimePlatform = platform || require('react-native').Platform.OS;
  if (runtimePlatform !== 'web') return require('expo-secure-store');

  const storage = webStorage || (typeof globalThis === 'undefined' ? null : globalThis.localStorage);
  return createBrowserStorageAdapter(storage);
}

module.exports = {
  createBrowserStorageAdapter,
  getAuthStorage,
};
