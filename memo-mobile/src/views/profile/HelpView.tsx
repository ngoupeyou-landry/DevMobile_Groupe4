import { useState } from 'react';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import AppText from '@/components/AppText';
import { AppButton } from '@/components/Buttons';
import { Group, ListItem } from '@/components/Cards';
import { SearchBar } from '@/components/Inputs';
import { BackHeader, Screen, SectionLabel } from '@/components/Layout';
import { Accordion } from '@/components/Selection';
import { C } from '@/theme';

const FAQ = [
  ['Comment Mémo choisit-il ses sources ?', 'Mémo cherche les passages les plus pertinents dans les documents autorisés pour votre rôle, puis rédige une réponse qui les cite.'],
  ['Puis-je utiliser Mémo hors ligne ?', 'Oui. Les documents téléchargés, votre historique et vos réponses enregistrées restent consultables. Les nouvelles questions partent au retour du réseau.'],
  ['Que signifie « preuves insuffisantes » ?', 'Aucun document de vos espaces ne permet de répondre. Mémo préfère vous le dire plutôt que d’inventer une réponse.'],
  ['Qui peut voir les documents que j’importe ?', 'Seules les personnes ayant accès au même espace documentaire, selon les règles de votre établissement.']
];

// Aide et assistance
export default function HelpView() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const faq = FAQ.filter(([q]) => q.toLowerCase().includes(search.toLowerCase()));

  return (
    <Screen gap={14}>
      <BackHeader title="Aide et assistance" />
      <SearchBar placeholder="Rechercher dans l’aide…" value={search} onChangeText={setSearch} />
      <SectionLabel>Questions fréquentes</SectionLabel>
      {faq.map(([q, r], i) => <Accordion key={q} question={q} initiallyOpen={i === 0}>{r}</Accordion>)}
      <Group>
        <ListItem title="Guide d’utilisation" icon="book-outline" description="Découvrir Mémo en 5 minutes" onPress={() => router.navigate({ pathname: '/viewer/[id]', params: { id: '1' } })} />
      </Group>
      <AppButton title="Contacter le support" icon="mail-outline" onPress={() => Linking.openURL('mailto:support@memo-ecole.cm?subject=Assistance%20M%C3%A9mo')} />
      <AppText variant="caption" color={C.text2} center>support@memo-ecole.cm · réponse sous 24 h</AppText>
    </Screen>
  );
}
