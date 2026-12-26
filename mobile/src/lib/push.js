// Notifications. Everything here may fail quietly: the app must work the same without them.
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { api } from './api';

const projectId = Constants.expoConfig?.extra?.eas?.projectId;
export const pushPossible = Platform.OS !== 'web' && Device.isDevice && Boolean(projectId);
const lib = () => require('expo-notifications');

export async function setupPush(onOpen) {
  if (!pushPossible) return () => {};
  try {
    const N = lib();
    N.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
    const go = (r) => {
      const id = r?.notification?.request?.content?.data?.reelId;
      if (typeof id === 'string' && /^[0-9a-f-]{36}$/.test(id)) onOpen(id);
    };
    const first = await N.getLastNotificationResponseAsync();
    if (first) go(first);
    const sub = N.addNotificationResponseReceivedListener(go);
    return () => sub.remove();
  } catch {
    return () => {};
  }
}
/** @returns {Promise<'on'|'off'|'blocked'>} */
export async function pushState() {
  if (!pushPossible) return 'off';
  try {
    const p = await lib().getPermissionsAsync();
    return p.granted ? 'on' : p.canAskAgain ? 'off' : 'blocked';
  } catch {
    return 'off';
  }
}
/** Asks only when `ask` is true, which happens after the first reel is on its way. */
export async function registerPush(ask) {
  if (!pushPossible) return false;
  try {
    const N = lib();
    if (Platform.OS === 'android')
      await N.setNotificationChannelAsync('reels', { name: 'Reels', importance: 4 });
    let p = await N.getPermissionsAsync();
    if (!p.granted && ask && p.canAskAgain) p = await N.requestPermissionsAsync();
    if (!p.granted) return false;
    const { data: token } = await N.getExpoPushTokenAsync({ projectId });
    await api('POST', '/v1/devices', {
      token,
      platform: Platform.OS,
      appVersion: Constants.expoConfig?.version || '',
    });
    return true;
  } catch {
    return false;
  }
}
