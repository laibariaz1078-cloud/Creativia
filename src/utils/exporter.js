import { captureRef } from 'react-native-view-shot';
import * as Print from 'expo-print';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {
  finishLocalDownload,
  recordExport,
  reserveLocalDownload,
  savePendingDownloadConfirmation,
} from '../storage/designs';
import * as authApi from '../api/client';

const PAGES = { a4: { w: 595, h: 842 }, letter: { w: 612, h: 792 } };

async function writeDesignFile(viewRef, design, settings) {
  const dir = FileSystem.documentDirectory + 'exports/';
  const dirInfo = await FileSystem.getInfoAsync(dir);
  if (!dirInfo.exists) await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  const safe = (design.name || 'design').replace(/[^a-z0-9]+/gi, '_');
  const size = { width: Math.round(design.width * 3), height: Math.round(design.height * 3) };
  if (design.appType === 'resume') {
    const b64 = await captureRef(viewRef, { format: 'png', result: 'base64', ...size });
    const p = PAGES[settings.pageSize] || PAGES.a4;
    const imageScale = Math.min(p.w / design.width, p.h / Math.min(design.height, PAGES.a4.h));
    const imageWidth = design.width * imageScale;
    const imageHeight = design.height * imageScale;
    const imageLeft = (p.w - imageWidth) / 2;
    const pageCount = Math.max(1, Math.ceil(imageHeight / p.h));
    const pages = Array.from({ length: pageCount }, (_, index) => `<div class="page"><img src="data:image/png;base64,${b64}" style="top:-${index * p.h}pt"/></div>`).join('');
    const html = `<html><head><meta name="viewport" content="width=device-width"/><style>@page{size:${p.w}pt ${p.h}pt;margin:0}html,body{margin:0;padding:0;width:${p.w}pt}.page{position:relative;width:${p.w}pt;height:${p.h}pt;overflow:hidden;page-break-after:always}.page:last-child{page-break-after:auto}img{position:absolute;left:${imageLeft}pt;width:${imageWidth}pt;height:${imageHeight}pt;display:block}</style></head><body>${pages}</body></html>`;
    const { uri } = await Print.printToFileAsync({ html, width: p.w, height: p.h });
    const dest = dir + safe + '_' + settings.pageSize + '_' + Date.now() + '.pdf';
    await FileSystem.moveAsync({ from: uri, to: dest });
    return { uri: dest, mime: 'application/pdf', ext: 'pdf' };
  }
  const fmt = settings.imageFormat === 'jpg' ? 'jpg' : 'png';
  const tmp = await captureRef(viewRef, { format: fmt, quality: 1, result: 'tmpfile', ...size });
  const dest = dir + safe + '_' + Date.now() + '.' + fmt;
  await FileSystem.copyAsync({ from: tmp, to: dest });
  return { uri: dest, mime: fmt === 'jpg' ? 'image/jpeg' : 'image/png', ext: fmt };
}

async function verifyFile(file) {
  const info = await FileSystem.getInfoAsync(file.uri);
  if (!info.exists || info.isDirectory || info.size === 0) {
    throw new Error('The export file could not be verified on this device.');
  }
}

function createRequestId() {
  return `dl-${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
}

// Reserve before creating the file and count it only after the file is confirmed.
export async function exportDesign(viewRef, design, settings) {
  const requestId = createRequestId();
  const account = await authApi.hasAccessToken();
  const user = account ? await authApi.getCurrentUser() : null;
  const reservation = account
    ? await authApi.reserveDownload(requestId)
    : await reserveLocalDownload(requestId);
  if (reservation.status !== 'reserved') {
    const error = new Error('This export reservation is no longer available. Start the export again.');
    error.code = 'DOWNLOAD_RESERVATION_FINISHED';
    throw error;
  }

  let file;
  try {
    file = await writeDesignFile(viewRef, design, settings);
    await verifyFile(file);
  } catch (error) {
    try {
      if (account) await authApi.failDownload(requestId);
      else await finishLocalDownload(requestId, false);
    } catch (releaseError) {
      throw new Error(`Export failed: ${error.message || error}. The unused download reservation could not be released: ${releaseError.message || releaseError}`);
    }
    throw error;
  }

  let usageError = null;
  try {
    if (account) await authApi.completeDownload(requestId);
    else await finishLocalDownload(requestId, true);
  } catch (error) {
    usageError = error;
    const pending = { requestId, account, userId: user?.id || 'guest', file };
    await savePendingDownloadConfirmation(pending.userId, requestId, file);
    const confirmationError = new Error(`The file was created, but monthly usage could not be confirmed. Retry confirmation while online. ${error.message || error}`);
    confirmationError.code = 'DOWNLOAD_CONFIRMATION_PENDING';
    confirmationError.pending = pending;
    confirmationError.file = file;
    throw confirmationError;
  }

  try {
    await recordExport();
  } catch (error) {
    usageError = error;
  }
  return usageError ? { ...file, usageWarning: 'The file was created, but local export statistics could not be saved.' } : file;
}

export async function shareFile(file) {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
  await Sharing.shareAsync(file.uri, { mimeType: file.mime, dialogTitle: 'Share design' });
}
