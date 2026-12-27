import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useApp } from './session';
import { C, R } from './theme';
import { Icon, T, tick } from './ui';

export const PICTURES = {
  bazaar: require('../../assets/styles/bazaar.jpg'),
  shringar: require('../../assets/styles/shringar.jpg'),
  saaf: require('../../assets/styles/saaf.jpg'),
};
/** One big picture of the chosen style, with the choices next to it. */
export function StylePick({ value, allowed, onChange }) {
  const { t } = useApp();
  return (
    <View style={s.row}>
      <Image
        source={PICTURES[value]}
        style={s.big}
        contentFit="cover"
        transition={150}
        accessibilityLabel={t(value)}
      />
      <View style={s.list} accessibilityRole="radiogroup">
        {Object.keys(PICTURES).map((k) => {
          const on = k === value;
          const off = !allowed.includes(k);
          return (
            <Pressable
              key={k}
              accessibilityRole="radio"
              accessibilityLabel={`${t(k)}, ${off ? t('locked') : t(`${k}Sub`)}`}
              accessibilityState={{ checked: on, disabled: off }}
              disabled={off}
              onPress={() => {
                tick();
                onChange(k);
              }}
              style={[s.choice, on && s.on, off && { opacity: 0.6 }]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <T big size={20} numberOfLines={1} style={{ flex: 1 }}>
                  {t(k)}
                </T>
                {on || off ? (
                  <Icon name={off ? 'lock-closed' : 'checkmark-circle'} size={22} />
                ) : null}
              </View>
              <T quiet={!on} size={16} style={{ lineHeight: 21 }}>
                {off ? t('locked') : t(`${k}Sub`)}
              </T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  big: {
    flex: 1.15,
    aspectRatio: 9 / 16,
    borderRadius: R + 4,
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.sand,
  },
  list: { flex: 1, gap: 10 },
  choice: {
    flex: 1,
    minHeight: 76,
    justifyContent: 'center',
    borderRadius: R,
    borderWidth: 2,
    borderColor: C.line,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  on: { borderColor: C.ink, backgroundColor: C.soft },
});
