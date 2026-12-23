import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import AppText from './AppText';
import Icon from './Icon';
import { IconButton } from './Buttons';
import { C, FONT, SHADOW } from '@/theme';

type SearchProps = {
  placeholder: string;
  value?: string;
  onChangeText?: (t: string) => void;
  onSubmit?: () => void;
  onPress?: () => void;
  withSend?: boolean;
  autoFocus?: boolean;
};

// Barre de recherche (ou champ de question avec bouton d'envoi)
export function SearchBar({ placeholder, value, onChangeText, onSubmit, onPress, withSend, autoFocus }: SearchProps) {
  const field = (
    <View style={[styles.search, withSend && { paddingRight: 5 }]}>
      <Icon name="search-outline" size={22} color={C.text2} />
      {onPress ? (
        <AppText style={styles.flex} color={C.text3} numberOfLines={1}>{placeholder}</AppText>
      ) : (
        <TextInput
          style={styles.input}
          placeholder={placeholder}
          placeholderTextColor={C.text3}
          value={value}
          onChangeText={onChangeText}
          onSubmitEditing={onSubmit}
          returnKeyType={withSend ? 'send' : 'search'}
          autoFocus={autoFocus}
        />
      )}
      {withSend ? <IconButton icon="send" variant="primary" onPress={onSubmit ?? onPress} /> : null}
    </View>
  );
  return onPress ? <Pressable onPress={onPress}>{field}</Pressable> : field;
}

type ChatInputProps = {
  value: string;
  onChangeText: (t: string) => void;
  onSend: () => void;
  offline?: boolean;
};

// Zone de saisie de la conversation
export function ChatInput({ value, onChangeText, onSend, offline }: ChatInputProps) {
  return (
    <View style={styles.chat}>
      {offline ? <Icon name="cloud-offline-outline" size={20} color={C.warningInk} /> : null}
      <TextInput
        style={[styles.input, { maxHeight: 96 }]}
        placeholder={offline ? 'Votre question sera envoyée à la reconnexion' : 'Posez votre question…'}
        placeholderTextColor={offline ? C.text2 : C.text3}
        value={value}
        onChangeText={onChangeText}
        multiline
      />
      <IconButton icon={offline ? 'file-tray-outline' : 'send'} variant={offline ? 'soft' : 'primary'} onPress={onSend} />
    </View>
  );
}

export function TextArea({ value, onChangeText, placeholder }: { value: string; onChangeText: (t: string) => void; placeholder: string }) {
  return (
    <View style={styles.area}>
      <TextInput
        style={[styles.input, { textAlignVertical: 'top', minHeight: 70 }]}
        placeholder={placeholder}
        placeholderTextColor={C.text3}
        value={value}
        onChangeText={onChangeText}
        multiline
        maxLength={500}
      />
      <AppText variant="label" color={C.text3} style={{ alignSelf: 'flex-end' }}>{value.length} / 500</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  search: {
    height: 58, borderRadius: 100, backgroundColor: C.white, borderWidth: 1, borderColor: C.border, boxShadow: SHADOW.card,
    flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 20, paddingRight: 20
  },
  input: { flex: 1, fontFamily: FONT.regular, fontSize: 15, color: C.text, paddingVertical: 8 },
  chat: {
    borderRadius: 30, backgroundColor: C.white, borderWidth: 1, borderColor: C.border, boxShadow: SHADOW.card,
    flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 18, paddingRight: 5, paddingVertical: 5
  },
  area: { borderRadius: 16, backgroundColor: C.white, borderWidth: 1, borderColor: C.border, padding: 14, gap: 8 }
});
