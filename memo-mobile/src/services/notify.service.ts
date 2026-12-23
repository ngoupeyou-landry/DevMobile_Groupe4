// Petits messages d'information (Toast sur Android, alerte sur iOS)
import { Alert, Platform, ToastAndroid } from 'react-native';

export function notify(message: string) {
  if (Platform.OS === 'android') ToastAndroid.show(message, ToastAndroid.SHORT);
  else Alert.alert('Mémo', message);
}

// Boîte de dialogue de confirmation
export function confirm(titre: string, message: string, action: string, onConfirm: () => void) {
  Alert.alert(titre, message, [
    { text: 'Annuler', style: 'cancel' },
    { text: action, style: 'destructive', onPress: onConfirm }
  ]);
}
