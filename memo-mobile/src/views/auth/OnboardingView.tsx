import { useRef, useState } from 'react';
import { FlatList, StyleSheet, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import AppText from '@/components/AppText';
import { AppButton } from '@/components/Buttons';
import Icon from '@/components/Icon';
import { IMAGES, Screen } from '@/components/Layout';
import { Dots, IconTile, SpaceBadge } from '@/components/Status';
import { C, SHADOW } from '@/theme';

const SLIDES = [
  { id: '1', titre: 'Posez vos questions à Mémo', texte: 'Interrogez en langage naturel les cours, règlements et guides de votre école. Mémo vous répond en quelques secondes.' },
  { id: '2', titre: 'Des réponses sourcées et vérifiables', texte: 'Chaque réponse cite ses sources : document, page et extrait. Touchez une citation pour vérifier le passage original.' },
  { id: '3', titre: 'Hors ligne, et selon votre école', texte: 'Retrouvez vos documents et conversations sans connexion. Vous ne voyez que les contenus autorisés pour votre rôle.' }
];

function Illustration({ index }: { index: number }) {
  return (
    <View style={styles.illus}>
      <View style={styles.halo} />
      <View style={styles.haloPink} />
      {index === 0 ? (
        <>
          <View style={[styles.bubbleUser, { top: 14, right: 6 }]}>
            <AppText variant="caption" color={C.white}>{'Quels sont les horaires\nde la bibliothèque ?'}</AppText>
          </View>
          <View style={[styles.logoCard, { top: 100 }]}>
            <Image source={IMAGES.logo} style={{ width: 78, height: 60 }} contentFit="contain" />
          </View>
          <View style={[styles.bubbleBot, { top: 238, left: 6 }]}>
            <AppText variant="caption">Elle ouvre de 8 h à 19 h, du lundi au samedi <AppText variant="captionM" color={C.p500}>[1]</AppText>.</AppText>
            <View style={styles.ref}><AppText variant="label" color={C.pInk}>1  Règlement intérieur.pdf · p. 9</AppText></View>
          </View>
        </>
      ) : null}
      {index === 1 ? (
        <>
          <View style={styles.doc}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Icon name="document-text" size={20} color={C.danger} />
              <AppText variant="label">Guide des études.pdf</AppText>
            </View>
            {[184, 150, 170].map((w) => <View key={w} style={[styles.line, { width: w }]} />)}
            <View style={styles.cited}>
              <View style={styles.citedBar} />
              <View style={{ gap: 8 }}>
                <View style={[styles.line, { width: 140, backgroundColor: C.p200 }]} />
                <View style={[styles.line, { width: 110, backgroundColor: C.p200 }]} />
              </View>
            </View>
            {[176, 120].map((w) => <View key={w} style={[styles.line, { width: w }]} />)}
          </View>
          <View style={[styles.marker, { top: 138, left: 26 }]}><AppText variant="title" color={C.white}>1</AppText></View>
          <View style={[styles.marker, { top: 60, right: 30, backgroundColor: C.g3 }]}><AppText variant="title" color={C.white}>2</AppText></View>
        </>
      ) : null}
      {index === 2 ? (
        <>
          <View style={[styles.bigCard]}>
            <IconTile icon="download-outline" size={64} color={C.p500} iconSize={30} />
            <AppText variant="label" color={C.text2}>4 documents</AppText>
          </View>
          <View style={[styles.smallCard, { top: 44, left: 10 }]}><IconTile icon="cloud-offline-outline" bg={C.orange} color={C.warningInk} size={50} radius={16} /></View>
          <View style={[styles.smallCard, { top: 150, right: 8 }]}><IconTile icon="shield-checkmark-outline" bg={C.menthe} color={C.successInk} size={50} radius={16} /></View>
          <View style={[styles.smallCard, { top: 20, right: 26, width: 64, height: 64 }]}><IconTile icon="business-outline" bg={C.violet} color={C.violetInk} size={42} radius={14} /></View>
          <View style={{ position: 'absolute', top: 272 }}><SpaceBadge espace="Étudiants" /></View>
        </>
      ) : null}
    </View>
  );
}

export default function OnboardingView() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const listRef = useRef<FlatList>(null);
  const [index, setIndex] = useState(0);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    setIndex(Math.round(e.nativeEvent.contentOffset.x / width));
  };
  const next = () => {
    if (index < SLIDES.length - 1) listRef.current?.scrollToIndex({ index: index + 1 });
    else router.replace('/login');
  };

  return (
    <Screen waves="soft" scroll={false} contentStyle={{ paddingHorizontal: 0 }}>
      <View style={styles.top}>
        {index < 2 ? <AppButton title="Passer" type="ghost" small full={false} onPress={() => router.replace('/login')} /> : <View style={{ height: 42 }} />}
      </View>
      <FlatList
        ref={listRef}
        data={SLIDES}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScroll}
        keyExtractor={(item) => item.id}
        renderItem={({ item, index: i }) => (
          <View style={{ width, paddingHorizontal: 24, alignItems: 'center', gap: 28, paddingTop: 12 }}>
            <Illustration index={i} />
            <View style={{ gap: 12 }}>
              <AppText variant="h1" center>{item.titre}</AppText>
              <AppText color={C.text2} center>{item.texte}</AppText>
            </View>
          </View>
        )}
      />
      <View style={styles.bottom}>
        <Dots index={index} />
        <AppButton title={index === 2 ? 'Commencer' : 'Suivant'} onPress={next} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: 'flex-end', paddingHorizontal: 24 },
  bottom: { alignItems: 'center', gap: 28, paddingHorizontal: 24, paddingBottom: 16 },
  illus: { width: 342, height: 330, alignItems: 'center' },
  halo: { position: 'absolute', top: 20, left: 21, width: 300, height: 300, borderRadius: 150, backgroundColor: 'rgba(122,159,255,0.14)' },
  haloPink: { position: 'absolute', top: 0, right: 0, width: 200, height: 200, borderRadius: 100, backgroundColor: 'rgba(242,96,155,0.08)' },
  logoCard: { position: 'absolute', width: 128, height: 128, borderRadius: 36, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', boxShadow: SHADOW.card },
  bubbleUser: { position: 'absolute', backgroundColor: C.p500, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 20, borderBottomRightRadius: 6, boxShadow: SHADOW.float },
  bubbleBot: { position: 'absolute', width: 250, backgroundColor: C.white, padding: 14, gap: 8, borderRadius: 20, borderTopLeftRadius: 6, boxShadow: SHADOW.card },
  ref: { alignSelf: 'flex-start', paddingVertical: 5, paddingHorizontal: 10, borderRadius: 100, backgroundColor: C.p50 },
  doc: { position: 'absolute', top: 26, width: 220, padding: 18, gap: 10, borderRadius: 20, backgroundColor: C.white, boxShadow: SHADOW.card },
  line: { height: 8, borderRadius: 4, backgroundColor: C.track },
  cited: { flexDirection: 'row', gap: 8, padding: 10, borderRadius: 10, backgroundColor: C.p100 },
  citedBar: { width: 3, borderRadius: 2, backgroundColor: C.p500 },
  marker: { position: 'absolute', width: 40, height: 40, borderRadius: 20, backgroundColor: C.p500, borderWidth: 3, borderColor: C.white, alignItems: 'center', justifyContent: 'center', boxShadow: SHADOW.float },
  bigCard: { position: 'absolute', top: 80, width: 150, height: 150, borderRadius: 40, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', gap: 8, boxShadow: SHADOW.card },
  smallCard: { position: 'absolute', width: 76, height: 76, borderRadius: 24, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', boxShadow: SHADOW.card }
});
