import Constants from 'expo-constants';
import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { api } from './api';

const extra = Constants.expoConfig?.extra || {};
// Apple allows only its own payments in iPhone apps, whatever the build settings say.
export const canPay = Boolean(extra.canPay) && (Platform.OS !== 'ios' || extra.canChangeServer);

/**
 * Opens the payment page in the phone's own browser, where UPI apps and bank pages work.
 * What the browser says on the way back is not believed. The server is asked instead.
 */
export async function openPayment(url) {
  if (Platform.OS === 'web') {
    window.open(url, '_blank');
    return;
  }
  await WebBrowser.openAuthSessionAsync(url, 'quickvideo://credits');
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/**
 * Looks until the payment is done, or until it is clear that nobody is paying any more.
 * @returns {Promise<object | null>} the payment as last seen, null when the server never answered
 */
export async function waitForPayment(id, goOn = () => true, onLook = () => {}) {
  // In a browser the payment page is a second tab, so the person may still be busy there.
  const patience = Platform.OS === 'web' ? 40 : 3;
  let last = null;
  let quiet = 0;
  for (let i = 0; i < 40 && goOn(); i++) {
    const p = await api('GET', `/v1/payments/${id}`).catch(() => null);
    if (p) {
      last = p;
      onLook(p);
      if (p.status !== 'open') return p;
      if (p.moving) quiet = 0;
    }
    quiet += 1;
    if (quiet >= patience || i >= (p?.moving ? 12 : 39)) break;
    await wait(i < 5 ? 1500 : 3000);
  }
  return last;
}
