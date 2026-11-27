let client;

const SECURE_STORE_CHUNK_PREFIX = 'cas-secure-store-chunked-v1:';
const SECURE_STORE_CHUNK_SIZE = 400;
const { getAuthStorage } = require('./authStorage.cjs');

function getCreateClient() {
  require('react-native-url-polyfill/auto');
  return require('@supabase/supabase-js').createClient;
}

function parseChunkMarker(value) {
  if (typeof value !== 'string' || !value.startsWith(SECURE_STORE_CHUNK_PREFIX)) return null;
  const marker = /^([A-Za-z0-9_-]+):([1-9]\d*)$/.exec(value.slice(SECURE_STORE_CHUNK_PREFIX.length));
  if (!marker) throw new Error('Stored Supabase session metadata is invalid.');
  const count = Number(marker[2]);
  if (!Number.isSafeInteger(count)) throw new Error('Stored Supabase session metadata is invalid.');
  return { generation: marker[1], count };
}

function getChunkKeyForGeneration(key, generation, index) {
  return `${key}.chunk.${generation}.${index}`;
}

async function removeChunks(secureStore, key, generation, count) {
  await Promise.all(
    Array.from({ length: count }, (_value, index) => (
      secureStore.deleteItemAsync(getChunkKeyForGeneration(key, generation, index))
    )),
  );
}

function createSecureStoreAdapter(secureStore) {
  return {
    async getItem(key) {
      const storedValue = await secureStore.getItemAsync(key);
      const marker = parseChunkMarker(storedValue);
      if (!marker) return storedValue;

      const chunks = await Promise.all(
        Array.from({ length: marker.count }, (_value, index) => (
          secureStore.getItemAsync(getChunkKeyForGeneration(key, marker.generation, index))
        )),
      );
      if (chunks.some((chunk) => chunk === null)) {
        throw new Error('Stored Supabase session is incomplete.');
      }
      return chunks.join('');
    },
    async setItem(key, value) {
      const previousValue = await secureStore.getItemAsync(key);
      const previousMarker = parseChunkMarker(previousValue);

      if (value.length <= SECURE_STORE_CHUNK_SIZE) {
        await secureStore.setItemAsync(key, value);
        if (previousMarker) {
          await removeChunks(secureStore, key, previousMarker.generation, previousMarker.count);
        }
        return;
      }

      const chunks = value.match(/[\s\S]{1,400}/g) || [];
      const generation = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      let writtenCount = 0;
      try {
        for (let index = 0; index < chunks.length; index += 1) {
          await secureStore.setItemAsync(getChunkKeyForGeneration(key, generation, index), chunks[index]);
          writtenCount += 1;
        }
        await secureStore.setItemAsync(key, `${SECURE_STORE_CHUNK_PREFIX}${generation}:${chunks.length}`);
      } catch (error) {
        await removeChunks(secureStore, key, generation, writtenCount);
        throw error;
      }

      if (previousMarker) await removeChunks(
        secureStore,
        key,
        previousMarker.generation,
        previousMarker.count,
      );
    },
    async removeItem(key) {
      const storedValue = await secureStore.getItemAsync(key);
      const marker = parseChunkMarker(storedValue);
      if (marker) await removeChunks(secureStore, key, marker.generation, marker.count);
      await secureStore.deleteItemAsync(key);
    },
  };
}

function createSupabaseClient({
  url,
  key,
  secureStore,
  platform,
  webStorage,
  clientFactory,
} = {}) {
  const projectUrl = typeof url === 'string' ? url.trim().replace(/\/+$/, '') : '';
  const publishableKey = typeof key === 'string' ? key.trim() : '';
  if (!projectUrl || !publishableKey) return null;
  if (!/^https:\/\/[^/\s]+$/i.test(projectUrl)) {
    throw new Error('Supabase project URL must be a valid HTTPS URL.');
  }

  const secure = getAuthStorage({ secureStore, platform, webStorage });
  const createClient = clientFactory || getCreateClient();
  return createClient(projectUrl, publishableKey, {
    auth: {
      storage: createSecureStoreAdapter(secure),
      autoRefreshToken: true,
      persistSession: true,
      flowType: 'pkce',
      detectSessionInUrl: false,
    },
  });
}

function getSupabaseClient() {
  if (!client) {
    client = createSupabaseClient({
      url: process.env.EXPO_PUBLIC_SUPABASE_URL,
      key: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    });
  }
  return client;
}

module.exports = {
  createSecureStoreAdapter,
  createSupabaseClient,
  getSupabaseClient,
};
