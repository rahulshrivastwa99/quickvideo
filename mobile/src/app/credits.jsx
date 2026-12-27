import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { bestPack, perReel } from '../lib/format';
import { canPay, openPayment, waitForPayment } from '../lib/pay';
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
  // The payment we are waiting for. While the bank is busy with it (moving), nothing else can be bought.
  const [pending, setPending] = useState(null);
  const here = useRef(true);
  const turn = useRef(0);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  const fresh = () =>
    Promise.all([credits.refetch(), client.invalidateQueries({ queryKey: ['me'] })]);
  const check = async (id) => {
    // Only the newest look may speak.
    const mine = ++turn.current;
    const on = () => here.current && turn.current === mine;
    setPending({ id, checking: true });
    const p = await waitForPayment(
      id,
      on,
      (x) => on() && setPending({ id, checking: true, moving: x.moving }),
    );
    if (!on()) return;
    const over = p && p.status !== 'open';
    setPending(over ? null : { id, checking: false, moving: !p || p.moving });
    await fresh();
    if (p?.status === 'paid') show('bought');
  };
  const buy = async (p) => {
    setBusy(p.id);
    try {
      const made = await api('POST', '/v1/payments', {
        packId: p.id,
        priceInr: p.priceInr,
        credits: p.credits,
      });
      if (made.url) await openPayment(made.url);
      setBusy('');
      await check(made.id);
    } catch (e) {
      if (e.code === 'price_changed') packs.refetch();
      oops(e);
    } finally {
      setBusy('');
    }
  };
  const mode = packs.data?.buying;
  const canBuy = canPay && (mode === 'on' || mode === 'test');
  const best = bestPack(packs.data?.packs);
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
      {pending ? (
        <View
          accessibilityLiveRegion="polite"
          style={{ borderWidth: 2, borderColor: C.ink, borderRadius: 22, padding: 16, gap: 8 }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            {pending.checking ? (
              <ActivityIndicator color={C.ink} />
            ) : (
              <Icon name="time-outline" size={26} />
            )}
            <T big size={21} style={{ flex: 1 }}>
              {t(pending.checking ? 'paying' : pending.moving ? 'payLater' : 'payNot')}
            </T>
          </View>
          {pending.checking ? null : (
            <>
              <T>{t(pending.moving ? 'payLaterSub' : 'payNotSub')}</T>
              <Button
                title={t('payCheck')}
                kind="plain"
                onPress={() => check(pending.id)}
                style={{ minHeight: 52 }}
              />
            </>
          )}
        </View>
      ) : null}
      {!canPay ? <Notice icon="information-circle" text={t('storeNoBuy')} /> : null}
      {canPay && packs.data && !canBuy ? (
        <Notice icon="chatbubble-ellipses" text={t('askAdmin')} />
      ) : null}
      {canBuy && mode === 'test' ? <Notice icon="flask" text={t('testBuy')} /> : null}
      {canPay && packs.isPending && !packs.isError ? <Skeleton style={{ height: 220 }} /> : null}
      {(canPay ? packs.data?.packs : [])?.map((p) => (
        <View
          key={p.id}
          style={{
            borderWidth: 2,
            borderColor: p.id === best ? C.ink : C.line,
            backgroundColor: p.id === best ? C.soft : C.white,
            borderRadius: 22,
            padding: 16,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <View style={{ flex: 1 }}>
            <T big size={24}>
              {t('creditsN', { n: p.credits })}
            </T>
            <T quiet={p.id !== best} size={17}>
              {t('perReel', { n: perReel(p).toLocaleString('en-IN') })}
            </T>
            {p.id === best ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Icon name="pricetag" size={16} color={C.green} />
                <T bold size={16} color={C.green}>
                  {t('bestPack')}
                </T>
              </View>
            ) : null}
          </View>
          {canBuy ? (
            <Button
              title={`${t('buy')} ₹${p.priceInr.toLocaleString('en-IN')}`}
              kind={!best || p.id === best ? 'main' : 'plain'}
              busy={busy === p.id}
              disabled={Boolean(busy || pending?.moving)}
              onPress={() => buy(p)}
              style={{ minHeight: 54 }}
            />
          ) : (
            <T big size={22}>
              ₹{p.priceInr.toLocaleString('en-IN')}
            </T>
          )}
        </View>
      ))}
      {canBuy ? (
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
          <Icon name="lock-closed" size={18} color={C.quiet} />
          <T quiet size={16}>
            {t('paySafe')}
          </T>
        </View>
      ) : null}
      {credits.data?.payments?.length ? (
        <View>
          <T big size={22}>
            {t('payments')}
          </T>
          {credits.data.payments.map((p) => (
            <View
              key={p.id}
              style={{ paddingVertical: 10, borderBottomWidth: 1, borderColor: C.line }}
            >
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <T bold style={{ flex: 1 }}>
                  ₹{p.priceInr.toLocaleString('en-IN')}, {t('creditsN', { n: p.credits })}
                </T>
                <T bold color={p.status === 'paid' ? C.green : C.ink}>
                  {t(`pay_${p.status}`, { n: p.refundInr.toLocaleString('en-IN') })}
                </T>
              </View>
              <T quiet size={15} selectable>
                {day(p.createdAt)}, {p.number}
              </T>
            </View>
          ))}
        </View>
      ) : null}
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
