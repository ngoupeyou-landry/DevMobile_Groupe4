import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import AppText from './AppText';
import Icon, { type IconName } from './Icon';
import { AppButton } from './Buttons';
import type { Message, Reference } from '@/models';
import { C, SHADOW } from '@/theme';

export function UserBubble({ text }: { text: string }) {
  return (
    <View style={styles.userRow}>
      <View style={styles.user}>
        <AppText color={C.white}>{text}</AppText>
      </View>
    </View>
  );
}

function Author({ heure }: { heure: string }) {
  return (
    <View style={styles.author}>
      <View style={styles.avatar}>
        <Image source={require('../../assets/images/logo.png')} style={{ width: 18, height: 14 }} contentFit="contain" />
      </View>
      <AppText variant="captionM">Mémo</AppText>
      <AppText variant="label" color={C.text3}>{heure}</AppText>
    </View>
  );
}

// Texte de la réponse avec les marqueurs de citation [1], [2] mis en évidence
function AnswerText({ text }: { text: string }) {
  const parts = text.split(/(\[\d+\])/g);
  return (
    <AppText>
      {parts.map((p, i) =>
        /^\[\d+\]$/.test(p) ? <AppText key={i} variant="title" color={C.p500}>{p}</AppText> : p
      )}
    </AppText>
  );
}

export function ReferenceChip({ reference, onPress }: { reference: Reference; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.chip}>
      <View style={styles.marker}><AppText variant="label" color={C.pInk}>{reference.numero}</AppText></View>
      <AppText variant="label" color={C.pInk}>{reference.document} · p. {reference.page}</AppText>
    </Pressable>
  );
}

type Actions = { onCopy: () => void; onSave: () => void; onShare: () => void; onReport: () => void };

function ActionIcon({ icon, onPress }: { icon: IconName; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={6} style={styles.action}>
      <Icon name={icon} size={20} color={C.text2} />
    </Pressable>
  );
}

type AssistantProps = { message: Message; onReference: (r: Reference) => void } & Actions;

export function AssistantBubble({ message, onReference, onCopy, onSave, onShare, onReport }: AssistantProps) {
  return (
    <View style={{ gap: 8, maxWidth: 330 }}>
      <Author heure={message.heure} />
      <View style={styles.bubble}>
        <AnswerText text={message.texte} />
        {message.references?.length ? (
          <View style={{ gap: 8 }}>
            <AppText variant="micro" color={C.text3}>SOURCES</AppText>
            <View style={styles.wrap}>
              {message.references.map((r) => <ReferenceChip key={r.numero} reference={r} onPress={() => onReference(r)} />)}
            </View>
          </View>
        ) : null}
        <View style={styles.divider} />
        <View style={styles.actions}>
          <ActionIcon icon="copy-outline" onPress={onCopy} />
          <ActionIcon icon="bookmark-outline" onPress={onSave} />
          <ActionIcon icon="share-social-outline" onPress={onShare} />
          <View style={{ flex: 1 }} />
          <ActionIcon icon="flag-outline" onPress={onReport} />
        </View>
      </View>
    </View>
  );
}

export function TypingBubble() {
  return (
    <View style={{ gap: 8 }}>
      <Author heure="" />
      <View style={[styles.bubble, styles.typing]}>
        <View style={[styles.dot, { opacity: 1 }]} />
        <View style={[styles.dot, { opacity: 0.6 }]} />
        <View style={[styles.dot, { opacity: 0.3 }]} />
        <AppText variant="caption" color={C.text2}>Mémo recherche dans vos documents…</AppText>
      </View>
    </View>
  );
}

// Réponse sans preuve suffisante dans les documents
export function InsufficientBubble({ message, onRephrase, onSearch }: { message: Message; onRephrase: () => void; onSearch: () => void }) {
  return (
    <View style={{ gap: 8, maxWidth: 330 }}>
      <Author heure={message.heure} />
      <View style={[styles.bubble, { backgroundColor: '#FFF9EE', borderColor: '#FBE3B8' }]}>
        <View style={styles.author}>
          <Icon name="warning-outline" size={18} color={C.warningInk} />
          <AppText variant="captionM" color={C.warningInk}>Preuves insuffisantes</AppText>
        </View>
        <AppText>{message.texte}</AppText>
        <View style={styles.wrap}>
          <AppButton title="Reformuler" type="secondary" small icon="pencil-outline" full={false} onPress={onRephrase} />
          <AppButton title="Rechercher dans le corpus" type="secondary" small icon="search-outline" full={false} onPress={onSearch} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  userRow: { flexDirection: 'row', justifyContent: 'flex-end' },
  user: { backgroundColor: C.p500, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 20, borderBottomRightRadius: 6, maxWidth: '80%' },
  author: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  avatar: { width: 28, height: 28, borderRadius: 14, backgroundColor: C.white, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center' },
  bubble: { backgroundColor: C.white, borderWidth: 1, borderColor: C.border, borderRadius: 20, borderTopLeftRadius: 6, padding: 16, gap: 12, boxShadow: SHADOW.soft },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 5, paddingLeft: 5, paddingRight: 12, borderRadius: 100, backgroundColor: C.p50, borderWidth: 1, borderColor: C.p100 },
  marker: { width: 20, height: 20, borderRadius: 6, backgroundColor: C.p100, alignItems: 'center', justifyContent: 'center' },
  divider: { height: 1, backgroundColor: C.border },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  action: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  typing: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 14, alignSelf: 'flex-start' },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.p500 }
});
