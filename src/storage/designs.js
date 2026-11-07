import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';
import { uid } from '../templates';
const downloadLedger = require('../utils/downloadLedger.cjs');
const { assertCanSaveDesign, countUniqueDesigns } = require('../utils/designQuota.cjs');
const { getLocalDataKeysToClear } = require('./privacyAcknowledgement.cjs');
const { createSerialQueue, persistDesign } = require('./designPersistence.cjs');

const KEY = 'cas.designs.v1';
const SKEY = 'cas.settings.v1';
const PKEY = 'cas.profile.v1';
const EKEY = 'cas.exports.v1';
const DKEY = 'cas.downloadUsage.v1';
const PENDING_DOWNLOAD_KEY = 'cas.pendingDownloadConfirmations.v1';
export const FREE_DESIGN_LIMIT = 5;
export const FREE_DOWNLOAD_LIMIT = 10;
export const DEFAULT_SETTINGS = { pageSize: 'a4', imageFormat: 'png' };
export const DEFAULT_PROFILE = { name: '', email: '', phone: '', jobTitle: '', photoUri: '' };

async function readJson(key, fallback) {
  const value = await AsyncStorage.getItem(key);
  if (value === null) return fallback;
  try {
    return JSON.parse(value);
  } catch (error) {
    throw new Error(`Unable to read local app data (${key}): ${error.message || error}`);
  }
}

async function readAll() {
  const list = await readJson(KEY, []);
  if (!Array.isArray(list)) throw new Error('Saved designs data is invalid. Clear app data in Settings to recover.');
  return list;
}

const writeAll = (list) => AsyncStorage.setItem(KEY, JSON.stringify(list));
const serializeDesignWrite = createSerialQueue();

export async function listDesigns() {
  return (await readAll()).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getDesign(id) {
  return (await readAll()).find((d) => d.id === id) || null;
}

export async function saveDesign(design, { unlimited = false } = {}) {
  return serializeDesignWrite(() => persistDesign({
    design,
    readAll,
    writeAll,
    makeId: () => 'd' + uid(),
    assertCanCreate: (list, isNew) => assertCanSaveDesign(
      countUniqueDesigns(list),
      unlimited,
      isNew,
      FREE_DESIGN_LIMIT,
    ),
  }));
}

export async function deleteDesign(id) {
  return serializeDesignWrite(async () => {
    await writeAll((await readAll()).filter((design) => design.id !== id));
  });
}

export async function renameDesign(id, name) {
  return serializeDesignWrite(async () => {
    const list = await readAll();
    const design = list.find((item) => item.id === id);
    if (!design) throw new Error('This design no longer exists.');
    design.name = name;
    design.updatedAt = Date.now();
    await writeAll(list);
  });
}

export async function duplicateDesign(id, { unlimited = false } = {}) {
  return serializeDesignWrite(async () => {
    const list = await readAll();
    const design = list.find((item) => item.id === id);
    if (!design) throw new Error('This design no longer exists.');
    assertCanSaveDesign(countUniqueDesigns(list), unlimited, true, FREE_DESIGN_LIMIT);
    const copyableDesign = JSON.parse(JSON.stringify(design));
    const copy = { ...copyableDesign, id: 'd' + uid(), name: design.name + ' (copy)', createdAt: Date.now(), updatedAt: Date.now() };
    list.push(copy);
    await writeAll(list);
    return copy;
  });
}

export async function clearDesigns() {
  return serializeDesignWrite(() => AsyncStorage.removeItem(KEY));
}

export async function getSettings() {
  return { ...DEFAULT_SETTINGS, ...(await readJson(SKEY, {})) };
}

export async function setSettings(settings) {
  await AsyncStorage.setItem(SKEY, JSON.stringify(settings));
}

export async function getProfile() {
  return { ...DEFAULT_PROFILE, ...(await readJson(PKEY, {})) };
}

export async function saveProfile(profile) {
  await AsyncStorage.setItem(PKEY, JSON.stringify({ ...DEFAULT_PROFILE, ...profile }));
}

export async function clearProfile() {
  await AsyncStorage.removeItem(PKEY);
}

export async function getExportCount() {
  return readJson(EKEY, 0);
}

export async function recordExport() {
  const count = await getExportCount();
  await AsyncStorage.setItem(EKEY, JSON.stringify(count + 1));
}

let downloadQueue = Promise.resolve();
function serializeDownloadUpdate(callback) {
  const result = downloadQueue.then(callback, callback);
  downloadQueue = result.then(() => undefined, () => undefined);
  return result;
}

async function readDownloadLedger() {
  const ledger = await readJson(DKEY, { completed: {}, reservations: {} });
  if (!ledger || typeof ledger !== 'object' || Array.isArray(ledger)
      || !ledger.completed || typeof ledger.completed !== 'object'
      || !ledger.reservations || typeof ledger.reservations !== 'object') {
    throw new Error('Local download usage data is invalid.');
  }
  return ledger;
}

export async function getLocalDownloadUsage(now = new Date()) {
  return serializeDownloadUpdate(async () => downloadLedger.getUsage(await readDownloadLedger(), now, FREE_DOWNLOAD_LIMIT));
}

export async function reserveLocalDownload(requestId, now = new Date()) {
  return serializeDownloadUpdate(async () => {
    const ledger = await readDownloadLedger();
    const { ledger: next, result } = downloadLedger.reserve(ledger, requestId, now, FREE_DOWNLOAD_LIMIT);
    if (next !== ledger) await AsyncStorage.setItem(DKEY, JSON.stringify(next));
    return result;
  });
}

export async function finishLocalDownload(requestId, succeeded, now = new Date()) {
  return serializeDownloadUpdate(async () => {
    const ledger = await readDownloadLedger();
    const { ledger: next, result } = downloadLedger.finish(ledger, requestId, succeeded, now);
    if (next !== ledger) await AsyncStorage.setItem(DKEY, JSON.stringify(next));
    return result;
  });
}

export async function savePendingDownloadConfirmation(userId, requestId, file) {
  const pending = await readJson(PENDING_DOWNLOAD_KEY, []);
  const next = pending.filter((entry) => entry.requestId !== requestId);
  next.push({ userId, requestId, file, createdAt: Date.now() });
  await AsyncStorage.setItem(PENDING_DOWNLOAD_KEY, JSON.stringify(next));
}

export async function getPendingDownloadConfirmations(userId) {
  const pending = await readJson(PENDING_DOWNLOAD_KEY, []);
  return pending.filter((entry) => entry.userId === userId);
}

export async function removePendingDownloadConfirmation(userId, requestId) {
  const pending = await readJson(PENDING_DOWNLOAD_KEY, []);
  await AsyncStorage.setItem(PENDING_DOWNLOAD_KEY, JSON.stringify(
    pending.filter((entry) => entry.userId !== userId || entry.requestId !== requestId),
  ));
}

export async function getStorageUsage() {
  const keys = await AsyncStorage.getAllKeys();
  const values = await AsyncStorage.multiGet(keys);
  const metadataBytes = values.reduce((total, pair) => total + (pair[0].startsWith('cas.') ? (pair[0].length + (pair[1] || '').length) * 2 : 0), 0);
  const folderBytes = async (uri) => {
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists) return 0;
    if (!info.isDirectory) return info.size || 0;
    const entries = await FileSystem.readDirectoryAsync(uri);
    const sizes = await Promise.all(entries.map(async (entry) => {
      const childUri = uri.replace(/\/?$/, '/') + entry;
      const childInfo = await FileSystem.getInfoAsync(childUri);
      return childInfo.isDirectory ? folderBytes(childUri + '/') : childInfo.size || 0;
    }));
    return sizes.reduce((total, size) => total + size, 0);
  };
  const fileBytes = await Promise.all(['exports/', 'media/'].map((folder) => folderBytes(FileSystem.documentDirectory + folder)));
  return metadataBytes + fileBytes.reduce((total, size) => total + size, 0);
}

export async function clearLocalData() {
  const keys = await AsyncStorage.getAllKeys();
  const appKeys = getLocalDataKeysToClear(keys);
  if (appKeys.length) await AsyncStorage.multiRemove(appKeys);
}
