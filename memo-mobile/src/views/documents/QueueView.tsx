import { useState } from 'react';
import { View } from 'react-native';
import AppText from '@/components/AppText';
import { AppButton, IconButton } from '@/components/Buttons';
import { Card, Group, ListItem } from '@/components/Cards';
import { BackHeader, Screen, SectionLabel } from '@/components/Layout';
import { EmptyState, IconTile, Note, OfflineBanner, StatusPill } from '@/components/Status';
import type { QueuedQuestion } from '@/models';
import { dbService } from '@/services/db.service';
import { networkService, useOnline } from '@/services/network.service';
import { notify } from '@/services/notify.service';
import { useCollection } from '@/services/sync.service';
import { C } from '@/theme';

// Questions posées sans connexion, envoyées au retour du réseau
export default function QueueView() {
  const online = useOnline();
  const { items, setItems } = useCollection<QueuedQuestion>('queue');
  const [auto, setAuto] = useState(true);

  const remove = async (id: number) => {
    await dbService.deleteById('queue', id);
    setItems(items.filter((q) => q.id !== id));
    notify('Question retirée de la file d’attente');
  };

  const sendNow = async () => {
    if (!(await networkService.isOnline())) return notify('Toujours hors ligne · nouvel essai automatique');
    await dbService.clear('queue');
    setItems([]);
    notify('Questions envoyées · les réponses arrivent');
  };

  return (
    <Screen gap={14} footer={items.length ? <AppButton title="Envoyer maintenant" type="secondary" icon="refresh-outline" onPress={sendNow} /> : undefined}>
      <BackHeader title="File d’attente" subtitle={`${items.length} question${items.length > 1 ? 's' : ''} en attente`} />
      {!online ? <OfflineBanner /> : null}
      <Group>
        <ListItem title="Envoyer dès le retour du réseau" icon="send-outline" description="Vous serez notifié quand la réponse sera prête" toggle={auto} onToggle={setAuto} />
      </Group>
      <SectionLabel>Questions en attente</SectionLabel>
      {items.length === 0 ? <EmptyState icon="file-tray-outline" title="Aucune question en attente" description="Les questions posées sans connexion apparaîtront ici." /> : null}
      {items.map((q) => (
        <Card key={q.id}>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <IconTile icon="time-outline" bg={C.orange} color={C.warningInk} size={40} radius={12} iconSize={20} />
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="title">{q.question}</AppText>
              <AppText variant="caption" color={C.text2}>{q.date} · Espace {q.espace}</AppText>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <StatusPill type="warning" label="En attente de connexion" />
            <View style={{ flex: 1 }} />
            <IconButton icon="trash-outline" variant="clear" size={40} onPress={() => remove(q.id)} />
          </View>
        </Card>
      ))}
      <Note>Les réponses seront générées dès le retour du réseau, avec leurs références.</Note>
    </Screen>
  );
}
