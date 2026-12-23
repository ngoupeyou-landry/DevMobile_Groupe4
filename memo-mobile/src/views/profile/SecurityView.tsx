import { useState } from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import AppText from '@/components/AppText';
import { AppButton } from '@/components/Buttons';
import { Card, Group, ListItem } from '@/components/Cards';
import { BackHeader, IMAGES, Screen, SectionLabel } from '@/components/Layout';
import { IconTile, Note, StatusPill } from '@/components/Status';
import { authService } from '@/services/auth.service';
import { dbService } from '@/services/db.service';
import { confirm, notify } from '@/services/notify.service';
import { C } from '@/theme';

// Confidentialité et sécurité : compte, sessions, données
export default function SecurityView() {
  const user = authService.getUser();
  const [webSession, setWebSession] = useState(true);

  const clearLocal = () =>
    confirm('Effacer les données locales ?', 'Les documents hors ligne et le cache de cet appareil seront supprimés. Votre compte ne change pas.', 'Effacer', async () => {
      for (const t of ['documents', 'conversations', 'notifications', 'saved', 'queue', 'espaces'] as const) await dbService.clear(t);
      notify('Données locales effacées');
    });

  return (
    <Screen gap={12}>
      <BackHeader title="Confidentialité et sécurité" />
      <SectionLabel>Compte</SectionLabel>
      <Card row>
        <Image source={IMAGES.google} style={{ width: 28, height: 28 }} contentFit="contain" />
        <View style={{ flex: 1 }}>
          <AppText variant="title">Compte Google connecté</AppText>
          <AppText variant="caption" color={C.text2}>{user.email}</AppText>
        </View>
        <IconTile icon="checkmark" bg={C.success} color={C.white} size={24} iconSize={14} />
      </Card>
      <SectionLabel>Sessions actives</SectionLabel>
      <Group>
        <ListItem title="Cet appareil" icon="phone-portrait-outline" description="Active maintenant" right={<StatusPill type="success" label="Actuelle" />} />
        {webSession ? (
          <ListItem title="Portail web · Chrome" icon="laptop-outline" description="Il y a 2 jours"
            right={<AppButton title="Révoquer" type="ghost" small full={false} onPress={() => confirm('Révoquer la session ?', 'Le portail web sera déconnecté.', 'Révoquer', () => { setWebSession(false); notify('Session révoquée'); })} />} />
        ) : null}
      </Group>
      <SectionLabel>Données</SectionLabel>
      <Group>
        <ListItem title="Télécharger mes données" icon="download-outline" description="Export de vos conversations et préférences" onPress={() => notify('Export demandé · vous recevrez un e-mail')} />
        <ListItem title="Effacer les données locales" icon="backspace-outline" description="Supprime les documents hors ligne de cet appareil" onPress={clearLocal} />
      </Group>
      <Note icon="shield-checkmark-outline">Mémo ne stocke jamais votre mot de passe Google. L’accès aux documents dépend de votre école et de votre rôle.</Note>
    </Screen>
  );
}
