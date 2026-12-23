import { View } from 'react-native';
import { Image } from 'expo-image';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import AppText from '@/components/AppText';
import { IconButton } from '@/components/Buttons';
import { Card, Divider, MenuCard } from '@/components/Cards';
import Icon from '@/components/Icon';
import { AppHeader, IMAGES, Screen } from '@/components/Layout';
import { Avatar, IconTile } from '@/components/Status';
import { authService } from '@/services/auth.service';
import { confirm, notify } from '@/services/notify.service';
import { C } from '@/theme';

// Profil de l'utilisateur
export default function ProfileView() {
  const router = useRouter();
  const user = authService.getUser();

  const copy = async (value: string) => {
    await Clipboard.setStringAsync(value);
    notify('Copié dans le presse-papiers');
  };

  const logout = () =>
    confirm('Se déconnecter ?', 'Les documents hors ligne de cet appareil seront retirés. Vous pourrez les retélécharger à votre prochaine connexion.', 'Se déconnecter', async () => {
      await authService.signOut();
      router.replace('/login');
    });

  return (
    <Screen tabs gap={16}>
      <AppHeader />
      <Card row style={{ padding: 20, gap: 18, borderRadius: 24 }}>
        <Avatar />
        <View style={{ width: 1, height: 76, backgroundColor: C.border }} />
        <View style={{ flex: 1, gap: 6 }}>
          <AppText variant="h2">{user.nom}</AppText>
          <AppText color={C.text2}>{user.role} • Espace : {user.espace}</AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 4, paddingHorizontal: 12, borderRadius: 100, backgroundColor: C.p50 }}>
            <Icon name="school-outline" size={16} color={C.pInk} />
            <AppText variant="captionM" color={C.pInk}>ET</AppText>
          </View>
        </View>
      </Card>
      <Card style={{ padding: 18, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Icon name="person-outline" size={22} />
          <AppText variant="title">Informations du compte</AppText>
        </View>
        <Divider />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Icon name="mail-outline" size={20} color={C.text2} />
          <AppText style={{ flex: 1 }}>{user.email}</AppText>
          <IconButton icon="copy-outline" variant="clear" size={40} onPress={() => copy(user.email)} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Icon name="call-outline" size={20} color={C.text2} />
          <AppText style={{ flex: 1 }}>{user.telephone}</AppText>
          <IconButton icon="copy-outline" variant="clear" size={40} onPress={() => copy(user.telephone)} />
        </View>
        <Divider />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Image source={IMAGES.google} style={{ width: 20, height: 20 }} contentFit="contain" />
          <AppText variant="bodyM" color={C.successInk} style={{ flex: 1 }}>Compte Google connecté</AppText>
          <IconTile icon="checkmark" bg={C.success} color={C.white} size={24} iconSize={14} />
        </View>
      </Card>
      <MenuCard title="Changer d’école ou de rôle" description={`${user.ecole} · ${user.role}`} icon="swap-horizontal" onPress={() => router.navigate('/workspace')} />
      <MenuCard title="Mes Téléchargements" description="Documents et file d’attente hors ligne" icon="download-outline" onPress={() => router.navigate('/downloads')} />
      <MenuCard title="Paramètres de l’application" description="Langue, mode hors ligne, apparence…" icon="settings-outline" onPress={() => router.navigate('/settings')} />
      <MenuCard title="Confidentialité et sécurité" description="Gérer vos données et votre accès" icon="shield-checkmark-outline" onPress={() => router.navigate('/security')} />
      <MenuCard title="Aide et assistance" description="FAQ, guide d’utilisation, nous contacter" icon="help-circle-outline" onPress={() => router.navigate('/help')} />
      <MenuCard title="À propos de Mémo" description="Version 1.0.0 • Plus d’informations" icon="information-circle-outline" onPress={() => router.navigate('/about')} />
      <MenuCard title="Se déconnecter" description="Quitter votre compte sur cet appareil" icon="log-out-outline" danger onPress={logout} />
    </Screen>
  );
}
