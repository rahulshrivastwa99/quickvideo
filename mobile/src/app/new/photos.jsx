import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import * as Picker from 'expo-image-picker';
import { Redirect, router } from 'expo-router';
import { changeDraft, getDraft, useDraft } from '../../lib/draft';
import { keep } from '../../lib/files';
import { useApp, useMe } from '../../lib/session';
import { C, R } from '../../lib/theme';
import { Button, Icon, Page, Round, T } from '../../lib/ui';

export default function Photos() {
  const { t, oops } = useApp();
  const me = useMe();
  const d = useDraft();
  const [busy, setBusy] = useState(false);
  if (!d?.clip) return <Redirect href="/" />;
  const max = me.data?.features.maxPhotos || 6;
  const left = max - d.photos.length;
  const add = async () => {
    try {
      const r = await Picker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: left > 1,
        selectionLimit: left,
        orderedSelection: true,
        quality: 0.9,
        preferredAssetRepresentationMode: 'compatible',
      });
      if (r.canceled) return;
      setBusy(true);
      const more = [];
      for (const [i, a] of r.assets.slice(0, left).entries()) {
        const mime = ['image/png', 'image/webp'].includes(a.mimeType) ? a.mimeType : 'image/jpeg';
        more.push({
          ...(await keep(a.uri, `photo-${Date.now()}-${i}.${mime.split('/')[1]}`)),
          mime,
        });
      }
      changeDraft({ photos: [...getDraft().photos, ...more] });
    } catch (e) {
      oops(e);
    } finally {
      setBusy(false);
    }
  };
  const box = { width: '47.5%', aspectRatio: 1, borderRadius: R };
  return (
    <Page
      back
      step={2}
      title={t('photosTitle')}
      sub={t('photosSub')}
      footer={
        <Button
          title={d.photos.length ? t('next') : t('noPhotoOk')}
          kind={d.photos.length ? 'main' : 'plain'}
          disabled={busy}
          onPress={() => router.push('/new/style')}
        />
      }
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
        {d.photos.map((p, i) => (
          <View key={p.uri} style={[box, { backgroundColor: C.sand }]}>
            <Image
              source={{ uri: p.uri }}
              style={{ flex: 1, borderRadius: R }}
              contentFit="cover"
              accessibilityLabel={`${t('photosTitle')} ${i + 1}`}
            />
            <Round
              icon="close"
              label={`${t('removePhoto')} ${i + 1}`}
              bg={C.ink}
              color={C.white}
              size={40}
              onPress={() => changeDraft({ photos: d.photos.filter((x) => x !== p) })}
              style={{ position: 'absolute', top: 8, right: 8 }}
            />
          </View>
        ))}
        {left > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('addPhoto')}
            disabled={busy}
            onPress={add}
            style={({ pressed }) => [
              box,
              {
                borderWidth: 3,
                borderStyle: 'dashed',
                borderColor: C.ink,
                backgroundColor: C.soft,
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                opacity: pressed || busy ? 0.6 : 1,
              },
              !d.photos.length && { width: '100%', aspectRatio: 1.5 },
            ]}
          >
            <Icon name="camera" size={46} />
            <T big size={21}>
              {busy ? t('loading') : t('addPhoto')}
            </T>
            <T quiet size={16}>
              {d.photos.length} / {max}
            </T>
          </Pressable>
        ) : null}
      </View>
    </Page>
  );
}
