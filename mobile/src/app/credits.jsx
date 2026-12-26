import { useState } from 'react';
import { View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useApp } from '../lib/session';
import { C } from '../lib/theme';
import { Button, Icon, Notice, Page, Skeleton, T } from '../lib/ui';

export default function Credits() {
  const { t, lang, oops, show } = useApp();
  const client = useQueryClient();
  const packs = useQuery({ queryKey: ['packs', lang], queryFn: () => api('GET', '/v1/packs') });
  const credits = useQuery({
    queryKey: ['credits'],
    queryFn: () => api('GET', '/v1/credits'),
    staleTime: 0,
  });
  const [busy, setBusy] = useState('');
  const buy = async (p) => {
    setBusy(p.id);
    try {
      await api('POST', '/v1/purchases', { packId: p.id, transactionId: Crypto.randomUUID() });
      await Promise.all([credits.refetch(), client.invalidateQueries({ queryKey: ['me'] })]);
      show('bought');
    } catch (e) {
      oops(e);
    } finally {
      setBusy('');
    }
  };
  const canBuy = packs.data?.buying === 'mock';
  const day = (d) =>
    new Date(d).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      day: 'numeric',
      month: 'short',
    });
  return (
    <Page back title={t('creditsTitle')}>
      <View
        style={{
          backgroundColor: C.yellow,
          borderRadius: 28,
          padding: 22,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 16,
        }}
      >
        <Icon name="flash" size={48} />
        <View>
          {credits.data ? (
            <T big size={48} style={{ lineHeight: 56 }}>
              {credits.data.credits}
            </T>
          ) : (
            <Skeleton style={{ height: 52, width: 70 }} />
          )}
          <T>{t('creditsSub')}</T>
        </View>
      </View>
      {packs.isError || credits.isError ? (
        <Notice
          icon="cloud-offline"
          text={t('e_network')}
          action={t('tryAgain')}
          onPress={() => {
            packs.refetch();
            credits.refetch();
          }}
        />
      ) : null}
      {packs.data && !canBuy ? <Notice icon="chatbubble-ellipses" text={t('askAdmin')} /> : null}
      {canBuy ? <Notice icon="flask" text={t('testBuy')} /> : null}
      {packs.isPending && !packs.isError ? <Skeleton style={{ height: 220 }} /> : null}
      {packs.data?.packs.map((p) => (
        <View
          key={p.id}
          style={{
            borderWidth: 2,
            borderColor: C.line,
            borderRadius: 22,
            padding: 16,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <View style={{ flex: 1 }}>
            <T big size={23}>
              {t('creditsN', { n: p.credits })}
            </T>
            <T quiet>
              {p.name}, ₹{p.priceInr.toLocaleString('en-IN')}
            </T>
          </View>
          {canBuy ? (
            <Button
              title={t('buy')}
              busy={busy === p.id}
              disabled={Boolean(busy)}
              onPress={() => buy(p)}
              style={{ minHeight: 52, minWidth: 96 }}
            />
          ) : null}
        </View>
      ))}
      {credits.data?.entries.length ? (
        <View>
          <T big size={22}>
            {t('history')}
          </T>
          {credits.data.entries.map((e) => (
            <View
              key={e.id}
              style={{
                flexDirection: 'row',
                minHeight: 50,
                alignItems: 'center',
                borderBottomWidth: 1,
                borderColor: C.line,
              }}
            >
              <T style={{ flex: 1 }}>{t(`h_${e.reason}`)}</T>
              <T quiet style={{ marginRight: 16 }}>
                {day(e.createdAt)}
              </T>
              <T bold color={e.amount > 0 ? C.green : C.ink}>
                {e.amount > 0 ? '+' : '−'}
                {Math.abs(e.amount)}
              </T>
            </View>
          ))}
        </View>
      ) : null}
    </Page>
  );
}
