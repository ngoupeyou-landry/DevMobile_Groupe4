import { useRouter } from 'expo-router';
import { DocumentCard, Group, ListItem } from '@/components/Cards';
import { BackHeader, Screen, SectionLabel } from '@/components/Layout';
import { useDocumentActions } from '@/components/Sheets';
import { StorageMeter } from '@/components/Status';
import type { DocumentItem } from '@/models';
import { DOCUMENTS } from '@/services/mock.data';
import { useCollection } from '@/services/sync.service';

// Documents disponibles sans connexion
export default function DownloadsView() {
  const router = useRouter();
  const { items } = useCollection<DocumentItem>('documents', DOCUMENTS);
  const offline = items.filter((d) => d.horsLigne);
  const openActions = useDocumentActions();

  return (
    <Screen gap={16}>
      <BackHeader title="Mes Téléchargements" subtitle="Disponibles sans connexion" />
      <StorageMeter />
      <Group>
        <ListItem title="Espaces hors ligne" icon="layers-outline" description="3 espaces sélectionnés" onPress={() => router.navigate('/spaces')} />
        <ListItem title="File d’attente" icon="file-tray-outline" description="Questions posées sans connexion" onPress={() => router.navigate('/queue')} />
      </Group>
      <SectionLabel>{`Documents téléchargés · ${offline.length}`}</SectionLabel>
      {offline.map((d) => (
        <DocumentCard key={d.id} doc={d} details={`${d.dateAjout} • ${d.taille}`}
          onPress={() => router.navigate({ pathname: '/viewer/[id]', params: { id: String(d.id) } })}
          onMenu={() => openActions(d)} />
      ))}
    </Screen>
  );
}
