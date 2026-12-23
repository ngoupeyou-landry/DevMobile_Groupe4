import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import AppText from '@/components/AppText';
import { Card, ConversationCard } from '@/components/Cards';
import { SearchBar } from '@/components/Inputs';
import { AppHeader, PageTitle, Screen } from '@/components/Layout';
import { FilterChips, Segmented } from '@/components/Selection';
import { EmptyState, IconTile, StatusPill } from '@/components/Status';
import type { Conversation, SavedAnswer } from '@/models';
import { dbService } from '@/services/db.service';
import { CONVERSATIONS, SAVED } from '@/services/mock.data';
import { confirm, notify } from '@/services/notify.service';
import { useCollection } from '@/services/sync.service';
import { C } from '@/theme';

const PERIODES = [{ label: 'Tous' }, { label: 'Aujourd’hui' }, { label: 'Cette semaine' }, { label: 'Ce mois' }];

// Historique des conversations et réponses sauvegardées
export default function HistoryView() {
  const router = useRouter();
  const [tab, setTab] = useState(0);
  const [periode, setPeriode] = useState(0);
  const [search, setSearch] = useState('');
  const conversations = useCollection<Conversation>('conversations', CONVERSATIONS);
  const saved = useCollection<SavedAnswer>('saved', SAVED);

  const filtre = (texte: string) => texte.toLowerCase().includes(search.toLowerCase());
  const convs = conversations.items.filter((c) => {
    if (!filtre(c.titre)) return false;
    if (periode === 1) return c.date.startsWith('Aujourd');
    if (periode === 2) return c.date.startsWith('Aujourd') || c.date.startsWith('Hier');
    return true;
  });

  const clearHistory = () =>
    confirm('Effacer l’historique ?', 'Toutes vos conversations seront supprimées de cet appareil et de votre compte.', 'Effacer', async () => {
      await dbService.clear('conversations');
      conversations.setItems([]);
      notify('Historique effacé');
    });

  return (
    <Screen gap={18}>
      <AppHeader action="trash-outline" onAction={clearHistory} />
      <PageTitle title="Historique" subtitle="Retrouvez vos anciennes conversations avec Mémo." />
      <SearchBar placeholder={tab === 0 ? 'Rechercher dans l’historique…' : 'Rechercher une réponse…'} value={search} onChangeText={setSearch} />
      <Segmented options={['Conversations', 'Sauvegardées']} selected={tab} onChange={setTab} />
      {tab === 0 ? (
        <>
          <FilterChips chips={PERIODES} selected={periode} onChange={setPeriode} />
          {convs.length === 0 ? <EmptyState icon="chatbubbles-outline" title="Aucune conversation" description="Posez une question à Mémo depuis l’accueil." /> : null}
          {convs.map((c) => (
            <ConversationCard key={c.id} conv={c} onPress={() => router.navigate({ pathname: '/chat', params: { id: String(c.id) } })} />
          ))}
        </>
      ) : (
        saved.items.filter((s) => filtre(s.titre)).map((s) => (
          <Card key={s.id} onPress={() => router.navigate({ pathname: '/chat', params: { id: '1' } })}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <IconTile icon="bookmark-outline" bg={s.sourceDisponible ? C.bleu : C.orange} color={s.sourceDisponible ? C.p500 : C.warningInk} size={40} radius={12} iconSize={20} />
              <View style={{ flex: 1 }}>
                <AppText variant="title">{s.titre}</AppText>
                <AppText variant="caption" color={C.text2}>{s.date}</AppText>
              </View>
            </View>
            <AppText variant="caption" color={C.text2} numberOfLines={2}>{s.extrait}</AppText>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <StatusPill type={s.sourceDisponible ? 'success' : 'warning'} label={s.sourceDisponible ? 'Disponible hors ligne' : 'Source n’est plus disponible'} />
              <AppText variant="label" color={C.text3}>{s.references} référence{s.references > 1 ? 's' : ''}</AppText>
            </View>
          </Card>
        ))
      )}
    </Screen>
  );
}
