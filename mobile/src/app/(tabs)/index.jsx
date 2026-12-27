import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { dropDraft, useDraft } from '../../lib/draft';
import { ReelCard, ReelSkeletons, useReels } from '../../lib/ReelCard';
import { useApp, useMe } from '../../lib/session';
import { PICTURES } from '../../lib/StylePick';
import { C, R } from '../../lib/theme';
import { Icon, Link, Notice, Page, Skeleton, T, tick, usePull } from '../../lib/ui';
import { useNewReel } from '../../lib/useNewReel';

export default function Home() {
  const { t } = useApp();
  const me = useMe();
  const reels = useReels();
  const draft = useDraft();
  const list = reels.data?.pages[0].reels.slice(0, 4) || [];
  const shop = me.data?.shops[0];
  const allowed = me.data?.features.templates || [];
  const start = useNewReel();
  const pull = usePull(me, reels);
  const begin = (template) => {
    tick();
    start(template);
  };
  const resume = () =>
    router.push(draft.clip ? (draft.photos.length ? '/new/style' : '/new/photos') : '/new');
  const empty = reels.data && !list.length;
  const old = (me.isError || reels.isError) && (me.data || reels.data);
  return (
    <Page refresh={pull}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        {shop ? (
          <T quiet size={19} numberOfLines={1} style={{ flex: 1 }}>
            {shop.name}
          </T>
        ) : (
          <Skeleton style={{ height: 24, width: 150 }} />
        )}
        {me.data ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/credits')}
            hitSlop={8}
            style={{
              minHeight: 44,
              borderRadius: 22,
              backgroundColor: C.ink,
              paddingHorizontal: 16,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Icon name="flash" size={18} color={C.yellow} />
            <T bold color={C.white}>
              {t('creditsN', { n: me.data.user.credits })}
            </T>
          </Pressable>
        ) : null}
      </View>
      <T big size={34} accessibilityRole="header" style={{ marginTop: -4 }}>
        {t('homeAsk')}
      </T>
      {old ? <Notice icon="cloud-offline" text={t('offlineOld')} /> : null}
      {!old && me.isError ? (
        <Notice
          icon="cloud-offline"
          text={t('e_network')}
          action={t('tryAgain')}
          onPress={() => me.refetch()}
        />
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('newReel')}
        disabled={!start}
        onPress={() => begin()}
        style={({ pressed }) => [s.hero, { transform: [{ scale: pressed ? 0.98 : 1 }] }]}
      >
        <Image
          source={require('../../../assets/hello.png')}
          style={s.person}
          contentFit="contain"
          contentPosition="bottom"
        />
        <View style={s.heroText}>
          <View style={s.camera}>
            <Icon name="videocam" size={32} color={C.yellow} />
          </View>
          <View>
            <T big size={29} style={{ lineHeight: 34 }}>
              {t('newReel')}
            </T>
            <T bold>{t('newReelSub')}</T>
          </View>
        </View>
      </Pressable>

      {draft && (draft.clip || draft.product) ? (
        <View
          style={{
            borderWidth: 2,
            borderColor: C.ink,
            borderRadius: 22,
            paddingHorizontal: 18,
            paddingTop: 12,
            paddingBottom: 4,
          }}
        >
          <T bold size={20}>
            {t('draft')}
            {draft.product ? `: ${draft.product}` : ''}
          </T>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Link title={t('draftGo')} onPress={resume} />
            <Link title={t('draftDrop')} onPress={dropDraft} />
          </View>
        </View>
      ) : null}

      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginTop: 6,
        }}
      >
        <T big size={24} accessibilityRole="header" style={{ flexShrink: 1 }}>
          {t(empty ? 'tryStyle' : 'myReels')}
        </T>
        {list.length ? (
          <Link title={t('seeAll')} onPress={() => router.navigate('/reels')} />
        ) : null}
      </View>
      {reels.isPending && !reels.isError ? (
        <ReelSkeletons />
      ) : list.length ? (
        [0, 2].map((i) =>
          list[i] ? (
            <View key={i} style={{ flexDirection: 'row', gap: 14 }}>
              <ReelCard reel={list[i]} />
              {list[i + 1] ? <ReelCard reel={list[i + 1]} /> : <View style={{ flex: 1 }} />}
            </View>
          ) : null,
        )
      ) : reels.isError ? null : (
        <View style={{ gap: 10 }}>
          <T quiet style={{ marginTop: -14 }}>
            {t('tryStyleSub')}
          </T>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {Object.keys(PICTURES)
              .filter((k) => allowed.includes(k))
              .map((k) => (
                <Pressable
                  key={k}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('newReel')}, ${t(k)}`}
                  disabled={!start}
                  onPress={() => begin(k)}
                  style={({ pressed }) => ({
                    flex: 1,
                    maxWidth: '48%',
                    opacity: pressed ? 0.8 : 1,
                  })}
                >
                  <Image source={PICTURES[k]} style={s.sample} contentFit="cover" />
                  <T bold center style={{ marginTop: 4 }}>
                    {t(k)}
                  </T>
                </Pressable>
              ))}
          </View>
        </View>
      )}
    </Page>
  );
}

const s = StyleSheet.create({
  hero: { backgroundColor: C.yellow, borderRadius: 28, minHeight: 196, overflow: 'hidden' },
  heroText: {
    flexGrow: 1,
    width: '60%',
    padding: 20,
    paddingRight: 0,
    gap: 14,
    justifyContent: 'space-between',
  },
  person: { position: 'absolute', right: 4, bottom: 0, width: '44%', height: 180 },
  camera: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: C.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sample: { aspectRatio: 9 / 16, borderRadius: R, borderWidth: 1, borderColor: C.line },
});
