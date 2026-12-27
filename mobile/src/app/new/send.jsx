import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { dropDraft, getDraft } from '../../lib/draft';
import { sendDraft } from '../../lib/send';
import { useApp } from '../../lib/session';
import { C } from '../../lib/theme';
import { Button, Icon, Link, Page, T } from '../../lib/ui';

export default function Send() {
  useKeepAwake('work', { suppressDeactivateWarnings: true });
  const { t, oops } = useApp();
  const client = useQueryClient();
  const [part, setPart] = useState(0);
  const [error, setError] = useState(null);
  const running = useRef(false);
  const go = useCallback(async () => {
    const d = getDraft();
    if (running.current) return;
    if (!d?.clip) return router.replace('/');
    running.current = true;
    setError(null);
    try {
      const id = await sendDraft(d, setPart);
      client.invalidateQueries({ queryKey: ['reels'] });
      router.dismissTo('/');
      router.push(`/reel/${id}`);
      await dropDraft();
    } catch (e) {
      setError(e);
      if (e.code !== 'network') oops(e);
    } finally {
      running.current = false;
    }
  }, [client, oops]);
  useEffect(() => {
    go();
  }, [go]);
  const net = error?.code === 'network' || error?.code === 'upload_not_done';
  const n = Math.round(part * 100);
  return (
    <Page
      center
      footer={
        error ? (
          <>
            <Button title={t('tryAgain')} onPress={go} />
            <Link title={t('back')} onPress={() => router.back()} />
          </>
        ) : null
      }
    >
      <View style={{ alignItems: 'center', gap: 8 }}>
        <View
          style={{
            width: 130,
            height: 130,
            borderRadius: 65,
            backgroundColor: error ? C.sand : C.yellow,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name={error ? 'cloud-offline' : 'cloud-upload'} size={66} />
        </View>
        <T big size={32} center style={{ marginTop: 10 }}>
          {!error ? t('sending') : net ? t('sendStopped') : t(`e_${error.code}`)}
        </T>
        <T quiet size={19} center>
          {error ? t('sendStoppedSub') : t('sendingSub')}
        </T>
        {error ? null : (
          <>
            <View
              accessibilityRole="progressbar"
              accessibilityValue={{ min: 0, max: 100, now: n }}
              style={{
                width: '100%',
                height: 16,
                borderRadius: 8,
                backgroundColor: C.line,
                overflow: 'hidden',
                marginTop: 14,
              }}
            >
              <View
                style={{
                  width: `${Math.max(4, n)}%`,
                  height: 16,
                  backgroundColor: C.ink,
                  borderRadius: 8,
                }}
              />
            </View>
            <T bold size={20}>
              {n}%
            </T>
          </>
        )}
      </View>
    </Page>
  );
}
