import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import AppText from './AppText';
import { IconButton } from './Buttons';
import type { IconName } from './Icon';
import { BRAND, C, MARGIN, TAB_SPACE } from '@/theme';

export const IMAGES = {
  logo: require('../../assets/images/logo.png'),
  google: require('../../assets/images/google.png'),
  waveTop: require('../../assets/images/wave-top.png'),
  waveBottom: require('../../assets/images/wave-bottom.png')
};

export type WaveKind = 'header' | 'login' | 'soft' | 'none';

// Vagues décoratives d'arrière-plan
export function Waves({ kind }: { kind: WaveKind }) {
  if (kind === 'none') return null;
  if (kind === 'login') {
    return (
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Image source={IMAGES.waveTop} style={[styles.wave, { top: -24, right: -20, width: 340, height: 235, opacity: 0.8 }]} contentFit="contain" />
        <Image source={IMAGES.waveBottom} style={[styles.wave, { bottom: -60, left: -6, width: 400, height: 277, opacity: 0.75 }]} contentFit="contain" />
      </View>
    );
  }
  if (kind === 'soft') {
    return (
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Image source={IMAGES.waveTop} style={[styles.wave, { top: -30, right: -10, width: 260, height: 180, opacity: 0.4 }]} contentFit="contain" />
        <Image source={IMAGES.waveBottom} style={[styles.wave, { bottom: -58, left: -40, width: 300, height: 208, opacity: 0.3 }]} contentFit="contain" />
      </View>
    );
  }
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Image source={IMAGES.waveTop} style={[styles.wave, { top: -36, right: -10, width: 290, height: 200, opacity: 0.3 }]} contentFit="contain" />
    </View>
  );
}

type ScreenProps = {
  children: ReactNode;
  waves?: WaveKind;
  scroll?: boolean;
  tabs?: boolean;
  dark?: boolean;
  gap?: number;
  footer?: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
};

// Conteneur commun des vues : fond, vagues, zone sûre et défilement
export function Screen({ children, waves = 'header', scroll = true, tabs, dark, gap = 20, footer, contentStyle }: ScreenProps) {
  const content = [styles.content, { gap, paddingBottom: tabs ? TAB_SPACE : 32 }, contentStyle];
  return (
    <View style={[styles.root, dark && { backgroundColor: C.dark }]}>
      <Waves kind={waves} />
      <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
        {scroll ? (
          <ScrollView contentContainerStyle={content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        ) : (
          <View style={[styles.flex, ...content]}>{children}</View>
        )}
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </SafeAreaView>
      <StatusBar style={dark ? 'light' : 'dark'} />
    </View>
  );
}

export function Logo({ size = 'header' }: { size?: 'header' | 'large' }) {
  if (size === 'large') {
    return (
      <View style={{ alignItems: 'center', gap: 18 }}>
        <Image source={IMAGES.logo} style={{ width: 156, height: 120 }} contentFit="contain" />
        <View style={{ alignItems: 'center', gap: 12 }}>
          <AppText variant="hero">Mémo</AppText>
          <GradientBar width={72} />
        </View>
        <AppText variant="lead" color={C.text2}>Votre assistant académique intelligent</AppText>
      </View>
    );
  }
  return (
    <View style={styles.row}>
      <Image source={IMAGES.logo} style={{ width: 46, height: 35 }} contentFit="contain" />
      <AppText variant="brand">Mémo</AppText>
    </View>
  );
}

export function GradientBar({ width = 72, height = 4 }: { width?: number; height?: number }) {
  return <LinearGradient colors={BRAND} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ width, height, borderRadius: height }} />;
}

type HeaderProps = { action?: IconName; onAction?: () => void; right?: ReactNode };

// En-tête avec logo (vues principales)
export function AppHeader({ action, onAction, right }: HeaderProps) {
  return (
    <View style={[styles.row, styles.header]}>
      <Logo />
      {right ?? (action ? <IconButton icon={action} onPress={onAction} /> : null)}
    </View>
  );
}

type BackHeaderProps = { title: string; subtitle?: string; action?: IconName; onAction?: () => void };

// En-tête avec bouton retour (vues secondaires)
export function BackHeader({ title, subtitle, action, onAction }: BackHeaderProps) {
  const router = useRouter();
  return (
    <View style={[styles.row, styles.header, { gap: 12 }]}>
      <IconButton icon="chevron-back" onPress={() => router.back()} />
      <View style={styles.flex}>
        <AppText variant="h3" numberOfLines={1}>{title}</AppText>
        {subtitle ? <AppText variant="caption" color={C.text2} numberOfLines={1}>{subtitle}</AppText> : null}
      </View>
      {action ? <IconButton icon={action} onPress={onAction} /> : null}
    </View>
  );
}

export function PageTitle({ title, subtitle, small }: { title: string; subtitle?: string; small?: boolean }) {
  return (
    <View style={{ gap: 6 }}>
      <AppText variant={small ? 'h1' : 'display'}>{title}</AppText>
      {subtitle ? <AppText variant="lead" color={C.text2}>{subtitle}</AppText> : null}
    </View>
  );
}

export function SectionLabel({ children }: { children: string }) {
  return <AppText variant="micro" color={C.text3}>{children.toUpperCase()}</AppText>;
}

export function Row({ children, gap = 12, style, onPress }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (onPress) return <Pressable onPress={onPress} style={[styles.row, { gap }, style]}>{children}</Pressable>;
  return <View style={[styles.row, { gap }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  flex: { flex: 1 },
  content: { paddingHorizontal: MARGIN, paddingTop: 4 },
  footer: { paddingHorizontal: MARGIN, paddingTop: 8, paddingBottom: 12, gap: 10 },
  wave: { position: 'absolute' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  header: { justifyContent: 'space-between', minHeight: 56 }
});
