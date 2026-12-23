import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import AppText from '@/components/AppText';
import { AppButton } from '@/components/Buttons';
import Icon from '@/components/Icon';
import { EmptyState } from '@/components/Status';
import { Screen } from '@/components/Layout';
import { C } from '@/theme';

// Capture d'un document papier avec l'appareil photo
export default function ScanView() {
  const router = useRouter();
  const camera = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [pages, setPages] = useState(0);

  if (!permission) return <View style={{ flex: 1, backgroundColor: C.dark }} />;

  if (!permission.granted) {
    return (
      <Screen waves="soft" scroll={false} contentStyle={{ justifyContent: 'center', gap: 16, paddingHorizontal: 24 }}>
        <EmptyState icon="camera-outline" title="Accès à l’appareil photo" description="Mémo a besoin de l’appareil photo pour scanner vos documents papier." />
        <AppButton title="Autoriser l’appareil photo" icon="camera-outline" onPress={requestPermission} />
        <AppButton title="Annuler" type="ghost" onPress={() => router.back()} />
      </Screen>
    );
  }

  const capture = async () => {
    const photo = await camera.current?.takePictureAsync({ quality: 0.8 });
    if (photo) setPages((p) => p + 1);
  };

  const finish = () => router.replace({ pathname: '/import', params: { name: `Scan_${pages || 1}_pages.jpg` } });

  return (
    <View style={styles.root}>
      <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" enableTorch={torch} />
      <SafeAreaView style={styles.overlay}>
        <View style={styles.top}>
          <Pressable style={styles.round} onPress={() => router.back()}><Icon name="close" size={22} color={C.white} /></Pressable>
          <View style={{ alignItems: 'center' }}>
            <AppText variant="title" color={C.white}>Scanner un document</AppText>
            <AppText variant="label" color="rgba(255,255,255,0.7)">Page {pages + 1}</AppText>
          </View>
          <Pressable style={styles.round} onPress={() => setTorch(!torch)}><Icon name={torch ? 'flash' : 'flash-outline'} size={22} color={C.white} /></Pressable>
        </View>

        <View style={styles.frame}>
          <View style={[styles.corner, { top: 0, left: 0, borderLeftWidth: 4, borderTopWidth: 4, borderTopLeftRadius: 8 }]} />
          <View style={[styles.corner, { top: 0, right: 0, borderRightWidth: 4, borderTopWidth: 4, borderTopRightRadius: 8 }]} />
          <View style={[styles.corner, { bottom: 0, left: 0, borderLeftWidth: 4, borderBottomWidth: 4, borderBottomLeftRadius: 8 }]} />
          <View style={[styles.corner, { bottom: 0, right: 0, borderRightWidth: 4, borderBottomWidth: 4, borderBottomRightRadius: 8 }]} />
        </View>
        <View style={styles.hint}>
          <Icon name="scan-outline" size={16} color={C.white} />
          <AppText variant="label" color={C.white}>Placez le document dans le cadre</AppText>
        </View>

        <View style={styles.controls}>
          <View style={styles.thumb}><Icon name="document-text-outline" size={24} color="#9AA0B8" /></View>
          <Pressable onPress={capture} style={styles.shutter}><View style={styles.shutterInner} /></Pressable>
          <Pressable onPress={finish} style={styles.done}>
            <AppText variant="buttonS" color={C.white}>Terminer</AppText>
            <View style={styles.count}><AppText variant="tab" color={C.white}>{pages}</AppText></View>
          </Pressable>
        </View>
      </SafeAreaView>
      <StatusBar style="light" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.dark },
  overlay: { flex: 1, justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 24 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8 },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  frame: { alignSelf: 'center', width: '80%', aspectRatio: 0.74 },
  corner: { position: 'absolute', width: 34, height: 34, borderColor: C.p500 },
  hint: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 100, backgroundColor: C.p500 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  thumb: { width: 52, height: 52, borderRadius: 12, backgroundColor: '#FBFBF8', borderWidth: 2, borderColor: C.white, alignItems: 'center', justifyContent: 'center' },
  shutter: { width: 78, height: 78, borderRadius: 39, borderWidth: 4, borderColor: C.white, alignItems: 'center', justifyContent: 'center' },
  shutterInner: { width: 62, height: 62, borderRadius: 31, backgroundColor: C.white },
  done: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 100, backgroundColor: 'rgba(255,255,255,0.14)' },
  count: { width: 22, height: 22, borderRadius: 11, backgroundColor: C.p500, alignItems: 'center', justifyContent: 'center' }
});
