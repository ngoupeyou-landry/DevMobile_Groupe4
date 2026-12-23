import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AppText from './AppText';
import { IconButton } from './Buttons';
import { C, MARGIN, SHADOW } from '@/theme';

type Props = { visible: boolean; title: string; onClose: () => void; children: ReactNode };

// Feuille qui apparaît au bas de l'écran (fiche de référence, signalement, filtres, langue)
export default function BottomSheetModal({ visible, title, onClose, children }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <AppText variant="h2" style={{ flex: 1 }}>{title}</AppText>
            <IconButton icon="close" variant="soft" size={40} onPress={onClose} />
          </View>
          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', backgroundColor: C.overlay },
  sheet: { backgroundColor: C.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '88%', boxShadow: SHADOW.sheet },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: C.line, alignSelf: 'center', marginTop: 10 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: MARGIN, paddingTop: 10, paddingBottom: 6 },
  body: { paddingHorizontal: MARGIN, paddingTop: 8, gap: 12 }
});
