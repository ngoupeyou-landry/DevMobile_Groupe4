import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useRouter } from 'expo-router';
import AppText from '@/components/AppText';
import { Logo, Screen } from '@/components/Layout';
import { C } from '@/theme';

// Écran de lancement : passe à l'onboarding après 1,5 s
export default function SplashView() {
  const router = useRouter();

  useEffect(() => {
    const timer = setTimeout(() => router.replace('/onboarding'), 1500);
    return () => clearTimeout(timer);
  }, [router]);

  return (
    <Screen waves="login" scroll={false} contentStyle={{ justifyContent: 'center', alignItems: 'center' }}>
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <Logo size="large" />
      </View>
      <View style={{ alignItems: 'center', gap: 10, paddingBottom: 24 }}>
        <ActivityIndicator color={C.p500} />
        <AppText variant="label" color={C.text3}>Version 1.0.0</AppText>
      </View>
    </Screen>
  );
}
