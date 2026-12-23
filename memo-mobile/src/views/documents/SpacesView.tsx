import { useState } from 'react';
import { Switch, View } from 'react-native';
import { useRouter } from 'expo-router';
import AppText from '@/components/AppText';
import { AppButton } from '@/components/Buttons';
import { Card } from '@/components/Cards';
import Icon, { type IconName } from '@/components/Icon';
import { BackHeader, Screen } from '@/components/Layout';
import { IconTile, Note } from '@/components/Status';
import type { Espace } from '@/models';
import { dbService } from '@/services/db.service';
import { ESPACES } from '@/services/mock.data';
import { notify } from '@/services/notify.service';
import { useCollection } from '@/services/sync.service';
import { C } from '@/theme';

const STYLE: Record<string, [IconName, string, string]> = {
  'Étudiants': ['school-outline', C.bleu, C.p500],
  'Général': ['globe-outline', C.violet, C.violetInk],
  'Cours': ['book-outline', C.menthe, C.successInk],
  'Administration': ['business-outline', C.orange, C.warningInk],
  'Sciences Informatiques': ['laptop-outline', C.cyan, C.cyanInk],
  'Bibliothèque': ['bookmark-outline', C.rose, C.roseInk]
};

// Choix des espaces documentaires disponibles hors ligne (consultation uniquement)
export default function SpacesView() {
  const router = useRouter();
  const { items, setItems } = useCollection<Espace>('espaces', ESPACES);
  const [saving, setSaving] = useState(false);

  const toggle = (id: number, value: boolean) => setItems(items.map((e) => (e.id === id ? { ...e, horsLigne: value } : e)));
  const save = async () => {
    setSaving(true);
    await dbService.saveAll('espaces', items);
    setSaving(false);
    notify('Vos choix hors ligne sont enregistrés');
    router.back();
  };

  return (
    <Screen gap={12} footer={<AppButton title="Enregistrer mes choix" icon="checkmark" disabled={saving} onPress={save} />}>
      <BackHeader title="Espaces documentaires" subtitle="Choisissez ce qui reste disponible hors ligne" />
      <Note icon="lock-closed-outline">Les espaces sont gérés par votre établissement. Vous choisissez seulement lesquels télécharger.</Note>
      {items.map((e) => {
        const [icon, bg, ink] = STYLE[e.nom] ?? ['folder-outline', C.p50, C.pInk];
        return (
          <Card key={e.id} row>
            <IconTile icon={icon} bg={bg} color={ink} size={46} radius={14} iconSize={22} />
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="title">{e.nom}</AppText>
              <AppText variant="caption" color={C.text2}>{e.documents} documents · {e.taille}</AppText>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Icon name="lock-closed-outline" size={12} color={C.text3} />
                <AppText variant="label" color={C.text3}>Lecture seule</AppText>
              </View>
            </View>
            <Switch value={e.horsLigne} onValueChange={(v) => toggle(e.id, v)} trackColor={{ false: '#DDE2EE', true: C.p500 }} thumbColor={C.white} />
          </Card>
        );
      })}
    </Screen>
  );
}
