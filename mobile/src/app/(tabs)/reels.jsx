import { FlatList, RefreshControl, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ReelCard, ReelSkeletons, useReels } from '../../lib/ReelCard';
import { useApp } from '../../lib/session';
import { WIDTH } from '../../lib/theme';
import { Icon, Notice, T } from '../../lib/ui';

export default function Reels() {
  const { t } = useApp();
  const inset = useSafeAreaInsets();
  const q = useReels();
  const reels = q.data?.pages.flatMap((p) => p.reels) || [];
  return (
    <FlatList
      data={reels}
      numColumns={2}
      keyExtractor={(r) => r.id}
      renderItem={({ item }) => <ReelCard reel={item} style={{ maxWidth: '48.6%' }} />}
      columnWrapperStyle={{ gap: 14 }}
      style={{ width: '100%', maxWidth: WIDTH, alignSelf: 'center' }}
      contentContainerStyle={{ padding: 20, paddingTop: inset.top + 20, gap: 18 }}
      onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
      refreshControl={<RefreshControl refreshing={false} onRefresh={() => q.refetch()} />}
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          <T big size={34} accessibilityRole="header">
            {t('myReels')}
          </T>
          {q.isError ? (
            <Notice
              icon="cloud-offline"
              text={t(reels.length ? 'offlineOld' : 'e_network')}
              action={t('tryAgain')}
              onPress={() => q.refetch()}
            />
          ) : null}
        </View>
      }
      ListEmptyComponent={
        q.isPending ? (
          <ReelSkeletons />
        ) : q.isError ? null : (
          <View style={{ alignItems: 'center', paddingTop: 60, gap: 6 }}>
            <Icon name="film-outline" size={64} />
            <T bold size={21}>
              {t('noReels')}
            </T>
          </View>
        )
      }
      ListFooterComponent={q.isFetchingNextPage ? <ReelSkeletons /> : null}
    />
  );
}
