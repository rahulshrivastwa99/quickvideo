import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  BackHandler,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useIsFocused } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from './session';
import { C, F, R, WIDTH } from './theme';

export const tick = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
};
export const Icon = ({ name, size = 24, color = C.ink }) => (
  <Ionicons name={name} size={size} color={color} />
);

/** True when the phone is set to show less movement. */
export function useStill() {
  const [still, setStill] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then(setStill)
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    return () => sub?.remove();
  }, []);
  return still;
}

/** While `on` is true and the screen is in front, Android's back button does this instead of leaving. */
export function useBack(on, fn) {
  const now = useRef(fn);
  const front = useIsFocused();
  useEffect(() => {
    now.current = fn;
  });
  useEffect(() => {
    if (!on || !front || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      now.current();
      return true;
    });
    return () => sub.remove();
  }, [on, front]);
}

/** Pull down to load again. The spinner stays until the new data is here. */
export function usePull(...queries) {
  const [pulling, setPulling] = useState(false);
  return (
    <RefreshControl
      refreshing={pulling}
      colors={[C.ink]}
      tintColor={C.ink}
      onRefresh={async () => {
        setPulling(true);
        await Promise.all(queries.map((q) => q.refetch()));
        setPulling(false);
      }}
    />
  );
}

export function T({ big, bold, quiet, size = 18, color, center, style, ...p }) {
  return (
    <Text
      {...p}
      maxFontSizeMultiplier={1.6}
      style={[
        {
          fontFamily: big ? F.big : bold ? F.bold : F.body,
          fontSize: size,
          lineHeight: Math.round(size * (big ? 1.3 : 1.45)),
          color: color || (quiet ? C.quiet : C.ink),
          textAlign: center ? 'center' : undefined,
        },
        style,
      ]}
    />
  );
}

export function Button({ title, icon, onPress, kind = 'main', busy, disabled, style, hint }) {
  const off = disabled || busy;
  const bg = { main: C.yellow, dark: C.ink, plain: C.white, danger: C.white }[kind];
  const fg = kind === 'dark' ? C.white : kind === 'danger' ? C.red : C.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={hint}
      accessibilityState={{ disabled: Boolean(off), busy: Boolean(busy) }}
      disabled={off}
      onPress={() => {
        tick();
        onPress?.();
      }}
      style={({ pressed }) => [
        s.button,
        {
          backgroundColor: bg,
          opacity: disabled ? 0.45 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
        (kind === 'plain' || kind === 'danger') && {
          borderWidth: 2,
          borderColor: kind === 'danger' ? C.red : C.ink,
        },
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : icon ? (
        <Icon name={icon} size={26} color={fg} />
      ) : null}
      <T big size={22} color={fg} numberOfLines={1} adjustsFontSizeToFit style={{ flexShrink: 1 }}>
        {title}
      </T>
    </Pressable>
  );
}

export function Field({ label, optional, prefix, style, inputStyle, error, ...p }) {
  const { t } = useApp();
  const [on, setOn] = useState(false);
  return (
    <View style={style}>
      {label ? (
        <T bold size={17} style={{ marginBottom: 4 }}>
          {label}
          {optional ? <T quiet size={16}>{`  (${t('optional')})`}</T> : null}
        </T>
      ) : null}
      <View style={[s.field, on && { borderColor: C.ink }, error && { borderColor: C.red }]}>
        {prefix ? (
          <T bold size={21} style={{ marginRight: 8 }}>
            {prefix}
          </T>
        ) : null}
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={C.hint}
          maxFontSizeMultiplier={1.4}
          {...p}
          onFocus={(e) => {
            setOn(true);
            p.onFocus?.(e);
          }}
          onBlur={(e) => {
            setOn(false);
            p.onBlur?.(e);
          }}
          style={[s.input, !p.value && { fontFamily: F.body }, inputStyle]}
        />
      </View>
      {error ? (
        <T size={16} color={C.red} accessibilityLiveRegion="polite">
          {error}
        </T>
      ) : null}
    </View>
  );
}

/**
 * A page with a title, a scrolling middle and one main button that stays in reach of the thumb.
 * The back button stays at the top while the middle scrolls. `onBack` replaces going back.
 */
export function Page({ title, sub, back, onBack, step, footer, children, center, refresh, right }) {
  const inset = useSafeAreaInsets();
  const { t } = useApp();
  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: C.white }}
      behavior={Platform.OS === 'web' ? undefined : 'padding'}
    >
      {back ? (
        <View style={[s.top, { paddingTop: inset.top + 4 }]}>
          <Round
            icon="arrow-back"
            label={t('back')}
            onPress={onBack || (() => (router.canGoBack() ? router.back() : router.replace('/')))}
            style={{ marginLeft: -12 }}
          />
          {step ? (
            <View
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={`${step} / 3`}
              style={s.steps}
            >
              {[1, 2, 3].map((n) => (
                <View key={n} style={[s.step, n <= step && { backgroundColor: C.ink }]} />
              ))}
            </View>
          ) : (
            <View style={{ flex: 1 }} />
          )}
          {right}
        </View>
      ) : null}
      <ScrollView
        style={{ flex: 1 }}
        refreshControl={refresh}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          s.page,
          { paddingTop: back ? 4 : inset.top + 20 },
          center && { flexGrow: 1, justifyContent: 'center' },
        ]}
      >
        {title ? (
          <T big size={32} accessibilityRole="header">
            {title}
          </T>
        ) : null}
        {sub ? (
          <T quiet size={19} style={{ marginBottom: 6 }}>
            {sub}
          </T>
        ) : null}
        {children}
      </ScrollView>
      {footer ? (
        <View style={[s.footer, { paddingBottom: inset.bottom + 14 }]}>{footer}</View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

export const Round = ({
  icon,
  label,
  onPress,
  color = C.ink,
  bg = 'transparent',
  size = 48,
  style,
}) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={label}
    onPress={onPress}
    hitSlop={6}
    style={({ pressed }) => [
      {
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: bg,
        opacity: pressed ? 0.6 : 1,
      },
      style,
    ]}
  >
    <Icon name={icon} size={size * 0.54} color={color} />
  </Pressable>
);

export function Switch({ label, value, onChange, disabled }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => {
        tick();
        onChange(!value);
      }}
      style={[s.row, { opacity: disabled ? 0.5 : 1 }]}
    >
      <T bold size={19} style={{ flex: 1 }}>
        {label}
      </T>
      <View style={[s.track, value && { backgroundColor: C.yellow, borderColor: C.ink }]}>
        <View style={[s.knob, value && { marginLeft: 24, backgroundColor: C.ink }]} />
      </View>
    </Pressable>
  );
}

/** Rows that belong together, on one soft card. */
export const Group = ({ title, children }) => (
  <View style={{ gap: 6 }}>
    {title ? (
      <T bold quiet size={17} accessibilityRole="header">
        {title}
      </T>
    ) : null}
    <View style={s.group}>{children}</View>
  </View>
);

/** Two or more short choices side by side. */
export function Segment({ label, options, value, onChange, style }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[s.segment, style]}>
      {options.map(([k, name]) => {
        const on = k === value;
        return (
          <Pressable
            key={k}
            accessibilityRole="radio"
            accessibilityLabel={name}
            accessibilityState={{ checked: on }}
            onPress={() => {
              if (on) return;
              tick();
              onChange(k);
            }}
            style={[s.part, on && { backgroundColor: C.ink }]}
          >
            <T bold size={17} color={on ? C.white : C.ink} numberOfLines={1}>
              {name}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}
export const LANGS = [
  ['hi', 'हिंदी'],
  ['en', 'English'],
];

export const Row = ({ icon, label, value, onPress, danger }) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={value ? `${label}, ${value}` : label}
    onPress={onPress}
    style={({ pressed }) => [s.row, pressed && { opacity: 0.6 }]}
  >
    <Icon name={icon} color={danger ? C.red : C.ink} />
    <T bold size={19} color={danger ? C.red : C.ink} style={{ flex: 1 }}>
      {label}
    </T>
    {value ? <T quiet>{value}</T> : null}
    <Icon name="chevron-forward" size={20} color={C.quiet} />
  </Pressable>
);

export function Skeleton({ style }) {
  const a = useRef(new Animated.Value(0.5)).current;
  const still = useStill();
  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(a, { toValue: 1, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(a, { toValue: 0.5, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [a, still]);
  return (
    <Animated.View
      importantForAccessibility="no-hide-descendants"
      style={[{ backgroundColor: '#EFE9DD', borderRadius: R, opacity: a }, style]}
    />
  );
}

export function Notice({ icon, text, action, onPress }) {
  return (
    <View style={s.notice} accessibilityLiveRegion="polite">
      <Icon name={icon} />
      <T style={{ flex: 1 }}>{text}</T>
      {action ? (
        <Pressable accessibilityRole="button" onPress={onPress} style={s.link}>
          <T bold style={{ textDecorationLine: 'underline' }}>
            {action}
          </T>
        </Pressable>
      ) : null}
    </View>
  );
}
export const Link = ({ title, onPress, disabled }) => (
  <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled} style={s.link}>
    <T
      bold
      size={19}
      color={disabled ? C.quiet : C.ink}
      style={{ textDecorationLine: disabled ? 'none' : 'underline' }}
    >
      {title}
    </T>
  </Pressable>
);

export function Overlays() {
  const { toast, closeToast, question, answer, t } = useApp();
  const inset = useSafeAreaInsets();
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(closeToast, 3500);
    return () => clearTimeout(id);
  }, [toast]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      {toast ? (
        <View pointerEvents="box-none" style={[s.toastWrap, { top: inset.top + 10 }]}>
          <Pressable
            onPress={closeToast}
            accessibilityRole="alert"
            accessibilityLiveRegion="assertive"
            style={[s.toast, toast.kind === 'bad' && { backgroundColor: C.red }]}
          >
            <Icon
              name={toast.kind === 'bad' ? 'alert-circle' : 'checkmark-circle'}
              color={toast.kind === 'bad' ? C.white : C.yellow}
            />
            <T bold color={C.white} style={{ flexShrink: 1 }}>
              {toast.text}
            </T>
          </Pressable>
        </View>
      ) : null}
      <Modal
        visible={Boolean(question)}
        transparent
        animationType="fade"
        onRequestClose={() => answer(false)}
      >
        <View style={s.shade}>
          <View style={[s.sheet, { paddingBottom: inset.bottom + 20 }]} accessibilityViewIsModal>
            <T big size={26}>
              {question?.title}
            </T>
            {question?.sub ? (
              <T quiet size={19}>
                {question.sub}
              </T>
            ) : null}
            <View style={{ height: 8 }} />
            <Button
              title={question?.yes || ''}
              kind={question?.danger ? 'danger' : 'main'}
              onPress={() => answer(true)}
            />
            <Button
              title={question?.no || t('no')}
              kind={question?.danger ? 'main' : 'plain'}
              onPress={() => answer(false)}
            />
          </View>
        </View>
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  page: {
    width: '100%',
    maxWidth: WIDTH,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingBottom: 28,
    gap: 14,
  },
  top: {
    width: '100%',
    maxWidth: WIDTH,
    alignSelf: 'center',
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  steps: { flex: 1, flexDirection: 'row', gap: 6, paddingRight: 4 },
  step: { flex: 1, height: 6, borderRadius: 3, backgroundColor: C.line },
  footer: {
    width: '100%',
    maxWidth: WIDTH,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 10,
    backgroundColor: C.white,
  },
  button: {
    minHeight: 62,
    borderRadius: R,
    paddingHorizontal: 18,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: C.line,
    borderRadius: 14,
    paddingHorizontal: 14,
    backgroundColor: C.white,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 54,
    fontFamily: F.bold,
    fontSize: 21,
    color: C.ink,
    paddingVertical: 8,
    outlineStyle: 'none',
  },
  row: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 8,
  },
  group: { backgroundColor: C.sand, borderRadius: 22, paddingHorizontal: 18, paddingVertical: 4 },
  segment: {
    flexDirection: 'row',
    backgroundColor: C.sand,
    borderRadius: 16,
    padding: 4,
    gap: 4,
  },
  part: {
    flexGrow: 1,
    minHeight: 44,
    borderRadius: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  track: {
    width: 56,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#EDE7DB',
    borderWidth: 2,
    borderColor: C.quiet,
    justifyContent: 'center',
  },
  knob: { width: 24, height: 24, borderRadius: 12, marginLeft: 2, backgroundColor: C.quiet },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: C.soft,
    borderRadius: R,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  link: { minHeight: 48, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 6 },
  toastWrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: C.ink,
    borderRadius: R,
    paddingHorizontal: 18,
    paddingVertical: 12,
    maxWidth: WIDTH,
  },
  shade: {
    flex: 1,
    backgroundColor: 'rgba(23,18,13,.55)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: WIDTH,
    backgroundColor: C.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 24,
    gap: 10,
  },
});
