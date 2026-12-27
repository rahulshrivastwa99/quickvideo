// The reel being prepared. Saved after every step, so closing the app never loses it.
import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { clearKept, stillThere } from './files';

const KEY = 'draft-v1';
const fresh = () => ({
  clientKey: Crypto.randomUUID(),
  shopId: null,
  product: '',
  price: '',
  points: ['', '', ''],
  // The lines to read have their own language, because people sell in Hindi even when the app is in English.
  speak: 'hi',
  script: '',
  ownScript: false,
  clip: null,
  photos: [],
  template: 'bazaar',
  music: true,
});
let draft = null;
const listeners = new Set();
const tell = () => listeners.forEach((l) => l());
const save = () =>
  (draft ? AsyncStorage.setItem(KEY, JSON.stringify(draft)) : AsyncStorage.removeItem(KEY)).catch(
    () => {},
  );

export async function loadDraft() {
  try {
    const d = JSON.parse((await AsyncStorage.getItem(KEY)) || 'null');
    if (!d) return;
    if (d.clip && !stillThere(d.clip.uri)) d.clip = null;
    d.photos = d.photos.filter((p) => stillThere(p.uri));
    draft = d;
    tell();
  } catch {
    draft = null;
  }
}
export function startDraft(shopId, template) {
  clearKept().catch(() => {});
  draft = { ...fresh(), shopId, ...(template && { template }) };
  save();
  tell();
}
/** Changing a file or the shop makes it a different reel for the server, so an old half-sent one is never mixed in. */
export function changeDraft(part) {
  if (!draft) draft = fresh();
  const newFiles = 'clip' in part || 'photos' in part || 'shopId' in part;
  draft = { ...draft, ...part, ...(newFiles && { clientKey: Crypto.randomUUID() }) };
  save();
  tell();
}
export async function dropDraft() {
  draft = null;
  await save();
  tell();
  await clearKept().catch(() => {});
}
export const getDraft = () => draft;
export const useDraft = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => draft,
    () => draft,
  );
