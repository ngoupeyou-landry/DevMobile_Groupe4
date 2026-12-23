import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import AppText from '@/components/AppText';
import { NotificationCard } from '@/components/Cards';
import Icon from '@/components/Icon';
import { AppHeader, PageTitle, Screen } from '@/components/Layout';
import { FilterChips } from '@/components/Selection';
import type { NotificationItem, NotifType } from '@/models';
import { NOTIFICATIONS } from '@/services/mock.data';
import { notify } from '@/services/notify.service';
import { useCollection } from '@/services/sync.service';
import { C } from '@/theme';

const GROUPES: NotifType[][] = [[], ['systeme', 'role'], ['document', 'nouveauRole'], ['espace', 'acces']];

// Notifications : rôles, espaces, documents, système
export default function NotificationsView() {
  const router = useRouter();
  const { items, setItems } = useCollection<NotificationItem>('notifications', NOTIFICATIONS);
  const [filtre, setFiltre] = useState(0);
  const unread = items.filter((n) => n.nonLu).length;
  const shown = filtre === 0 ? items : items.filter((n) => GROUPES[filtre].includes(n.type));

  const open = (n: NotificationItem) => {
    setItems(items.map((x) => (x.id === n.id ? { ...x, nonLu: false } : x)));
    if (n.type === 'role' || n.type === 'nouveauRole') router.navigate('/workspace');
    else if (n.type === 'espace' || n.type === 'acces') router.navigate('/spaces');
    else if (n.type === 'document') router.navigate({ pathname: '/viewer/[id]', params: { id: '1' } });
    else router.navigate('/about');
  };

  const count = (i: number) => (i === 0 ? items.length : items.filter((n) => GROUPES[i].includes(n.type)).length);

  return (
    <Screen tabs gap={18}>
      <AppHeader action="time-outline" onAction={() => router.navigate('/history')} />
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <PageTitle title="Notifications" subtitle="Restez informé des dernières activités liées à votre compte." />
        </View>
        <View style={{ width: 60, height: 56 }}>
          <View style={{ position: 'absolute', left: 8, top: 10 }}><Icon name="notifications" size={42} color={C.p500} /></View>
          {unread > 0 ? (
            <View style={{ position: 'absolute', right: 4, top: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: C.danger, borderWidth: 2, borderColor: C.white, alignItems: 'center', justifyContent: 'center' }}>
              <AppText variant="tab" color={C.white}>{unread}</AppText>
            </View>
          ) : null}
        </View>
      </View>
      <FilterChips
        chips={[{ label: `Toutes (${count(0)})` }, { label: `Système (${count(1)})`, icon: 'settings-outline' }, { label: `Documents (${count(2)})`, icon: 'document-text-outline' }, { label: `Espaces (${count(3)})`, icon: 'people-outline' }]}
        selected={filtre}
        onChange={setFiltre}
      />
      {shown.map((n) => <NotificationCard key={n.id} notif={n} onPress={() => open(n)} />)}
      <Pressable
        onPress={() => { setItems(items.map((n) => ({ ...n, nonLu: false }))); notify('Toutes les notifications sont lues'); }}
        style={{ height: 48, borderRadius: 100, backgroundColor: C.p50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
      >
        <AppText variant="buttonS" color={C.pInk}>Tout marquer comme lu</AppText>
        <Icon name="checkmark" size={18} color={C.pInk} />
      </Pressable>
    </Screen>
  );
}
