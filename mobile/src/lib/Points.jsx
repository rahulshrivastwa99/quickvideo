import { Pressable, View } from 'react-native';
import { togglePoint } from './format';
import { useApp } from './session';
import { C } from './theme';
import { Field, Icon, T, tick } from './ui';
import { POINTS } from './words';

/** Up to three good points. With `speak`, common ones can be tapped instead of typed. */
export function Points({ value, onChange, speak, optional }) {
  const { t, show } = useApp();
  const tap = (word) => {
    tick();
    const next = togglePoint(value, word);
    if (next === value) show('pointsFull');
    else onChange(next);
  };
  return (
    <View style={{ gap: 8 }}>
      <T bold size={17} style={{ marginBottom: -4 }}>
        {t('points')}
        {optional ? <T quiet size={16}>{`  (${t('optional')})`}</T> : null}
      </T>
      {value.map((p, i) =>
        i === 0 || value[i - 1] || p ? (
          <Field
            key={i}
            accessibilityLabel={`${t('points')} ${i + 1}`}
            placeholder={t('pointHint')}
            value={p}
            maxLength={28}
            onChangeText={(v) => onChange(value.map((x, k) => (k === i ? v : x)))}
          />
        ) : null,
      )}
      {speak ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {POINTS[speak].map((word) => {
            const on = value.some((p) => p.trim() === word);
            return (
              <Pressable
                key={word}
                accessibilityRole="checkbox"
                accessibilityLabel={word}
                accessibilityState={{ checked: on }}
                onPress={() => tap(word)}
                hitSlop={2}
                style={{
                  minHeight: 44,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: 14,
                  borderRadius: 22,
                  backgroundColor: on ? C.ink : C.sand,
                }}
              >
                <Icon name={on ? 'checkmark' : 'add'} size={18} color={on ? C.yellow : C.ink} />
                <T bold size={17} color={on ? C.white : C.ink}>
                  {word}
                </T>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}
