import { View } from 'react-native';
import { useRouter } from 'expo-router';
import AppText from '@/components/AppText';
import { AppButton } from '@/components/Buttons';
import { Card } from '@/components/Cards';
import { BackHeader, Screen } from '@/components/Layout';
import { C } from '@/theme';

const CGU = [
  ['Objet du service', 'Mémo est un assistant académique qui répond à vos questions à partir des documents publiés par votre établissement.'],
  ['Accès et compte', 'La connexion se fait avec votre compte Google institutionnel. Votre école attribue vos rôles et vos espaces documentaires.'],
  ['Utilisation des documents', 'Les documents importés restent sous la responsabilité de l’utilisateur ou de l’établissement qui les publie.'],
  ['Réponses de l’assistant', 'Les réponses citent leurs sources. Si aucune preuve suffisante n’est trouvée, Mémo vous l’indique au lieu d’inventer.'],
  ['Signalements', 'Vous pouvez signaler toute réponse incorrecte. Les signalements servent à améliorer la qualité du service.']
];

const CONFIDENTIALITE = [
  ['Données collectées', 'Nom, adresse e-mail institutionnelle, rôles, conversations et documents que vous importez.'],
  ['Finalités', 'Fournir des réponses fondées sur vos documents autorisés et conserver vos contenus pour la consultation hors ligne.'],
  ['Mot de passe', 'Mémo ne stocke jamais votre mot de passe Google : l’authentification passe par Google.'],
  ['Conservation', 'Les conversations sont conservées selon la politique de votre établissement. Vous pouvez effacer votre historique à tout moment.'],
  ['Vos droits', 'Vous pouvez demander l’export ou la suppression de vos données depuis Profil › Confidentialité et sécurité.']
];

// Conditions d'utilisation / Politique de confidentialité
export default function LegalView({ type }: { type: 'cgu' | 'confidentialite' }) {
  const router = useRouter();
  const sections = type === 'cgu' ? CGU : CONFIDENTIALITE;
  return (
    <Screen gap={16} footer={<AppButton title="J’ai compris" onPress={() => router.back()} />}>
      <BackHeader title={type === 'cgu' ? 'Conditions d’utilisation' : 'Politique de confidentialité'} subtitle="Mise à jour le 1er septembre 2026" />
      <Card style={{ padding: 20, gap: 20 }}>
        {sections.map(([titre, texte], i) => (
          <View key={titre} style={{ gap: 6 }}>
            <AppText variant="title">{i + 1}. {titre}</AppText>
            <AppText color={C.text2}>{texte}</AppText>
          </View>
        ))}
      </Card>
    </Screen>
  );
}
