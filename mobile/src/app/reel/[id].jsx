import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import * as Crypto from 'expo-crypto';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useVideoPlayer, VideoView } from 'expo-video';
import { api } from '../../lib/api';
import { saveReel, shareReel } from '../../lib/files';
import { pushPossible, registerPush } from '../../lib/push';
import { isBusy } from '../../lib/ReelCard';
import { useApp, useMe } from '../../lib/session';
import { StylePick } from '../../lib/StylePick';
import { C, R } from '../../lib/theme';
import {
  Button,
  Field,
  Icon,
  Link,
  Notice,
  Page,
  Round,
  Skeleton,
  Switch,
  T,
  tick,
} from '../../lib/ui';

const STEPS = ['cut', 'photos', 'captions', 'render', 'verify'];

function Making({ reel }) {
  const { t } = useApp();
  const listening = reel.status === 'analysing';
  const now = STEPS.indexOf(reel.step);
  return (
    <Page back center>
      <View style={{ alignItems: 'center', gap: 4 }}>
        <View
          style={{
            width: 130,
            height: 130,
            borderRadius: 65,
            backgroundColor: C.yellow,
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          {reel.photos?.[0] ? (
            <Image
              source={{ uri: reel.photos[0].url }}
              style={{ width: 130, height: 130 }}
              contentFit="cover"
            />
          ) : (
            <Icon name={listening ? 'ear' : 'color-wand'} size={64} />
          )}
        </View>
        <T big size={32} center style={{ marginTop: 12 }} accessibilityLiveRegion="polite">
          {listening ? t('listening') : t('making')}
        </T>
        <T quiet size={19} center>
          {listening ? t('listeningSub') : pushPossible ? t('makingPush') : t('makingSub')}
        </T>
      </View>
      {listening ? (
        <ActivityIndicator size="large" color={C.ink} style={{ marginTop: 20 }} />
      ) : (
        <View style={{ marginTop: 14 }}>
          {STEPS.map((s, i) => (
            <View
              key={s}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 14,
                minHeight: 54,
                borderBottomWidth: 1,
                borderColor: C.line,
              }}
            >
              {i < now ? (
                <Icon name="checkmark-circle" size={32} color={C.green} />
              ) : i === now ? (
                <View style={{ width: 32, alignItems: 'center' }}>
                  <ActivityIndicator color={C.ink} />
                </View>
              ) : (
                <Icon name="ellipse-outline" size={32} color={C.line} />
              )}
              <T bold={i === now} size={20} quiet={i > now}>
                {t(`s_${s}`)}
              </T>
            </View>
          ))}
        </View>
      )}
    </Page>
  );
}

/** Check what we heard, or change a finished reel. */
function Check({ reel, close }) {
  const { t, oops } = useApp();
  const me = useMe();
  const client = useQueryClient();
  const [product, setProduct] = useState(reel.fields.product || '');
  const [price, setPrice] = useState(reel.fields.price ? String(reel.fields.price) : '');
  const [points, setPoints] = useState(() => [0, 1, 2].map((i) => reel.fields.features?.[i] || ''));
  const [text, setText] = useState(reel.text);
  const [template, setTemplate] = useState(reel.template);
  const [music, setMusic] = useState(reel.music);
  const [busy, setBusy] = useState(false);
  const key = useRef(Crypto.randomUUID());
  const credits = me.data?.user.credits ?? 0;
  const poor = !reel.nextIsFree && credits < 1;
  const make = async () => {
    if (poor) return router.push('/credits');
    setBusy(true);
    try {
      await api('PATCH', `/v1/reels/${reel.id}`, {
        template,
        music,
        fields: {
          product,
          price: price ? Number(price) : null,
          features: points.map((p) => p.trim()).filter(Boolean),
          ...(text.trim() !== reel.text && { text }),
        },
      });
      const next = await api('POST', `/v1/reels/${reel.id}/render`, { renderKey: key.current });
      client.setQueryData(['reel', reel.id], next);
      client.invalidateQueries({ queryKey: ['me'] });
      client.invalidateQueries({ queryKey: ['reels'] });
      close?.();
      registerPush(true);
    } catch (e) {
      oops(e);
      setBusy(false);
      client.invalidateQueries({ queryKey: ['reel', reel.id] });
    }
  };
  return (
    <Page
      back={!close}
      title={close ? t('change') : t('checkTitle')}
      sub={close ? null : t('checkSub')}
      footer={
        <>
          <Button
            title={poor ? t('getCredits') : t('makeReel')}
            icon={poor ? 'flash' : 'sparkles'}
            busy={busy}
            onPress={make}
          />
          <T quiet center size={17}>
            {reel.nextIsFree ? t('costFree') : poor ? t('noCredits') : t('costOne')}
          </T>
          {close ? <Link title={t('back')} onPress={close} /> : null}
        </>
      }
    >
      <Field
        label={t('product')}
        value={product}
        onChangeText={setProduct}
        maxLength={40}
        placeholder={t('productHint')}
      />
      <Field
        label={t('price')}
        prefix="₹"
        value={price}
        onChangeText={(v) => setPrice(v.replace(/\D/g, '').replace(/^0+/, '').slice(0, 7))}
        keyboardType="number-pad"
      />
      <View>
        <T bold size={17} style={{ marginBottom: 4 }}>
          {t('points')}
        </T>
        <View style={{ gap: 8 }}>
          {points.map((p, i) =>
            i === 0 || points[i - 1] || p ? (
              <Field
                key={i}
                accessibilityLabel={`${t('points')} ${i + 1}`}
                value={p}
                maxLength={28}
                placeholder={t('pointHint')}
                onChangeText={(v) => setPoints(points.map((x, k) => (k === i ? v : x)))}
              />
            ) : null,
          )}
        </View>
      </View>
      <Field
        label={t('captions')}
        value={text}
        onChangeText={setText}
        multiline
        maxLength={1200}
        inputStyle={{ fontSize: 19, lineHeight: 29, minHeight: 130, textAlignVertical: 'top' }}
      />
      <T bold size={17} style={{ marginBottom: -8 }}>
        {t('styleTitle')}
      </T>
      <StylePick
        value={template}
        allowed={me.data?.features.templates || [template]}
        onChange={setTemplate}
      />
      <Switch label={t('music')} value={music} onChange={setMusic} />
    </Page>
  );
}

/** A big square button that needs no reading: the picture says it. */
function Tile({ title, icon, dark, busy, disabled, onPress }) {
  const fg = dark ? C.white : C.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={() => {
        tick();
        onPress();
      }}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 112,
        borderRadius: R + 6,
        padding: 10,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        backgroundColor: dark ? C.ink : C.yellow,
        opacity: disabled && !busy ? 0.5 : 1,
        transform: [{ scale: pressed ? 0.97 : 1 }],
      })}
    >
      <View style={{ height: 44, justifyContent: 'center' }}>
        {busy ? (
          <ActivityIndicator size="large" color={fg} />
        ) : (
          <Icon name={icon} size={42} color={fg} />
        )}
      </View>
      <T big size={20} color={fg} center numberOfLines={2}>
        {title}
      </T>
    </Pressable>
  );
}

function Ready({ reel, change }) {
  const { height } = useWindowDimensions();
  const [saved, setSaved] = useState(false);
  const { t, oops, show, ask } = useApp();
  const client = useQueryClient();
  const focused = useIsFocused();
  const [busy, setBusy] = useState('');
  const player = useVideoPlayer(
    reel.videoUrl ? { uri: reel.videoUrl, useCaching: true } : null,
    (p) => {
      p.loop = true;
      p.play();
    },
  );
  useEffect(() => {
    if (!focused) player?.pause();
  }, [focused, player]);
  const run = (name, fn) => async () => {
    setBusy(name);
    try {
      const { url } = await api('GET', `/v1/reels/${reel.id}/download`);
      await fn(url);
    } catch (e) {
      oops(e);
    } finally {
      setBusy('');
    }
  };
  const remove = async () => {
    const yes = await ask({
      title: t('deleteAsk'),
      sub: t('deleteAskSub'),
      yes: t('yesDelete'),
      danger: true,
    });
    if (!yes) return;
    try {
      await api('DELETE', `/v1/reels/${reel.id}`);
      client.invalidateQueries({ queryKey: ['reels'] });
      router.canGoBack() ? router.back() : router.replace('/');
    } catch (e) {
      oops(e);
    }
  };
  return (
    <Page
      back
      right={<Round icon="trash-outline" label={t('deleteReel')} onPress={remove} />}
      title={t('ready')}
      footer={
        <>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Tile
              title={t('share')}
              icon="share-social"
              busy={busy === 'share'}
              disabled={Boolean(busy)}
              onPress={run('share', (u) => shareReel(u, reel.id))}
            />
            <Tile
              title={saved ? t('savedShort') : t('saveGallery')}
              icon={saved ? 'checkmark-circle' : 'download'}
              dark
              busy={busy === 'save'}
              disabled={Boolean(busy)}
              onPress={run('save', async (u) => {
                const ok = await saveReel(u, reel.id);
                setSaved(ok);
                ok ? show('inGallery') : show('openSettings', 'bad');
              })}
            />
          </View>
          {reel.canChange ? <Link title={t('change')} onPress={change} /> : null}
        </>
      }
    >
      <View
        style={{
          alignSelf: 'center',
          // Leaves room for both big buttons, on short phones too.
          height: Math.max(300, Math.min(640, height - 370)),
          aspectRatio: 9 / 16,
          borderRadius: R + 6,
          overflow: 'hidden',
          backgroundColor: C.ink,
        }}
      >
        <VideoView player={player} style={{ flex: 1 }} contentFit="cover" nativeControls />
      </View>
      {reel.canChange ? null : (
        <T quiet center size={16}>
          {t('filesGone')}
        </T>
      )}
    </Page>
  );
}

function Failed({ reel, change }) {
  const { t, oops } = useApp();
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const why = `e_${reel.errorCode}`;
  // Before the words were read there is nothing to change, so only a plain retry makes sense.
  const early = !reel.text;
  const clipProblem = /^clip_|^photo_/.test(reel.errorCode || '');
  return (
    <Page
      back
      center
      footer={
        clipProblem ? (
          <Button title={t('newReel')} onPress={() => router.replace('/')} />
        ) : (
          <Button
            title={t('tryAgain')}
            busy={busy}
            onPress={async () => {
              if (!early) return change();
              setBusy(true);
              try {
                client.setQueryData(
                  ['reel', reel.id],
                  await api('POST', `/v1/reels/${reel.id}/retry`, {}),
                );
              } catch (e) {
                oops(e);
              } finally {
                setBusy(false);
              }
            }}
          />
        )
      }
    >
      <View style={{ alignItems: 'center', gap: 6 }}>
        <Icon name="sad-outline" size={90} />
        <T big size={32} center>
          {t('failed')}
        </T>
        <T size={20} center>
          {t(why) === why ? t('e_server') : t(why)}
        </T>
        <T quiet center>
          {t('refundNote')}
        </T>
      </View>
    </Page>
  );
}

export default function Reel() {
  const { id } = useLocalSearchParams();
  const { t } = useApp();
  const client = useQueryClient();
  const [changing, setChanging] = useState(false);
  const q = useQuery({
    queryKey: ['reel', id],
    queryFn: () => api('GET', `/v1/reels/${id}`),
    refetchInterval: (x) => (x.state.data && isBusy(x.state.data) ? 2000 : false),
    // A playing video must not restart because its link was renewed.
    staleTime: 600000,
  });
  const status = q.data?.status;
  useEffect(() => {
    if (status) client.invalidateQueries({ queryKey: ['reels'] });
    if (status === 'failed' || status === 'ready') client.invalidateQueries({ queryKey: ['me'] });
  }, [status, client]);
  if (!q.data)
    return (
      <Page back>
        {q.isError ? (
          <Notice
            icon="alert-circle"
            text={t(q.error.code === 'not_found' ? 'e_not_found' : 'e_network')}
            action={t('tryAgain')}
            onPress={() => q.refetch()}
          />
        ) : (
          <>
            <Skeleton style={{ height: 40, width: '70%' }} />
            <Skeleton style={{ height: 380 }} />
          </>
        )}
      </Page>
    );
  const reel = q.data;
  if (isBusy(reel)) return <Making reel={reel} />;
  if (reel.status === 'needs_check') return <Check reel={reel} />;
  if (changing) return <Check reel={reel} close={() => setChanging(false)} />;
  if (reel.status === 'failed') return <Failed reel={reel} change={() => setChanging(true)} />;
  return <Ready key={reel.videoUrl} reel={reel} change={() => setChanging(true)} />;
}
