import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import AppText from '@/components/AppText';
import { Card } from '@/components/Cards';
import { IMAGES, Screen } from '@/components/Layout';
import { IconTile } from '@/components/Status';
import { syncService } from '@/services/sync.service';
import { C, SHADOW } from '@/theme';

const STEPS = ['Identité Google vérifiée', 'Rattachement à votre école', 'Synchronisation de vos documents'];

// Vérification du compte puis synchronisation automatique des données
export default function VerificationView() {
  const router = useRouter();
  const [done, setDone] = useState(1);

  useEffect(() => {
    let active = true;
    const run = async () => {
      setDone(2);
      const start = Date.now();
      await syncService.syncAll();
      const wait = Math.max(0, 2000 - (Date.now() - start));
      setTimeout(() => {
        if (!active) return;
        setDone(3);
        router.replace('/home');
      }, wait);
    };
    run();
    return () => { active = false; };
  }, [router]);

  return (
    <Screen waves="login" scroll={false} contentStyle={{ justifyContent: 'center', alignItems: 'center', gap: 28, paddingHorizontal: 24 }}>
      <View style={{ width: 150, height: 150, borderRadius: 75, backgroundColor: 'rgba(122,159,255,0.18)', alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 104, height: 104, borderRadius: 32, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', boxShadow: SHADOW.card }}>
          <Image source={IMAGES.logo} style={{ width: 64, height: 49 }} contentFit="contain" />
        </View>
      </View>
      <View style={{ gap: 8 }}>
        <AppText variant="h2" center>Vérification de votre compte…</AppText>
        <AppText color={C.text2} center>Nous confirmons votre identité et vos droits d’accès aux documents de votre école.</AppText>
      </View>
      <Card style={{ alignSelf: 'stretch', gap: 14, padding: 18 }}>
        {STEPS.map((s, i) => (
          <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            {i < done ? <IconTile icon="checkmark" bg={C.success} color={C.white} size={24} iconSize={14} /> : <ActivityIndicator size="small" color={C.p500} />}
            <AppText variant="bodyM" style={{ flex: 1 }}>{s}</AppText>
            <AppText variant="label" color={i < done ? C.successInk : C.pInk}>{i < done ? 'OK' : 'En cours…'}</AppText>
          </View>
        ))}
      </Card>
    </Screen>
  );
}
