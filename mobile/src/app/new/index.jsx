import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import * as Picker from 'expo-image-picker';
import { router } from 'expo-router';
import { changeDraft, startDraft, useDraft } from '../../lib/draft';
import { keep } from '../../lib/files';
import { useApp, useMe } from '../../lib/session';
import { C, F } from '../../lib/theme';
import { Button, Field, Page, T } from '../../lib/ui';
import { writeLines } from '../../lib/words';

const MIME = ['video/mp4', 'video/quicktime', 'video/webm', 'video/3gpp'];

export default function Say() {
  const { t, show, oops } = useApp();
  const me = useMe();
  const d = useDraft();
  const [bad, setBad] = useState('');
  const [busy, setBusy] = useState(false);
  if (!me.data) return null;
  const shop = me.data.shops.find((s) => s.id === d?.shopId) || me.data.shops[0];
  if (!d) {
    startDraft(shop.id);
    return null;
  }
  const change = (part) => {
    const next = { ...d, ...part };
    changeDraft(
      next.ownScript
        ? part
        : { ...part, script: writeLines(next.speak || 'hi', { ...next, shop: shop.name }) },
    );
  };
  const script = d.script || writeLines(d.speak || 'hi', { ...d, shop: shop.name });
  const ready = () => {
    if (!d.product.trim()) {
      setBad(t('needProduct'));
      return false;
    }
    if (!d.script) changeDraft({ script });
    return true;
  };
  const pick = async () => {
    if (!ready()) return;
    try {
      const r = await Picker.launchImageLibraryAsync({
        mediaTypes: ['videos'],
        allowsEditing: false,
        preferredAssetRepresentationMode: 'compatible',
      });
      if (r.canceled) return;
      setBusy(true);
      const a = r.assets[0];
      const max = me.data.features.maxClipSeconds;
      // Phones give milliseconds, browsers give seconds.
      const seconds = (a.duration || 0) / (Platform.OS === 'web' ? 1 : 1000);
      if (seconds > max + 1.5) return show('e_clip_long', 'bad');
      if (seconds && seconds < 3) return show('tooShort', 'bad');
      const mime = MIME.includes(a.mimeType) ? a.mimeType : 'video/mp4';
      changeDraft({
        clip: {
          ...(await keep(
            a.uri,
            `clip-${Date.now()}.${mime === 'video/quicktime' ? 'mov' : 'mp4'}`,
          )),
          mime,
        },
      });
      router.push('/new/photos');
    } catch (e) {
      oops(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Page
      back
      step={1}
      title={t('sayTitle')}
      sub={t('saySub')}
      footer={
        <>
          <Button
            title={t('record')}
            icon="videocam"
            onPress={() => ready() && router.push('/new/record')}
          />
          <Button
            title={t('fromGallery')}
            icon="images-outline"
            kind="plain"
            busy={busy}
            onPress={pick}
          />
        </>
      }
    >
      <Field
        label={t('product')}
        placeholder={t('productHint')}
        value={d.product}
        maxLength={40}
        error={bad}
        onChangeText={(product) => {
          setBad('');
          change({ product });
        }}
      />
      <Field
        label={t('price')}
        optional
        prefix="₹"
        placeholder={t('priceHint')}
        value={d.price}
        keyboardType="number-pad"
        onChangeText={(v) => change({ price: v.replace(/\D/g, '').replace(/^0+/, '').slice(0, 7) })}
      />
      <View>
        <T bold size={17} style={{ marginBottom: 4 }}>
          {t('points')}
          <T quiet size={16}>{`  (${t('optional')})`}</T>
        </T>
        <View style={{ gap: 8 }}>
          {[0, 1, 2].map((i) =>
            i === 0 || d.points[i - 1] || d.points[i] ? (
              <Field
                key={i}
                accessibilityLabel={`${t('points')} ${i + 1}`}
                placeholder={t('pointHint')}
                value={d.points[i]}
                maxLength={28}
                onChangeText={(v) => change({ points: d.points.map((p, k) => (k === i ? v : p)) })}
              />
            ) : null,
          )}
        </View>
      </View>
      <View style={{ backgroundColor: C.soft, borderRadius: 22, padding: 16, paddingBottom: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <T bold size={17} style={{ flex: 1 }}>
            {t('yourLines')}
          </T>
          <View style={{ flexDirection: 'row', gap: 6 }} accessibilityRole="radiogroup">
            {[
              ['hi', 'हिंदी'],
              ['en', 'English'],
            ].map(([k, name]) => {
              const on = (d.speak || 'hi') === k;
              return (
                <Pressable
                  key={k}
                  accessibilityRole="radio"
                  accessibilityLabel={name}
                  accessibilityState={{ checked: on }}
                  onPress={() => on || change({ speak: k, ownScript: false })}
                  hitSlop={4}
                  style={{
                    minHeight: 42,
                    justifyContent: 'center',
                    paddingHorizontal: 14,
                    borderRadius: 14,
                    backgroundColor: on ? C.ink : C.white,
                  }}
                >
                  <T bold size={17} color={on ? C.white : C.ink}>
                    {name}
                  </T>
                </Pressable>
              );
            })}
          </View>
        </View>
        <Field
          accessibilityLabel={t('yourLines')}
          value={script}
          multiline
          maxLength={600}
          onChangeText={(v) => changeDraft({ script: v, ownScript: v.trim() !== '' })}
          style={{ marginTop: 8 }}
          inputStyle={{
            fontFamily: F.bold,
            fontSize: 21,
            lineHeight: 32,
            minHeight: 170,
            textAlignVertical: 'top',
          }}
        />
        <T quiet size={16}>
          {t('linesTip')}
        </T>
      </View>
    </Page>
  );
}
