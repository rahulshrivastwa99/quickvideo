import { Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import { useApp } from './session';
import { C, R } from './theme';
import { Icon, T, tick } from './ui';

const PICTURES = {
  bazaar: require('../../assets/styles/bazaar.jpg'),
  shringar: require('../../assets/styles/shringar.jpg'),
  saaf: require('../../assets/styles/saaf.jpg'),
};
export function StylePick({ value, allowed, onChange }) {
  const { t } = useApp();
  return (
    <View style={{ flexDirection: 'row', gap: 10 }} accessibilityRole="radiogroup">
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
            style={{ flex: 1, opacity: off ? 0.45 : 1 }}
          >
            <View
              style={{
                borderRadius: R + 4,
                borderWidth: 4,
                borderColor: on ? C.ink : 'transparent',
                padding: 2,
              }}
            >
              <Image
                source={PICTURES[k]}
                style={{ aspectRatio: 9 / 16, borderRadius: R - 2 }}
                contentFit="cover"
              />
              {on || off ? (
                <View
                  style={{
                    position: 'absolute',
                    right: 8,
                    top: 8,
                    backgroundColor: C.yellow,
                    borderRadius: 16,
                    width: 32,
                    height: 32,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name={off ? 'lock-closed' : 'checkmark'} size={20} />
                </View>
              ) : null}
            </View>
            <T big size={20} center>
              {t(k)}
            </T>
            <T quiet size={15} center style={{ lineHeight: 20 }}>
              {off ? t('locked') : t(`${k}Sub`)}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}
