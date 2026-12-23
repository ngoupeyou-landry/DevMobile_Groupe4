import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import AppText from '@/components/AppText';
import BottomSheetModal from '@/components/BottomSheetModal';
import { AppButton } from '@/components/Buttons';
import { Group, ListItem } from '@/components/Cards';
import { BackHeader, Screen, SectionLabel } from '@/components/Layout';
import { RadioList, Segmented } from '@/components/Selection';
import { IconTile } from '@/components/Status';
import { C } from '@/theme';

const LANGUES = ['Français', 'English'];

// Paramètres de l'application
export default function SettingsView() {
  const router = useRouter();
  const [langue, setLangue] = useState(0);
  const [langueSheet, setLangueSheet] = useState(false);
  const [theme, setTheme] = useState(0);
  const [opts, setOpts] = useState({ wifi: true, nouveaux: true, roles: true, majs: false, extraits: true });
  const set = (k: keyof typeof opts) => (v: boolean) => setOpts({ ...opts, [k]: v });

  return (
    <Screen gap={12}>
      <BackHeader title="Paramètres" />
      <SectionLabel>Général</SectionLabel>
      <Group>
        <ListItem title="Langue" icon="language-outline" value={LANGUES[langue]} onPress={() => setLangueSheet(true)} />
        <View style={{ padding: 16, paddingTop: 12, gap: 12, backgroundColor: C.white }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <IconTile icon="sunny-outline" size={40} radius={12} iconSize={20} />
            <AppText variant="bodyM">Apparence</AppText>
          </View>
          <Segmented options={['Clair', 'Sombre', 'Système']} selected={theme} onChange={setTheme} />
        </View>
      </Group>
      <SectionLabel>Hors ligne</SectionLabel>
      <Group>
        <ListItem title="Télécharger uniquement en Wi-Fi" icon="wifi-outline" toggle={opts.wifi} onToggle={set('wifi')} />
        <ListItem title="Gérer le stockage" icon="server-outline" description="1,2 Go utilisés sur 4 Go" onPress={() => router.navigate('/downloads')} />
      </Group>
      <SectionLabel>Notifications</SectionLabel>
      <Group>
        <ListItem title="Nouveaux documents" icon="document-attach-outline" toggle={opts.nouveaux} onToggle={set('nouveaux')} />
        <ListItem title="Changements de rôle et d’accès" icon="people-outline" toggle={opts.roles} onToggle={set('roles')} />
        <ListItem title="Mises à jour de l’application" icon="notifications-outline" toggle={opts.majs} onToggle={set('majs')} />
      </Group>
      <SectionLabel>Assistant</SectionLabel>
      <Group>
        <ListItem title="Afficher les extraits sous les réponses" icon="chatbox-ellipses-outline" toggle={opts.extraits} onToggle={set('extraits')} />
      </Group>

      <BottomSheetModal visible={langueSheet} title="Langue de l’application" onClose={() => setLangueSheet(false)}>
        <RadioList options={LANGUES} selected={langue} onChange={setLangue} />
        <AppText variant="caption" color={C.text2}>D’autres langues arriveront prochainement.</AppText>
        <AppButton title="Valider" onPress={() => setLangueSheet(false)} />
      </BottomSheetModal>
    </Screen>
  );
}
