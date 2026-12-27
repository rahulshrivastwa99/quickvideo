import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Platform, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { useFonts } from 'expo-font';
import { Baloo2_500Medium } from '@expo-google-fonts/baloo-2/500Medium';
import { Baloo2_700Bold } from '@expo-google-fonts/baloo-2/700Bold';
import { Baloo2_800ExtraBold } from '@expo-google-fonts/baloo-2/800ExtraBold';
import { Stack, router } from 'expo-router';
import * as Splash from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, focusManager, useQuery, useQueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { api, open } from '../lib/api';
import { registerPush, setupPush } from '../lib/push';
import { AppProvider, useApp, useMe } from '../lib/session';
import { C } from '../lib/theme';
import { Button, Icon, Overlays, Page, T } from '../lib/ui';
import { older } from '../lib/versions';

Splash.preventAutoHideAsync().catch(() => {});

const client = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10000,
      gcTime: 7 * 86400000,
      networkMode: 'always',
      retry: (n, e) => n < 2 && (e.code === 'network' || e.status >= 500),
    },
    mutations: { networkMode: 'always' },
  },
});
const persister = createAsyncStoragePersister({ storage: AsyncStorage, key: 'cache-v1' });

/** Shown when a screen breaks. The rest of the app and the saved draft stay as they were. */
export function ErrorBoundary({ retry }) {
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: C.white,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        gap: 14,
      }}
    >
      <T big size={28} center>
        Something went wrong
      </T>
      <T quiet size={19} center>
        Your work is safe. आपका काम सुरक्षित है।
      </T>
      <Button title="Open again" onPress={retry} />
    </View>
  );
}

export default function Root() {
  const [fonts, fontError] = useFonts({ Baloo2_500Medium, Baloo2_700Bold, Baloo2_800ExtraBold });
  const [app, setApp] = useState(false);
  const onReady = useCallback(() => setApp(true), []);
  const show = app && (fonts || fontError);
  useEffect(() => {
    if (show) Splash.hideAsync().catch(() => {});
  }, [show]);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', (st) =>
      focusManager.setFocused(st === 'active'),
    );
    return () => sub.remove();
  }, []);
  return (
    <PersistQueryClientProvider
      client={client}
      persistOptions={{
        persister,
        maxAge: 7 * 86400000,
        buster: '1',
        // Links to files run out, so only lists and the profile are kept for offline use.
        dehydrateOptions: {
          shouldDehydrateQuery: (q) =>
            q.state.status === 'success' && ['me', 'reels'].includes(q.queryKey[0]),
        },
      }}
    >
      <AppProvider onReady={onReady}>
        <StatusBar style="dark" />
        {show ? <Gate /> : <View style={{ flex: 1, backgroundColor: C.yellow }} />}
        <Overlays />
      </AppProvider>
    </PersistQueryClientProvider>
  );
}

function Gate() {
  const { signedIn, t, lang } = useApp();
  const cache = useQueryClient();
  const me = useMe();
  const config = useQuery({
    queryKey: ['config'],
    queryFn: () => open('GET', '/v1/config'),
    staleTime: 3600000,
  });
  useEffect(() => {
    if (!signedIn) return;
    registerPush(false);
    let stop = () => {};
    let gone = false;
    setupPush((id) => router.push(`/reel/${id}`)).then((f) => (gone ? f() : (stop = f)));
    return () => {
      gone = true;
      stop();
    };
  }, [signedIn]);

  // The server needs the language for notifications and pack names.
  const saved = me.data?.user.lang;
  useEffect(() => {
    if (!saved || saved === lang) return;
    api('PATCH', '/v1/me', { lang })
      .then(() => {
        cache.setQueryData(['me'], (m) => m && { ...m, user: { ...m.user, lang } });
        cache.invalidateQueries({ queryKey: ['packs'] });
      })
      .catch(() => {});
  }, [saved, lang, cache]);

  if (config.data && older(Constants.expoConfig?.version || '0', config.data.minVersion)) {
    const store =
      Platform.OS === 'ios'
        ? 'https://apps.apple.com/'
        : `market://details?id=${Constants.expoConfig?.android?.package}`;
    return (
      <Page center>
        <Icon name="gift" size={72} />
        <T big size={32}>
          {t('updateTitle')}
        </T>
        <T quiet size={19}>
          {t('updateSub')}
        </T>
        <Button title="OK" onPress={() => Linking.openURL(store).catch(() => {})} />
      </Page>
    );
  }
  const noShop = signedIn && me.data && me.data.shops.length === 0;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.white } }}>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="login" />
      </Stack.Protected>
      <Stack.Protected guard={Boolean(noShop)}>
        <Stack.Screen name="welcome" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !noShop}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="new/index" />
        <Stack.Screen name="new/record" options={{ animation: 'fade' }} />
        <Stack.Screen name="new/photos" />
        <Stack.Screen name="new/style" />
        <Stack.Screen name="new/send" options={{ gestureEnabled: false }} />
        <Stack.Screen name="reel/[id]" />
        <Stack.Screen name="shop/[id]" />
        <Stack.Screen name="credits" />
        <Stack.Screen name="settings" />
      </Stack.Protected>
    </Stack>
  );
}
