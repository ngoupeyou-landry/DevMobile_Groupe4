import { View } from 'react-native';
import { Image } from 'expo-image';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import AppText from '@/components/AppText';
import { Card, Group, ListItem } from '@/components/Cards';
import { BackHeader, IMAGES, Screen } from '@/components/Layout';
import { StatusPill } from '@/components/Status';
import { C } from '@/theme';

// À propos de l'application
export default function AboutView() {
  const router = useRouter();
  const version = Constants.expoConfig?.version ?? '1.0.0';
  return (
    <Screen gap={16}>
      <BackHeader title="À propos de Mémo" />
      <View style={{ alignItems: 'center', gap: 14, paddingVertical: 12 }}>
        <Image source={IMAGES.logo} style={{ width: 104, height: 80 }} contentFit="contain" />
        <AppText variant="display">Mémo</AppText>
        <StatusPill type="neutral" label={`Version ${version}`} style={{ alignSelf: 'center' }} />
      </View>
      <Card>
        <AppText color={C.text2}>Mémo est un assistant académique fondé sur le RAG : il répond à vos questions uniquement à partir des documents autorisés par votre école, en citant ses sources.</AppText>
      </Card>
      <Group>
        <ListItem title="Conditions d’utilisation" icon="document-outline" onPress={() => router.navigate('/terms')} />
        <ListItem title="Politique de confidentialité" icon="shield-checkmark-outline" onPress={() => router.navigate('/privacy')} />
      </Group>
      <AppText variant="caption" color={C.text3} center>Projet ISI 4 · Développement mobile · © 2026</AppText>
    </Screen>
  );
}
