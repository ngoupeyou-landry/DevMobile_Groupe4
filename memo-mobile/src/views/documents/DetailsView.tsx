import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import AppText from '@/components/AppText';
import { AppButton } from '@/components/Buttons';
import { Card, Divider, Group, ListItem } from '@/components/Cards';
import { BackHeader, Screen, SectionLabel } from '@/components/Layout';
import { useDocumentActions } from '@/components/Sheets';
import { FileIcon, ProcessingStepper, SpaceBadge } from '@/components/Status';
import { DOCUMENTS } from '@/services/mock.data';
import { notify } from '@/services/notify.service';
import { C } from '@/theme';

function Meta({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, gap: 12 }}>
      <AppText variant="caption" color={C.text2}>{label}</AppText>
      {typeof children === 'string' ? <AppText variant="captionM">{children}</AppText> : children}
    </View>
  );
}

// Détail d'un document : métadonnées, traitement, disponibilité hors ligne
export default function DetailsView() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const doc = DOCUMENTS.find((d) => String(d.id) === id) ?? DOCUMENTS[0];
  const [offline, setOffline] = useState(doc.horsLigne);
  const openActions = useDocumentActions();

  return (
    <Screen gap={16}>
      <BackHeader title="Détails du document" action="ellipsis-horizontal" onAction={() => openActions(doc)} />
      <Card row>
        <FileIcon type={doc.type} />
        <View style={{ flex: 1 }}>
          <AppText variant="h3">{doc.titre}</AppText>
          <AppText variant="caption" color={C.text2}>{doc.type} · {doc.pages ?? 1} page{(doc.pages ?? 1) > 1 ? 's' : ''} · {doc.taille}</AppText>
        </View>
      </Card>
      <Card style={{ gap: 0, paddingVertical: 4 }}>
        <Meta label="Auteur">{doc.auteur ?? '—'}</Meta>
        <Divider />
        <Meta label="Ajouté le">{doc.dateAjout}</Meta>
        <Divider />
        <Meta label="Version">{doc.version ?? 'v1'}</Meta>
        <Divider />
        <Meta label="Espace"><SpaceBadge espace={doc.espace} /></Meta>
      </Card>
      <SectionLabel>Traitement du document</SectionLabel>
      <Card><ProcessingStepper step={5} /></Card>
      <Group>
        <ListItem title="Disponible hors ligne" icon="download-outline" description={`${doc.taille} sur cet appareil`} toggle={offline}
          onToggle={(v) => { setOffline(v); notify(v ? 'Document disponible hors ligne' : 'Document retiré du hors ligne'); }} />
      </Group>
      <AppButton title="Questionner ce document" icon="chatbubble-ellipses-outline" onPress={() => router.navigate({ pathname: '/chat', params: { q: `Résume le document ${doc.titre}` } })} />
      <AppButton title="Ouvrir le document" type="secondary" icon="document-text-outline" onPress={() => router.navigate({ pathname: '/viewer/[id]', params: { id: String(doc.id) } })} />
    </Screen>
  );
}
