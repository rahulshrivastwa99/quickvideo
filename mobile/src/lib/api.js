import Constants from 'expo-constants';
import * as Device from 'expo-device';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { vault } from './vault';

const extra = Constants.expoConfig?.extra || {};
export const canChangeServer = Boolean(extra.canChangeServer);
let base = extra.apiUrl;
let access = null;
let refreshing = null;
let onSignedOut = () => {};
export const whenSignedOut = (fn) => (onSignedOut = fn);

export class ApiError extends Error {
  constructor(code, status = 0) {
    super(code);
    this.code = code;
    this.status = status;
  }
}
export const getServer = () => base;
export async function loadServer() {
  if (canChangeServer) base = (await AsyncStorage.getItem('server')) || base;
}
export async function setServer(url) {
  base = url.trim().replace(/\/+$/, '');
  await AsyncStorage.setItem('server', base);
}

async function send(method, path, body, token) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 20000);
  let r;
  let data;
  try {
    r = await fetch(base + path, {
      method,
      signal: stop.signal,
      headers: {
        ...(body !== undefined && { 'content-type': 'application/json' }),
        ...(token && { authorization: `Bearer ${token}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    data = await r.json().catch(() => null);
  } catch {
    throw new ApiError('network');
  } finally {
    clearTimeout(timer);
  }
  if (!r.ok) throw new ApiError(data?.error?.code || 'server', r.status);
  return data;
}

/** Only one renewal runs at a time, however many requests are waiting for it. */
function renew() {
  refreshing ??= (async () => {
    const refreshToken = await vault.get('refresh');
    if (!refreshToken) throw new ApiError('signed_out', 401);
    const t = await send('POST', '/v1/auth/refresh', { refreshToken });
    await vault.set('refresh', t.refreshToken);
    access = t.accessToken;
  })().finally(() => (refreshing = null));
  return refreshing;
}

export async function api(method, path, body) {
  try {
    if (!access) await renew();
    try {
      return await send(method, path, body, access);
    } catch (e) {
      if (e.status !== 401) throw e;
      await renew();
      return await send(method, path, body, access);
    }
  } catch (e) {
    // Losing the internet never signs anyone out. Only the server can.
    if (e.status === 401 || e.code === 'account_paused') {
      access = null;
      await vault.remove('refresh');
      onSignedOut(e.code);
    }
    throw e;
  }
}
export const open = send;

export async function signIn(phone, code) {
  const device = [Device.brand, Device.modelName].filter(Boolean).join(' ').slice(0, 80);
  const t = await send('POST', '/v1/auth/verify', { phone, code, device });
  await vault.set('refresh', t.refreshToken);
  access = t.accessToken;
  return t;
}
export async function signOut() {
  const refreshToken = await vault.get('refresh');
  await vault.remove('refresh');
  access = null;
  if (refreshToken) await send('POST', '/v1/auth/logout', { refreshToken }).catch(() => {});
}
export const hasSession = async () => Boolean(await vault.get('refresh'));
