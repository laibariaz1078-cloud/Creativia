import * as FileSystem from 'expo-file-system';
import * as Print from 'expo-print';
const { renderResumeHtml } = require('./resumeHtmlRenderer.cjs');

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

function imageMimeType(uri) {
  const extension = uri.split(/[?#]/)[0].split('.').pop().toLowerCase();
  if (extension === 'png') return 'image/png';
  if (extension === 'jpg' || extension === 'jpeg') return 'image/jpeg';
  if (extension === 'webp') return 'image/webp';
  return null;
}

function isAppDocumentUri(uri) {
  const root = FileSystem.documentDirectory;
  if (!root || typeof uri !== 'string' || !uri.startsWith(root) || /[?#]/.test(uri)) return false;
  try {
    return decodeURIComponent(uri.slice(root.length)).split('/').every((part) => part !== '..');
  } catch (_error) {
    return false;
  }
}

async function embedLocalImage(uri) {
  if (!isAppDocumentUri(uri)) return null;
  const mimeType = imageMimeType(uri);
  if (!mimeType) return null;
  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists || info.isDirectory || info.size > MAX_IMAGE_BYTES) return null;
  const base64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
  return `data:${mimeType};base64,${base64}`;
}

async function prepareImages(design) {
  const imageUris = new Set([
    design.background?.uri,
    ...design.elements.filter((element) => element?.type === 'image').map((element) => element.uri),
  ].filter(Boolean));
  const imageDataUris = {};
  await Promise.all([...imageUris].map(async (uri) => {
    imageDataUris[uri] = await embedLocalImage(uri);
  }));
  return imageDataUris;
}

export async function generateResumeHtmlPocPdf(design, pageSize = 'a4') {
  if (design?.appType !== 'resume') {
    throw new Error('The HTML PDF proof of concept only accepts resume designs.');
  }

  const imageDataUris = await prepareImages(design);
  const rendered = renderResumeHtml(design, { pageSize, imageDataUris });
  const { uri, numberOfPages } = await Print.printToFileAsync({
    html: rendered.html,
    width: rendered.page.width,
    height: rendered.page.height,
    margins: { top: 0, right: 0, bottom: 0, left: 0 },
  });

  const directory = `${FileSystem.cacheDirectory}resume-html-poc/`;
  const directoryInfo = await FileSystem.getInfoAsync(directory);
  if (!directoryInfo.exists) await FileSystem.makeDirectoryAsync(directory, { intermediates: true });

  const destination = `${directory}resume-html-poc-${Date.now()}.pdf`;
  await FileSystem.moveAsync({ from: uri, to: destination });
  const fileInfo = await FileSystem.getInfoAsync(destination);
  if (!fileInfo.exists || fileInfo.isDirectory || fileInfo.size === 0) {
    throw new Error('The proof-of-concept PDF could not be verified in the temporary cache directory.');
  }

  return {
    uri: destination,
    size: fileInfo.size,
    numberOfPages,
    pageSize: rendered.page,
    warnings: rendered.warnings,
    templateId: rendered.templateId,
  };
}
