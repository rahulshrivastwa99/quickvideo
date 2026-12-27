import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, View } from 'react-native';
import * as Picker from 'expo-image-picker';
import { router } from 'expo-router';
import { changeDraft, startDraft, useDraft } from '../../lib/draft';
import { keep } from '../../lib/files';
import { useApp, useMe } from '../../lib/session';
import { Points } from '../../lib/Points';
import { C, F, R } from '../../lib/theme';
import { Button, Field, Icon, LANGS, Page, Segment, T, tick } from '../../lib/ui';
import { writeLines } from '../../lib/words';

const MIME = ['video/mp4', 'video/quicktime', 'video/webm', 'video/3gpp'];

export default function Say() {
  const { t, show, oops } = useApp();
  const me = useMe();
  const d = useDraft();
  const [bad, setBad] = useState('');
  const [busy, setBusy] = useState(false);
  const shops = me.data?.shops || [];
  const shop = shops.find((s) => s.id === d?.shopId) || shops[0];
  const lost = !d && shop?.id;
  useEffect(() => {
    if (lost) startDraft(lost);
  }, [lost]);
  if (!d || !shop) return null;
  const nameOf = (x) => (shops.find((s) => s.id === x.shopId) || shop).name;
  const change = (part) => {
    const next = { ...d, ...part };
    changeDraft(
      next.ownScript
        ? part
        : { ...part, script: writeLines(next.speak || 'hi', { ...next, shop: nameOf(next) }) },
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
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('fromGallery')}
            accessibilityState={{ disabled: busy, busy }}
            disabled={busy}
            onPress={() => {
              tick();
              pick();
            }}
            style={({ pressed }) => ({
              width: 92,
              borderRadius: R,
              borderWidth: 2,
              borderColor: C.ink,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed || busy ? 0.6 : 1,
            })}
          >
            {busy ? <ActivityIndicator color={C.ink} /> : <Icon name="images-outline" size={24} />}
            <T bold size={16} numberOfLines={1} style={{ lineHeight: 21 }}>
              {t('gallery')}
            </T>
          </Pressable>
          <Button
            title={t('record')}
            icon="videocam"
            onPress={() => ready() && router.push('/new/record')}
            style={{ flex: 1 }}
          />
        </View>
      }
    >
      {shops.length > 1 ? (
        <View style={{ gap: 4 }}>
          <T bold size={17}>
            {t('whichShop')}
          </T>
          <Segment
            label={t('whichShop')}
            options={shops.map((s) => [s.id, s.name])}
            value={shop.id}
            onChange={(shopId) => change({ shopId })}
            style={{ flexWrap: 'wrap' }}
          />
        </View>
      ) : null}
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
      <Points
        optional
        speak={d.speak || 'hi'}
        value={d.points}
        onChange={(points) => change({ points })}
      />
      <View style={{ backgroundColor: C.soft, borderRadius: 22, padding: 16, paddingBottom: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <T bold size={17} style={{ flex: 1 }}>
            {t('yourLines')}
          </T>
          <Segment
            label={t('yourLines')}
            options={LANGS}
            value={d.speak || 'hi'}
            onChange={(speak) => change({ speak, ownScript: false })}
            style={{ backgroundColor: C.white }}
          />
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
