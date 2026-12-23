import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Link, useRouter } from 'expo-router';
import AppText from '@/components/AppText';
import { GoogleButton } from '@/components/Buttons';
import Icon from '@/components/Icon';
import { Logo, Screen } from '@/components/Layout';
import { authService } from '@/services/auth.service';
import { C, FONT } from '@/theme';

// Connexion avec le compte Google institutionnel
export default function LoginView() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const login = async () => {
    setLoading(true);
    try {
      await authService.signInWithGoogle();
      router.replace('/verification');
    } catch {
      router.replace('/unauthorized');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen waves="login" scroll={false} contentStyle={{ justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24, paddingBottom: 40 }}>
      <View style={{ height: 24 }} />
      <Logo size="large" />
      <View style={{ alignSelf: 'stretch', alignItems: 'center', gap: 14 }}>
        {loading ? <ActivityIndicator color={C.p500} size="large" /> : <GoogleButton onPress={login} />}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon name="shield-checkmark-outline" size={16} color={C.text2} />
          <AppText variant="caption" color={C.text2}>Utilisez votre compte Google institutionnel</AppText>
        </View>
      </View>
      <AppText variant="caption" color={C.text2} center>
        En vous connectant, vous acceptez nos{'\n'}
        <Link href="/terms" style={styles.link}>Conditions d’utilisation</Link> et notre{' '}
        <Link href="/privacy" style={styles.link}>Politique de confidentialité</Link>.
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  link: { fontFamily: FONT.medium, color: C.pInk, textDecorationLine: 'underline' }
});
