// Sign-in secrets live in the phone's own secure storage.
import * as SecureStore from 'expo-secure-store';

const options = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
export const vault = {
  get: (k) => SecureStore.getItemAsync(k, options).catch(() => null),
  set: (k, v) => SecureStore.setItemAsync(k, v, options),
  remove: (k) => SecureStore.deleteItemAsync(k, options).catch(() => {}),
};
