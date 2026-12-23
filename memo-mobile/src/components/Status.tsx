import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import AppText from './AppText';
import Icon, { type IconName } from './Icon';
import type { DocType } from '@/models';
import { C, SHADOW } from '@/theme';

export type PillType = 'success' | 'warning' | 'error' | 'info' | 'neutral';
const PILL: Record<PillType, [string, string, IconName]> = {
  success: [C.menthe, C.successInk, 'checkmark-circle-outline'],
  warning: [C.orange, C.warningInk, 'warning-outline'],
  error: [C.rose, C.dangerInk, 'alert-circle-outline'],
  info: [C.p50, C.pInk, 'sync-outline'],
  neutral: [C.neutre, C.text2, 'time-outline']
};

export function StatusPill({ type, label, style }: { type: PillType; label: string; style?: StyleProp<ViewStyle> }) {
  const [bg, ink, icon] = PILL[type];
  return (
    <View style={[styles.pill, { backgroundColor: bg }, style]}>
      <Icon name={icon} size={14} color={ink} />
      <AppText variant="label" color={ink}>{label}</AppText>
    </View>
  );
}

export function SpaceBadge({ espace }: { espace: string }) {
  return (
    <View style={[styles.pill, { backgroundColor: C.p50 }]}>
      <Icon name="lock-closed-outline" size={13} color={C.pInk} />
      <AppText variant="label" color={C.pInk}>Espace : {espace}</AppText>
    </View>
  );
}

// Pastille d'icône colorée
export function IconTile({ icon, bg = C.p50, color = C.pInk, size = 44, radius, iconSize }: { icon: IconName; bg?: string; color?: string; size?: number; radius?: number; iconSize?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: radius ?? size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={iconSize ?? Math.round(size * 0.46)} color={color} />
    </View>
  );
}

// Vignette du type de fichier (PDF, image, document)
export function FileIcon({ type, small }: { type: DocType; small?: boolean }) {
  const size = small ? 36 : 56;
  if (type === 'PDF') {
    return (
      <View style={[styles.file, { width: size, height: size, borderRadius: small ? 10 : 16, backgroundColor: C.rose }]}>
        <View style={[styles.pdf, small && { width: 18, height: 22, borderRadius: 3 }]}>
          {!small ? <AppText variant="micro" color={C.white} style={{ letterSpacing: 0.5 }}>PDF</AppText> : null}
        </View>
      </View>
    );
  }
  return (
    <View style={[styles.file, { width: size, height: size, borderRadius: small ? 10 : 16, backgroundColor: C.bleu }]}>
      <Icon name={type === 'Image' ? 'image-outline' : 'document-text'} size={small ? 18 : 28} color={C.p500} />
    </View>
  );
}

export function ProgressBar({ value }: { value: number }) {
  return (
    <View style={styles.track}>
      <LinearGradient colors={[C.p400, C.p500]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.bar, { width: `${value}%` }]} />
    </View>
  );
}

const STEPS = ['Fichier reçu et vérifié', 'Reconnaissance du texte (OCR)', 'Segmentation en passages', 'Indexation sémantique', 'Disponible pour Mémo'];

// Étapes du traitement d'un document. step = étape en cours (0 à 4), 5 = terminé, error = échec à l'OCR
export function ProcessingStepper({ step, error }: { step: number; error?: boolean }) {
  return (
    <View>
      {STEPS.map((label, i) => {
        let st: 'done' | 'active' | 'todo' | 'error' = i < step ? 'done' : i === step ? 'active' : 'todo';
        if (error && i === 1) st = 'error';
        if (error && i > 1) st = 'todo';
        const right = { done: ['Terminé', C.successInk], active: ['En cours…', C.pInk], todo: ['En attente', C.text3], error: ['Échec', C.dangerInk] }[st];
        return (
          <View key={label}>
            <View style={styles.stepRow}>
              {st === 'done' ? <IconTile icon="checkmark" bg={C.success} color={C.white} size={24} iconSize={14} /> : null}
              {st === 'error' ? <IconTile icon="close" bg={C.danger} color={C.white} size={24} iconSize={14} /> : null}
              {st === 'active' ? <View style={[styles.stepCircle, { backgroundColor: C.p100, borderColor: C.p500 }]}><Icon name="sync-outline" size={13} color={C.p500} /></View> : null}
              {st === 'todo' ? <View style={[styles.stepCircle, { borderColor: C.line }]}><View style={styles.stepDot} /></View> : null}
              <AppText variant="bodyM" color={st === 'todo' ? C.text3 : C.text} style={{ flex: 1 }}>{label}</AppText>
              <AppText variant="label" color={right[1]}>{right[0]}</AppText>
            </View>
            {i < STEPS.length - 1 ? <View style={[styles.stepLink, { backgroundColor: i < step && !(error && i >= 1) ? C.success : C.line }]} /> : null}
          </View>
        );
      })}
    </View>
  );
}

export function StorageMeter() {
  return (
    <View style={[styles.card, { gap: 14 }]}>
      <View style={styles.row}>
        <IconTile icon="server-outline" size={44} radius={14} />
        <View style={{ flex: 1 }}>
          <AppText variant="title">Stockage hors ligne</AppText>
          <AppText variant="caption" color={C.text2}>1,2 Go utilisés sur 4 Go</AppText>
        </View>
        <AppText variant="captionM" color={C.pInk}>30 %</AppText>
      </View>
      <ProgressBar value={30} />
      <View style={[styles.row, { gap: 16 }]}>
        <View style={styles.row}><View style={[styles.legend, { backgroundColor: C.p500 }]} /><AppText variant="label" color={C.text2}>Documents · 0,9 Go</AppText></View>
        <View style={styles.row}><View style={[styles.legend, { backgroundColor: C.p200 }]} /><AppText variant="label" color={C.text2}>Conversations · 0,3 Go</AppText></View>
      </View>
    </View>
  );
}

export function OfflineBanner({ message = 'Vous êtes hors ligne · Contenus disponibles sur l’appareil' }: { message?: string }) {
  return (
    <View style={styles.banner}>
      <Icon name="cloud-offline-outline" size={18} color={C.warningInk} />
      <AppText variant="captionM" style={{ flex: 1 }}>{message}</AppText>
    </View>
  );
}

export function EmptyState({ icon, title, description }: { icon: IconName; title: string; description: string }) {
  return (
    <View style={{ alignItems: 'center', gap: 14, paddingVertical: 24 }}>
      <View style={styles.emptyHalo}>
        <View style={styles.emptyTile}><Icon name={icon} size={32} color={C.p500} /></View>
      </View>
      <AppText variant="h2" center>{title}</AppText>
      <AppText color={C.text2} center>{description}</AppText>
    </View>
  );
}

export function Avatar() {
  return (
    <View style={styles.avatar}>
      <Icon name="person" size={44} color={C.p500} />
      <View style={styles.avatarBadge}><Icon name="camera" size={14} color={C.white} /></View>
    </View>
  );
}

export function Dots({ index, count = 3 }: { index: number; count?: number }) {
  return (
    <View style={[styles.row, { gap: 6 }]}>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={{ width: i === index ? 26 : 8, height: 8, borderRadius: 4, backgroundColor: i === index ? C.p500 : C.p200 }} />
      ))}
    </View>
  );
}

export function Note({ icon = 'information-circle-outline', children, warn }: { icon?: IconName; children: ReactNode; warn?: boolean }) {
  return (
    <View style={[styles.note, warn && { backgroundColor: '#FFF6E8' }]}>
      <Icon name={icon} size={18} color={warn ? C.warningInk : C.pInk} />
      <AppText variant="caption" style={{ flex: 1 }}>{children}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 100, alignSelf: 'flex-start' },
  file: { alignItems: 'center', justifyContent: 'center' },
  pdf: { width: 30, height: 36, borderRadius: 5, borderTopRightRadius: 12, backgroundColor: C.danger, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 5 },
  track: { height: 6, borderRadius: 3, backgroundColor: C.track, overflow: 'hidden', alignSelf: 'stretch' },
  bar: { height: 6, borderRadius: 3 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 36 },
  stepCircle: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', backgroundColor: C.white },
  stepDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.line },
  stepLink: { width: 2, height: 12, borderRadius: 1, marginLeft: 11 },
  card: { backgroundColor: C.white, borderRadius: 20, padding: 18, boxShadow: SHADOW.card },
  legend: { width: 8, height: 8, borderRadius: 4 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 14, backgroundColor: '#FFF4E5', borderWidth: 1, borderColor: '#FBD9A5' },
  emptyHalo: { width: 120, height: 120, borderRadius: 60, backgroundColor: C.p50, alignItems: 'center', justifyContent: 'center' },
  emptyTile: { width: 76, height: 76, borderRadius: 38, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', boxShadow: SHADOW.card },
  avatar: { width: 92, height: 92, borderRadius: 46, backgroundColor: C.p100, alignItems: 'center', justifyContent: 'center' },
  avatarBadge: { position: 'absolute', right: -2, bottom: 0, width: 30, height: 30, borderRadius: 15, backgroundColor: C.p500, borderWidth: 2, borderColor: C.white, alignItems: 'center', justifyContent: 'center' },
  note: { flexDirection: 'row', gap: 10, padding: 14, borderRadius: 14, backgroundColor: C.p50 }
});
