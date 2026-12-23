import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import AppText from './AppText';
import Icon, { type IconName } from './Icon';
import { C, SHADOW } from '@/theme';

type ButtonType = 'primary' | 'secondary' | 'ghost' | 'danger';

const COLORS: Record<ButtonType, { bg: string; pressed: string; text: string; border?: string }> = {
  primary: { bg: C.p500, pressed: C.p600, text: C.white },
  secondary: { bg: C.white, pressed: C.p50, text: C.pInk, border: C.border },
  ghost: { bg: 'transparent', pressed: C.p50, text: C.pInk },
  danger: { bg: C.danger, pressed: C.dangerInk, text: C.white }
};

type Props = {
  title: string;
  onPress?: () => void;
  type?: ButtonType;
  icon?: IconName;
  small?: boolean;
  disabled?: boolean;
  full?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function AppButton({ title, onPress, type = 'primary', icon, small, disabled, full = true, style }: Props) {
  const c = COLORS[type];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        { height: small ? 42 : 52, paddingHorizontal: small ? 16 : 24, backgroundColor: pressed ? c.pressed : c.bg },
        c.border && { borderWidth: 1, borderColor: c.border },
        disabled && { opacity: 0.5 },
        full ? { alignSelf: 'stretch' } : { alignSelf: 'flex-start' },
        style
      ]}
    >
      {icon ? <Icon name={icon} size={small ? 18 : 20} color={c.text} /> : null}
      <AppText variant={small ? 'buttonS' : 'button'} color={c.text}>{title}</AppText>
    </Pressable>
  );
}

// Bouton « Se connecter avec Google »
export function GoogleButton({ onPress }: { onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.google, pressed && { backgroundColor: '#F4F6FB' }]}>
      <Image source={require('../../assets/images/google.png')} style={{ width: 26, height: 26 }} contentFit="contain" />
      <View style={styles.separator} />
      <AppText variant="button" numberOfLines={1} style={{ flexShrink: 1 }}>Se connecter avec Google</AppText>
      <Icon name="arrow-forward" size={20} color={C.text2} />
    </Pressable>
  );
}

type IconButtonProps = {
  icon: IconName;
  onPress?: () => void;
  variant?: 'white' | 'primary' | 'soft' | 'clear';
  size?: number;
};

export function IconButton({ icon, onPress, variant = 'white', size = 48 }: IconButtonProps) {
  const v = {
    white: { bg: C.white, color: C.text, border: C.border, shadow: SHADOW.card },
    primary: { bg: C.p500, color: C.white, border: undefined, shadow: SHADOW.float },
    soft: { bg: C.p50, color: C.pInk, border: undefined, shadow: undefined },
    clear: { bg: 'transparent', color: C.text2, border: undefined, shadow: undefined }
  }[variant];
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        { width: size, height: size, borderRadius: size / 2, backgroundColor: v.bg, alignItems: 'center', justifyContent: 'center' },
        v.border && { borderWidth: 1, borderColor: v.border },
        v.shadow && { boxShadow: v.shadow },
        pressed && { opacity: 0.7 }
      ]}
    >
      <Icon name={icon} size={size >= 48 ? 22 : 20} color={v.color} />
    </Pressable>
  );
}

// Bouton flottant « + »
export function Fab({ onPress }: { onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.fab, pressed && { backgroundColor: C.p600 }]}>
      <Icon name="add" size={30} color={C.white} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { borderRadius: 100, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  google: {
    height: 64, borderRadius: 100, backgroundColor: C.white, borderWidth: 1, borderColor: C.border, boxShadow: SHADOW.card,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 16, alignSelf: 'stretch'
  },
  separator: { width: 1, height: 26, backgroundColor: C.line },
  fab: {
    position: 'absolute', right: 20, bottom: 106, width: 58, height: 58, borderRadius: 29, backgroundColor: C.p500,
    alignItems: 'center', justifyContent: 'center', boxShadow: SHADOW.float
  }
});
