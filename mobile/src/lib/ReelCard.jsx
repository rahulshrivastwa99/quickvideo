import { memo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useInfiniteQuery } from '@tanstack/react-query';
import { api } from './api';
import { useApp } from './session';
import { C, R } from './theme';
import { Icon, Skeleton, T } from './ui';

export const isBusy = (r) => ['analysing', 'queued', 'rendering'].includes(r.status);
export const useReels = () =>
  useInfiniteQuery({
    queryKey: ['reels'],
    queryFn: ({ pageParam }) =>
      api('GET', `/v1/reels${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ''}`),
    initialPageParam: null,
    getNextPageParam: (p) => p.next,
    refetchInterval: (q) => (q.state.data?.pages.some((p) => p.reels.some(isBusy)) ? 5000 : false),
  });

const LOOK = {
  ready: ['checkmark-circle', C.green],
  failed: ['alert-circle', C.red],
  needs_check: ['eye', C.ink],
};
export const ReelCard = memo(function ReelCard({ reel, style }) {
  const { t } = useApp();
  const name = reel.fields.product || t('newWord');
  const [icon, color] = LOOK[reel.status] || ['hourglass', C.ink];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${t(`st_${reel.status}`)}`}
      onPress={() => router.push(`/reel/${reel.id}`)}
      style={({ pressed }) => [{ flex: 1, opacity: pressed ? 0.8 : 1 }, style]}
    >
      <View style={[s.cover, isBusy(reel) && { backgroundColor: C.soft }]}>
        {reel.thumbUrl ? (
          <Image
            source={{
              uri: reel.thumbUrl,
              cacheKey: `${reel.id}-${reel.thumbUrl.split('?')[0].split('/').pop()}`,
            }}
            style={{ position: 'absolute', inset: 0 }}
            contentFit="cover"
            transition={150}
          />
        ) : (
          <View style={s.wait}>
            {isBusy(reel) ? (
              <ActivityIndicator size="large" color={C.ink} />
            ) : (
              <Icon name={icon} size={44} color={color} />
            )}
            <T big size={22} center numberOfLines={3}>
              {name}
            </T>
          </View>
        )}
      </View>
      <T bold numberOfLines={1} style={{ marginTop: 6 }}>
        {name}
      </T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: -3 }}>
        <Icon name={icon} size={16} color={color} />
        <T size={16} color={color === C.ink ? C.quiet : color} numberOfLines={1}>
          {t(`st_${reel.status}`)}
        </T>
      </View>
    </Pressable>
  );
});
export const ReelSkeletons = () => (
  <View style={{ flexDirection: 'row', gap: 14 }} accessibilityLabel="…">
    {[0, 1].map((i) => (
      <View key={i} style={{ flex: 1, gap: 8 }}>
        <Skeleton style={{ aspectRatio: 9 / 14 }} />
        <Skeleton style={{ height: 20, width: '70%' }} />
      </View>
    ))}
  </View>
);
const s = StyleSheet.create({
  cover: {
    aspectRatio: 9 / 14,
    borderRadius: R,
    overflow: 'hidden',
    backgroundColor: C.sand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wait: { alignItems: 'center', gap: 12, padding: 14 },
});
