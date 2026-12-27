import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import * as Picker from 'expo-image-picker';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { keep, upload } from '../../lib/files';
import { niceNumber } from '../../lib/format';
import { useApp, useMe } from '../../lib/session';
import { C } from '../../lib/theme';
import { Group, Icon, Notice, Page, Row, Skeleton, T } from '../../lib/ui';

function Logo({ shop }) {
  const { t, oops, show } = useApp();
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const pick = async () => {
    const r = await Picker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.9,
      allowsEditing: true,
      aspect: [1, 1],
    });
    if (r.canceled) return;
    setBusy(true);
    try {
      const a = r.assets[0];
      const mime = ['image/png', 'image/webp'].includes(a.mimeType) ? a.mimeType : 'image/jpeg';
      const f = { ...(await keep(a.uri, `logo-${shop.id}`)), mime };
      const { key, url } = await api('POST', `/v1/shops/${shop.id}/logo`, { mime, size: f.size });
      await upload(url, f, () => {});
      await api('PUT', `/v1/shops/${shop.id}/logo`, { key });
      await client.invalidateQueries({ queryKey: ['me'] });
      show('saved');
    } catch (e) {
      oops(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={shop.logoUrl ? t('changeLogo') : t('addLogo')}
      onPress={pick}
      disabled={busy}
      style={{
        width: 84,
        height: 84,
        borderRadius: 24,
        backgroundColor: C.white,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {busy ? (
        <ActivityIndicator color={C.ink} />
      ) : shop.logoUrl ? (
        <Image
          source={{ uri: shop.logoUrl }}
          style={{ width: 84, height: 84 }}
          contentFit="contain"
        />
      ) : (
        <>
          <Icon name="add" size={30} />
          <T bold size={15}>
            {t('logo')}
          </T>
        </>
      )}
    </Pressable>
  );
}

export default function Shop() {
  const { t } = useApp();
  const me = useMe();
  if (!me.data)
    return (
      <Page title={t('tabShop')}>
        {me.isError ? (
          <Notice
            icon="cloud-offline"
            text={t('e_network')}
            action={t('tryAgain')}
            onPress={() => me.refetch()}
          />
        ) : (
          <Skeleton style={{ height: 150 }} />
        )}
      </Page>
    );
  const { shops, features, user } = me.data;
  return (
    <Page title={t('tabShop')}>
      {shops.map((s) => (
        <View
          key={s.id}
          style={{
            backgroundColor: C.yellow,
            borderRadius: 28,
            padding: 18,
            flexDirection: 'row',
            gap: 16,
            alignItems: 'center',
          }}
        >
          <Logo shop={s} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${s.name}, ${t('editShop')}`}
            onPress={() => router.push(`/shop/${s.id}`)}
            style={{ flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 84 }}
          >
            <View style={{ flex: 1 }}>
              <T big size={25} numberOfLines={2} style={{ lineHeight: 31 }}>
                {s.name}
              </T>
              {s.place ? <T numberOfLines={1}>{s.place}</T> : null}
              {s.whatsapp ? <T>{niceNumber(s.whatsapp)}</T> : null}
            </View>
            <Icon name="create-outline" size={26} />
          </Pressable>
        </View>
      ))}
      <Group>
        {shops.length < features.maxShops ? (
          <Row
            icon="add-circle-outline"
            label={t('addShop')}
            onPress={() => router.push('/shop/new')}
          />
        ) : null}
        <Row
          icon="flash-outline"
          label={t('credits')}
          value={String(user.credits)}
          onPress={() => router.push('/credits')}
        />
        <Row
          icon="settings-outline"
          label={t('settings')}
          onPress={() => router.push('/settings')}
        />
      </Group>
    </Page>
  );
}
