import { Children, Fragment, type ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import AppText from './AppText';
import Icon, { type IconName } from './Icon';
import { FileIcon, IconTile, ProgressBar, SpaceBadge, StatusPill } from './Status';
import type { Conversation, DocumentItem, NotificationItem, NotifType } from '@/models';
import { C, SHADOW } from '@/theme';

// Carte blanche arrondie (composant CardView réutilisable)
export function Card({ children, onPress, style, row }: { children: ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle>; row?: boolean }) {
  const s = [styles.card, row && styles.row, style];
  if (onPress) return <Pressable onPress={onPress} style={({ pressed }) => [...s, pressed && { opacity: 0.85 }]}>{children}</Pressable>;
  return <View style={s}>{children}</View>;
}

function TimeRow({ text }: { text: string }) {
  return (
    <View style={[styles.row, { gap: 6 }]}>
      <Icon name="time-outline" size={14} color={C.text3} />
      <AppText variant="label" color={C.text3}>{text}</AppText>
    </View>
  );
}

type DocProps = { doc: DocumentItem; onPress?: () => void; onMenu?: () => void; details?: string };

export function DocumentCard({ doc, onPress, onMenu, details }: DocProps) {
  return (
    <Card row onPress={onPress} style={{ paddingRight: 8 }}>
      <FileIcon type={doc.type} />
      <View style={{ flex: 1, gap: 6 }}>
        <AppText variant="title" numberOfLines={1}>{doc.titre}</AppText>
        <View style={[styles.row, { gap: 6 }]}>
          <Icon name="calendar-outline" size={15} color={C.text3} />
          <AppText variant="caption" color={C.text2} numberOfLines={1} style={{ flexShrink: 1 }}>{details ?? `${doc.dateAjout} • ${doc.taille}`}</AppText>
        </View>
        {doc.statut === 'traitement' ? (
          <View style={{ gap: 8 }}>
            <StatusPill type="info" label={`Indexation · ${doc.progression ?? 0} %`} />
            <ProgressBar value={doc.progression ?? 0} />
          </View>
        ) : doc.statut === 'erreur' ? (
          <StatusPill type="error" label="Échec de l’OCR · Touchez pour réessayer" />
        ) : (
          <View style={[styles.row, { gap: 6, flexWrap: 'wrap' }]}>
            <SpaceBadge espace={doc.espace} />
            {doc.horsLigne ? <StatusPill type="success" label="Hors ligne" /> : null}
          </View>
        )}
      </View>
      {onMenu ? (
        <Pressable onPress={onMenu} hitSlop={8} style={styles.menu}>
          <Icon name="ellipsis-vertical" size={20} color={C.text2} />
        </Pressable>
      ) : null}
    </Card>
  );
}

const CONV_COLORS: Record<Conversation['couleur'], [string, string]> = {
  bleu: [C.bleu, C.p500], violet: [C.violet, C.violetInk], rose: [C.rose, C.roseInk], cyan: [C.cyan, C.cyanInk]
};

export function ConversationCard({ conv, onPress }: { conv: Conversation; onPress?: () => void }) {
  const [bg, ink] = CONV_COLORS[conv.couleur];
  return (
    <Card row onPress={onPress}>
      <IconTile icon="chatbubble-ellipses-outline" bg={bg} color={ink} size={52} radius={16} iconSize={24} />
      <View style={{ flex: 1, gap: 4 }}>
        <AppText variant="title" numberOfLines={1}>{conv.titre}</AppText>
        <AppText variant="caption" color={C.text2} numberOfLines={1}>{conv.apercu}</AppText>
        <TimeRow text={conv.date} />
      </View>
      <Icon name="chevron-forward" size={20} color={C.text3} />
    </Card>
  );
}

const NOTIF: Record<NotifType, [string, string, IconName]> = {
  role: [C.rose, C.roseInk, 'swap-horizontal'],
  nouveauRole: [C.bleu, C.p500, 'person-add-outline'],
  espace: [C.violet, C.violetInk, 'enter-outline'],
  document: [C.menthe, C.successInk, 'document-attach-outline'],
  systeme: [C.orange, C.warningInk, 'notifications-outline'],
  acces: ['#EEF0FA', C.pInk, 'checkmark-circle-outline']
};

export function NotificationCard({ notif, onPress }: { notif: NotificationItem; onPress?: () => void }) {
  const [bg, ink, icon] = NOTIF[notif.type];
  return (
    <Card row onPress={onPress}>
      {notif.nonLu ? <View style={styles.unread} /> : null}
      <IconTile icon={icon} bg={bg} color={ink} size={52} iconSize={24} />
      <View style={{ flex: 1, gap: 4 }}>
        <AppText variant="title">{notif.titre}</AppText>
        <AppText variant="caption" color={C.text2} numberOfLines={2}>{notif.message}</AppText>
        <TimeRow text={notif.date} />
      </View>
      <Icon name="chevron-forward" size={20} color={C.text3} />
    </Card>
  );
}

export function SuggestedQuestion({ question, icon, onPress }: { question: string; icon: IconName; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.suggest, pressed && { backgroundColor: C.p100 }]}>
      <Icon name={icon} size={22} color={C.p500} />
      <AppText variant="bodyM" numberOfLines={1} style={{ flex: 1 }}>{question}</AppText>
      <Icon name="arrow-forward" size={18} color={C.text3} />
    </Pressable>
  );
}

export function LastConversationCard({ question, date, onPress, onHistory }: { question: string; date: string; onPress?: () => void; onHistory?: () => void }) {
  return (
    <Card style={{ borderRadius: 24, padding: 18, gap: 14, overflow: 'hidden' }}>
      <LinearGradient
        colors={['rgba(122,159,255,0)', 'rgba(155,107,247,0.18)', 'rgba(242,96,155,0.22)']}
        start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
        style={styles.glow}
      />
      <Pressable onPress={onPress} style={[styles.row, { gap: 16 }]}>
        <IconTile icon="time-outline" size={56} radius={18} iconSize={26} color={C.p500} />
        <View style={{ flex: 1, gap: 4 }}>
          <AppText variant="h3">Ma dernière conversation</AppText>
          <AppText color={C.text2} numberOfLines={1}>{question}</AppText>
          <TimeRow text={date} />
        </View>
        <Icon name="chevron-forward" size={20} color={C.text} />
      </Pressable>
      <View style={styles.divider} />
      <Pressable onPress={onHistory} style={[styles.row, { alignSelf: 'flex-end', gap: 4 }]}>
        <AppText variant="captionM" color={C.pInk}>Voir l’historique</AppText>
        <Icon name="chevron-forward" size={16} color={C.pInk} />
      </Pressable>
    </Card>
  );
}

export function MenuCard({ title, description, icon, onPress, danger }: { title: string; description: string; icon: IconName; onPress?: () => void; danger?: boolean }) {
  return (
    <Card row onPress={onPress} style={[{ padding: 18, gap: 16 }, danger && { backgroundColor: '#FFF0F2', boxShadow: undefined }]}>
      <Icon name={icon} size={26} color={danger ? C.dangerInk : C.p500} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="title" color={danger ? C.dangerInk : C.text}>{title}</AppText>
        <AppText variant="caption" color={C.text2}>{description}</AppText>
      </View>
      <Icon name="chevron-forward" size={20} color={danger ? C.dangerInk : C.text3} />
    </Card>
  );
}

type ListItemProps = {
  title: string;
  icon: IconName;
  description?: string;
  value?: string;
  toggle?: boolean;
  onToggle?: (v: boolean) => void;
  onPress?: () => void;
  right?: ReactNode;
};

// Ligne de paramètre (avec chevron, valeur ou interrupteur)
export function ListItem({ title, icon, description, value, toggle, onToggle, onPress, right }: ListItemProps) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={[styles.row, styles.listItem]}>
      <IconTile icon={icon} size={40} radius={12} iconSize={20} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="bodyM">{title}</AppText>
        {description ? <AppText variant="caption" color={C.text2}>{description}</AppText> : null}
      </View>
      {right}
      {value ? <AppText variant="caption" color={C.text2}>{value}</AppText> : null}
      {toggle !== undefined ? (
        <Switch value={toggle} onValueChange={onToggle} trackColor={{ false: '#DDE2EE', true: C.p500 }} thumbColor={C.white} />
      ) : onPress ? (
        <Icon name="chevron-forward" size={20} color={C.text3} />
      ) : null}
    </Pressable>
  );
}

// Groupe de lignes dans une carte, séparées par un trait
export function Group({ children }: { children: ReactNode }) {
  const items = Children.toArray(children).filter(Boolean);
  return (
    <View style={styles.group}>
      {items.map((child, i) => (
        <Fragment key={i}>
          {i > 0 ? <View style={[styles.divider, { marginLeft: 70 }]} /> : null}
          {child}
        </Fragment>
      ))}
    </View>
  );
}

export function Divider() {
  return <View style={styles.divider} />;
}

const styles = StyleSheet.create({
  card: { backgroundColor: C.white, borderRadius: 20, padding: 16, gap: 12, boxShadow: SHADOW.card },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  menu: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  unread: { position: 'absolute', top: 12, left: 12, width: 8, height: 8, borderRadius: 4, backgroundColor: C.danger, zIndex: 1 },
  suggest: { height: 52, borderRadius: 100, backgroundColor: C.p50, borderWidth: 1, borderColor: '#E2E8FA', flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18 },
  glow: { position: 'absolute', top: -18, right: -40, width: 240, height: 70, opacity: 0.9 },
  divider: { height: 1, backgroundColor: C.border },
  listItem: { paddingVertical: 12, paddingHorizontal: 16, backgroundColor: C.white },
  group: { backgroundColor: C.white, borderRadius: 20, overflow: 'hidden', boxShadow: SHADOW.card }
});
