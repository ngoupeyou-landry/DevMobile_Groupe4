import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppButton } from '@/components/Buttons';
import { BackHeader, Screen } from '@/components/Layout';
import { EmptyState, OfflineBanner } from '@/components/Status';

// Contenu non téléchargé, consulté sans connexion
export default function UnavailableView() {
  const router = useRouter();
  return (
    <Screen scroll={false} gap={16}
      footer={<>
        <AppButton title="Voir mes téléchargements" icon="download-outline" onPress={() => router.navigate('/downloads')} />
        <AppButton title="Retour à l’accueil" type="ghost" onPress={() => router.navigate('/home')} />
      </>}>
      <BackHeader title="Document non téléchargé" />
      <OfflineBanner />
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <EmptyState icon="cloud-offline-outline" title="Ce contenu n’est pas disponible hors ligne" description="Téléchargez-le lorsque vous serez connecté pour le consulter sans Internet." />
      </View>
    </Screen>
  );
}
