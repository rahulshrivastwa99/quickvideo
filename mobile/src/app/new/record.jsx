import { useEffect, useRef, useState } from 'react';
import { AppState, Linking, Pressable, ScrollView, View } from 'react-native';
import { CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import { useKeepAwake } from 'expo-keep-awake';
import { Redirect, router, useIsFocused } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVideoPlayer, VideoView } from 'expo-video';
import { changeDraft, useDraft } from '../../lib/draft';
import { keep } from '../../lib/files';
import { clock } from '../../lib/format';
import { useApp, useMe } from '../../lib/session';
import { C, F, WIDTH } from '../../lib/theme';
import { Button, Icon, Page, Round, T, tick, useBack } from '../../lib/ui';

/** Lines to read. The one to say now is yellow, moving at an easy talking speed. */
function Prompter({ script, at }) {
  const lines = script
    .match(/[^।.!?]+[।.!?]*/g)
    ?.map((s) => s.trim())
    .filter(Boolean) || [script];
  const sizes = lines.map((l) => l.split(/\s+/).length * 0.42 + 0.5);
  const box = useRef(null);
  const tops = useRef([]);
  let now = 0;
  for (let i = 0, sum = 0; i < lines.length; i++) {
    sum += sizes[i];
    now = i;
    if (at < sum) break;
  }
  useEffect(() => {
    box.current?.scrollTo({ y: Math.max(0, (tops.current[now] || 0) - 34), animated: true });
  }, [now]);
  return (
    <ScrollView ref={box} style={{ maxHeight: 190 }} showsVerticalScrollIndicator={false}>
      {lines.map((l, i) => (
        <T
          key={i}
          big
          size={27}
          onLayout={(e) => (tops.current[i] = e.nativeEvent.layout.y)}
          color={i === now ? C.yellow : i < now ? '#9A9086' : C.white}
        >
          {l}
        </T>
      ))}
    </ScrollView>
  );
}

function Review({ uri, again, use, busy }) {
  const { t } = useApp();
  const inset = useSafeAreaInsets();
  useBack(true, () => busy || again());
  const player = useVideoPlayer({ uri }, (p) => {
    p.loop = true;
    p.play();
  });
  return (
    <View style={{ flex: 1, backgroundColor: C.ink }}>
      <VideoView player={player} style={{ flex: 1 }} contentFit="contain" nativeControls />
      <View
        style={{
          flexDirection: 'row',
          gap: 12,
          padding: 20,
          paddingBottom: inset.bottom + 20,
          width: '100%',
          maxWidth: WIDTH,
          alignSelf: 'center',
        }}
      >
        <Button
          title={t('again')}
          kind="plain"
          onPress={again}
          disabled={busy}
          style={{ flex: 1 }}
        />
        <Button title={t('useIt')} onPress={use} busy={busy} style={{ flex: 1.4 }} />
      </View>
    </View>
  );
}

export default function Record() {
  useKeepAwake('work', { suppressDeactivateWarnings: true });
  const { t, show } = useApp();
  const me = useMe();
  const d = useDraft();
  const focused = useIsFocused();
  const inset = useSafeAreaInsets();
  const [cam, askCam] = useCameraPermissions();
  const [mic, askMic] = useMicrophonePermissions();
  const camera = useRef(null);
  const [ready, setReady] = useState(false);
  const [facing, setFacing] = useState('back');
  const [count, setCount] = useState(0);
  const [since, setSince] = useState(0);
  const [at, setAt] = useState(0);
  const [clip, setClip] = useState(null);
  const [busy, setBusy] = useState(false);
  const max = me.data?.features.maxClipSeconds || 30;
  const on = since > 0;

  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => setAt((Date.now() - since) / 1000), 200);
    return () => clearInterval(id);
  }, [on, since]);
  // A call or another app in the middle: keep what was recorded until then.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') {
        setCount(0);
        camera.current?.stopRecording();
      }
    });
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!count) return;
    const id = setTimeout(() => (count === 1 ? (setCount(0), begin()) : setCount(count - 1)), 800);
    return () => clearTimeout(id);
  }, [count]); // eslint-disable-line react-hooks/exhaustive-deps

  // Android's back button stops the countdown or the recording first, so nothing is lost by accident.
  useBack(on || count > 0, () => (on ? camera.current?.stopRecording() : setCount(0)));

  if (!d) return <Redirect href="/" />;

  const begin = async () => {
    setAt(0);
    const t0 = Date.now();
    setSince(t0);
    try {
      const r = await camera.current.recordAsync({ maxDuration: max });
      if (Date.now() - t0 < 3000) show('tooShort', 'bad');
      else if (r?.uri) setClip(r.uri);
      else show('camError', 'bad');
    } catch {
      show('camError', 'bad');
    } finally {
      setSince(0);
    }
  };
  const use = async () => {
    setBusy(true);
    try {
      const mov = /\.mov$/i.test(clip);
      changeDraft({
        clip: {
          ...(await keep(clip, `clip-${Date.now()}.${mov ? 'mov' : 'mp4'}`)),
          mime: mov ? 'video/quicktime' : 'video/mp4',
        },
      });
      router.replace('/new/photos');
    } catch {
      show('camError', 'bad');
      setBusy(false);
    }
  };

  if (!cam || !mic) return <View style={{ flex: 1, backgroundColor: C.ink }} />;
  if (!cam.granted || !mic.granted) {
    const blocked = (!cam.granted && !cam.canAskAgain) || (!mic.granted && !mic.canAskAgain);
    return (
      <Page
        back
        center
        footer={
          <Button
            title={blocked ? t('openSettings') : t('allow')}
            onPress={async () => {
              if (blocked) return Linking.openSettings();
              if (!cam.granted) await askCam();
              if (!mic.granted) await askMic();
            }}
          />
        }
      >
        <Icon name="videocam" size={72} />
        <T big size={30}>
          {t('cameraWhy')}
        </T>
      </Page>
    );
  }
  if (clip) return <Review uri={clip} busy={busy} again={() => setClip(null)} use={use} />;
  const late = on && max - at <= 5;
  return (
    <View style={{ flex: 1, backgroundColor: C.ink }}>
      {focused ? (
        <CameraView
          ref={camera}
          style={{ position: 'absolute', inset: 0 }}
          mode="video"
          facing={facing}
          videoQuality="1080p"
          videoBitrate={8000000}
          onCameraReady={() => setReady(true)}
          onMountError={() => show('camError', 'bad')}
        />
      ) : null}
      <View
        style={{
          backgroundColor: 'rgba(23,18,13,.82)',
          paddingTop: inset.top + 6,
          paddingHorizontal: 20,
          paddingBottom: 16,
        }}
      >
        <View style={{ width: '100%', maxWidth: WIDTH, alignSelf: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52 }}>
            {on ? (
              <View
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: 7,
                  backgroundColor: C.live,
                  marginRight: 10,
                }}
              />
            ) : (
              <Round
                icon="close"
                label={t('close')}
                color={C.white}
                onPress={() => router.back()}
                style={{ marginLeft: -12 }}
              />
            )}
            <T color={C.white} style={{ flex: 1 }}>
              {t('readThis')}
            </T>
            <T bold color={late ? C.yellow : C.white} style={{ fontVariant: ['tabular-nums'] }}>
              {clock(at)} / {clock(max)}
            </T>
          </View>
          <View
            style={{
              height: 5,
              borderRadius: 3,
              marginBottom: 10,
              overflow: 'hidden',
              backgroundColor: 'rgba(255,255,255,.25)',
            }}
          >
            <View
              style={{
                height: 5,
                borderRadius: 3,
                width: `${on ? Math.min(100, (at / max) * 100) : 0}%`,
                backgroundColor: late ? C.yellow : C.live,
              }}
            />
          </View>
          <Prompter script={d.script} at={on ? at : 0} />
        </View>
      </View>
      <View
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
        pointerEvents="none"
      >
        {count ? (
          <T big size={130} color={C.yellow} style={{ fontFamily: F.big }}>
            {count}
          </T>
        ) : null}
      </View>
      <View
        style={{
          alignItems: 'center',
          paddingBottom: inset.bottom + 26,
          paddingTop: 14,
          backgroundColor: 'rgba(23,18,13,.55)',
        }}
      >
        <T bold color={C.white} size={19}>
          {on ? t('stopRec') : t('recordTip')}
        </T>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10 }}>
          <View style={{ width: 84 }} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={on ? t('stopRec') : t('startRec')}
            disabled={!ready || count > 0}
            onPress={() => {
              tick();
              if (on) camera.current?.stopRecording();
              else setCount(3);
            }}
            style={{
              width: 92,
              height: 92,
              borderRadius: 46,
              borderWidth: 5,
              borderColor: C.white,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: ready ? 1 : 0.5,
            }}
          >
            <View
              style={{
                width: on ? 38 : 70,
                height: on ? 38 : 70,
                borderRadius: on ? 9 : 35,
                backgroundColor: on ? C.live : C.yellow,
              }}
            />
          </Pressable>
          <View style={{ width: 84, alignItems: 'flex-end' }}>
            {on || count ? null : (
              <Round
                icon="camera-reverse"
                label={t('flip')}
                color={C.white}
                bg="rgba(0,0,0,.45)"
                size={56}
                onPress={() => setFacing(facing === 'back' ? 'front' : 'back')}
              />
            )}
          </View>
        </View>
      </View>
    </View>
  );
}
