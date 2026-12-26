import { Pressable, RefreshControl, View } from 'react-native';
import { router } from 'expo-router';
import { dropDraft, startDraft, useDraft } from '../../lib/draft';
import { ReelCard, ReelSkeletons, useReels } from '../../lib/ReelCard';
import { useApp, useMe } from '../../lib/session';
import { C } from '../../lib/theme';
import { Icon, Link, Notice, Page, Skeleton, T, tick } from '../../lib/ui';

export default function Home() {
  const { t } = useApp();
  const me = useMe();
  const reels = useReels();
  const draft = useDraft();
  const list = reels.data?.pages[0].reels.slice(0, 4) || [];
  const shop = me.data?.shops[0];
  const begin = () => {
    tick();
    startDraft(shop.id);
    router.push('/new');
  };
  const resume = () =>
    router.push(draft.clip ? (draft.photos.length ? '/new/style' : '/new/photos') : '/new');
  const old = (me.isError || reels.isError) && (me.data || reels.data);
  return (
    <Page
      refresh={
        <RefreshControl
          refreshing={false}
          onRefresh={() => {
            me.refetch();
            reels.refetch();
          }}
        />
      }
    >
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
        disabled={!shop}
        onPress={begin}
        style={({ pressed }) => ({
          backgroundColor: C.yellow,
          borderRadius: 28,
          padding: 24,
          minHeight: 170,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 18,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        })}
      >
        <View
          style={{
            width: 82,
            height: 82,
            borderRadius: 41,
            backgroundColor: C.ink,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name="videocam" size={42} color={C.yellow} />
        </View>
        <View style={{ flex: 1 }}>
          <T big size={30} style={{ lineHeight: 36 }}>
            {t('newReel')}
          </T>
          <T size={19}>{t('newReelSub')}</T>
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
        <T big size={24}>
          {t('myReels')}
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
        <View
          style={{ backgroundColor: C.sand, borderRadius: 22, padding: 24, alignItems: 'center' }}
        >
          <Icon name="film" size={48} color={C.quiet} />
          <T bold size={20} center>
            {t('noReels')}
          </T>
          <T quiet center>
            {t('noReelsSub')}
          </T>
        </View>
      )}
    </Page>
  );
}
