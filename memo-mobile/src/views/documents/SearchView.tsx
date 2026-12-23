import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import AppText from '@/components/AppText';
import { IconButton } from '@/components/Buttons';
import { Card, Group, ListItem } from '@/components/Cards';
import Icon from '@/components/Icon';
import { SearchBar } from '@/components/Inputs';
import { Screen, SectionLabel } from '@/components/Layout';
import { FilterChips, Segmented } from '@/components/Selection';
import { FileIcon, StatusPill } from '@/components/Status';
import { DOCUMENTS } from '@/services/mock.data';
import { C } from '@/theme';

const PASSAGES = [
  { doc: 'Règlement intérieur.pdf', page: 7, texte: 'Le règlement des examens impose une présence 15 minutes avant le début de chaque épreuve.', score: 94 },
  { doc: 'Guide des études.pdf', page: 12, texte: 'Toute absence à un examen doit être justifiée sous 48 h auprès de la scolarité.', score: 81 },
  { doc: 'Guide des études.pdf', page: 4, texte: 'Le RAG associe un moteur de recherche documentaire à un modèle de langage.', score: 76 }
];

function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <AppText>{text}</AppText>;
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return <AppText>{text}</AppText>;
  return (
    <AppText>
      {text.slice(0, i)}
      <AppText variant="title" color={C.pInk}>{text.slice(i, i + q.length)}</AppText>
      {text.slice(i + q.length)}
    </AppText>
  );
}

// Recherche dans les documents (mots-clés et recherche sémantique)
export default function SearchView() {
  const router = useRouter();
  const [query, setQuery] = useState('examen');
  const [mode, setMode] = useState(0);
  const [filtre, setFiltre] = useState(-1);
  const [semantic, setSemantic] = useState(true);

  const q = query.trim().toLowerCase();
  const passages = PASSAGES.filter((p) => semantic || !q || p.texte.toLowerCase().includes(q));
  const docs = DOCUMENTS.filter((d) => !q || d.titre.toLowerCase().includes(q) || semantic);

  return (
    <Screen gap={16}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <IconButton icon="chevron-back" onPress={() => router.back()} />
        <View style={{ flex: 1 }}>
          <SearchBar placeholder="Rechercher dans vos documents…" value={query} onChangeText={setQuery} autoFocus />
        </View>
      </View>
      <Segmented options={['Passages', 'Documents']} selected={mode} onChange={setMode} />
      <FilterChips
        chips={[{ label: 'Espace : Tous', icon: 'layers-outline' }, { label: 'Type : PDF', icon: 'document-text-outline' }, { label: 'Date', icon: 'calendar-outline' }, { label: 'Hors ligne', icon: 'download-outline' }]}
        selected={filtre}
        onChange={(i) => setFiltre(i === filtre ? -1 : i)}
      />
      <Group>
        <ListItem title="Recherche sémantique" icon="sparkles-outline" description="Trouve aussi les passages de même sens" toggle={semantic} onToggle={setSemantic} />
      </Group>
      {mode === 0 ? (
        <>
          <SectionLabel>{`${passages.length} passages trouvés`}</SectionLabel>
          {passages.map((p) => (
            <Card key={p.texte} onPress={() => router.navigate({ pathname: '/viewer/[id]', params: { id: '1', page: String(p.page) } })} style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <FileIcon type="PDF" small />
                <AppText variant="captionM" style={{ flex: 1 }} numberOfLines={1}>{p.doc}</AppText>
                <AppText variant="label" color={C.text3}>p. {p.page}</AppText>
              </View>
              <Highlight text={p.texte} query={query} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <StatusPill type="neutral" label={`Pertinence ${p.score} %`} />
                <View style={{ flex: 1 }} />
                <AppText variant="captionM" color={C.pInk}>Ouvrir</AppText>
                <Icon name="chevron-forward" size={16} color={C.pInk} />
              </View>
            </Card>
          ))}
        </>
      ) : (
        docs.map((d) => (
          <Card key={d.id} row onPress={() => router.navigate({ pathname: '/viewer/[id]', params: { id: String(d.id) } })}>
            <FileIcon type={d.type} small />
            <AppText variant="title" style={{ flex: 1 }} numberOfLines={1}>{d.titre}</AppText>
            <Icon name="chevron-forward" size={18} color={C.text3} />
          </Card>
        ))
      )}
      <SectionLabel>Recherches récentes</SectionLabel>
      {['dates des examens', 'stage de fin d’études', 'règlement bibliothèque'].map((r) => (
        <Pressable key={r} onPress={() => setQuery(r)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
          <Icon name="time-outline" size={18} color={C.text3} />
          <AppText color={C.text2}>{r}</AppText>
        </Pressable>
      ))}
    </Screen>
  );
}
