import { useCallback, useState } from 'react';
import { Linking, View } from 'react-native';
import Constants from 'expo-constants';
import { useFocusEffect } from 'expo-router';
import { api } from '../lib/api';
import { ServerAddress } from '../lib/ServerAddress';
import { useDraft } from '../lib/draft';
import { pushPossible, pushState, registerPush } from '../lib/push';
import { useApp } from '../lib/session';
import { Button, Page, Row, Switch, T } from '../lib/ui';

export default function Settings() {
  const { t, lang, setLang, ask, oops, signOut, forget } = useApp();
  const draft = useDraft();
  const [push, setPush] = useState('off');
  useFocusEffect(
    useCallback(() => {
      pushState().then(setPush);
    }, []),
  );
  const leave = async (everywhere) => {
    const yes = await ask({
      title: t('signOutAsk'),
      sub: draft ? t('signOutDraft') : '',
      yes: t('signOut'),
      danger: true,
    });
    if (!yes) return;
    if (everywhere) {
      try {
        await api('POST', '/v1/auth/logout-all', {});
      } catch (e) {
        return oops(e);
      }
    } else await api('DELETE', '/v1/devices').catch(() => {});
    await signOut();
  };
  const remove = async () => {
    const yes = await ask({
      title: t('deleteAccountAsk'),
      sub: t('deleteAccountSub'),
      yes: t('yesDelete'),
      danger: true,
    });
    if (!yes) return;
    try {
      await api('DELETE', '/v1/me');
      await signOut();
      await forget();
    } catch (e) {
      oops(e);
    }
  };
  return (
    <Page back title={t('settings')}>
      <T bold size={19}>
        {t('language')}
      </T>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {[
          ['hi', 'हिंदी'],
          ['en', 'English'],
        ].map(([k, name]) => (
          <Button
            key={k}
            title={name}
            kind={lang === k ? 'main' : 'plain'}
            icon={lang === k ? 'checkmark' : undefined}
            onPress={() => setLang(k)}
            style={{ flex: 1, minHeight: 56 }}
          />
        ))}
      </View>
      <View>
        <Switch
          label={t('notify')}
          value={push === 'on'}
          disabled={!pushPossible}
          onChange={async () => {
            if (push !== 'off') return Linking.openSettings();
            await registerPush(true);
            setPush(await pushState());
          }}
        />
        {!pushPossible ? (
          <T quiet size={16}>
            {t('notifyNo')}
          </T>
        ) : push === 'blocked' ? (
          <T quiet size={16}>
            {t('notifyOff')}
          </T>
        ) : null}
        <Row icon="log-out-outline" label={t('signOut')} onPress={() => leave(false)} />
        <Row icon="phone-portrait-outline" label={t('signOutAll')} onPress={() => leave(true)} />
        <Row icon="trash-outline" label={t('deleteAccount')} onPress={remove} danger />
      </View>
      <ServerAddress />
      <T quiet size={16} center>
        {t('version', { v: Constants.expoConfig?.version || '' })}
      </T>
    </Page>
  );
}
