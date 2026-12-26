// Browser version, used for previews and automatic checks.
import { ApiError } from './api';

export async function keep(uri) {
  const b = await (await fetch(uri)).blob();
  return { uri, size: b.size };
}
export async function clearKept() {}
export const stillThere = () => true;

export async function upload(url, file, onProgress) {
  const blob = await (await fetch(file.uri)).blob();
  await new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('PUT', url);
    x.setRequestHeader('Content-Type', file.mime);
    x.upload.onprogress = (e) => onProgress(e.loaded);
    x.onload = () => (x.status < 300 ? resolve() : reject(new ApiError('upload_not_done')));
    x.onerror = () => reject(new ApiError('network'));
    x.send(blob);
  });
}
const open = (url) => {
  const a = document.createElement('a');
  a.href = url;
  a.click();
};
export const shareReel = async (url) => open(url);
export const saveReel = async (url) => (open(url), true);
