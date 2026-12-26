// Files on the phone: keeps recordings safe until they are sent, and sends them with progress.
import { Directory, File, Paths, UploadType } from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library/legacy';
import * as Sharing from 'expo-sharing';
import { ApiError } from './api';

const box = () => {
  const d = new Directory(Paths.document, 'draft');
  if (!d.exists) d.create({ intermediates: true });
  return d;
};
/** Copies a picked or recorded file into the app, so the phone cannot clean it away. */
export async function keep(uri, name) {
  const from = new File(uri);
  const to = new File(box(), name);
  if (to.exists) to.delete();
  await from.copy(to);
  return { uri: to.uri, size: to.size };
}
export async function clearKept() {
  const d = new Directory(Paths.document, 'draft');
  if (d.exists) d.delete();
}
export const stillThere = (uri) => {
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
};

export async function upload(url, file, onProgress) {
  let r;
  try {
    r = await new File(file.uri)
      .createUploadTask(url, {
        httpMethod: 'PUT',
        uploadType: UploadType.BINARY_CONTENT,
        headers: { 'Content-Type': file.mime },
        onProgress: (p) => onProgress(p.bytesSent),
      })
      .uploadAsync();
  } catch {
    throw new ApiError('network');
  }
  if (r.status >= 300) throw new ApiError(r.status === 413 ? 'file_too_big' : 'upload_not_done');
}

async function fetchReel(url, id) {
  const to = new File(Paths.cache, `quick-video-${id.slice(0, 8)}.mp4`);
  if (to.exists) to.delete();
  try {
    return await File.downloadFileAsync(url, to);
  } catch {
    throw new ApiError('network');
  }
}
export async function shareReel(url, id) {
  const f = await fetchReel(url, id);
  await Sharing.shareAsync(f.uri, { mimeType: 'video/mp4', UTI: 'public.mpeg-4' });
}
/** @returns {Promise<boolean>} false when the person said no */
export async function saveReel(url, id) {
  const { granted } = await MediaLibrary.requestPermissionsAsync(true);
  if (!granted) return false;
  const f = await fetchReel(url, id);
  await MediaLibrary.saveToLibraryAsync(f.uri);
  return true;
}
