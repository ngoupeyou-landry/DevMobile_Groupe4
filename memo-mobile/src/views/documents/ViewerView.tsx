import { useState } from 'react';
import { Pressable, Share, StyleSheet, Switch, View } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import AppText from '@/components/AppText';
import { AppButton, IconButton } from '@/components/Buttons';
import { Card } from '@/components/Cards';
import Icon, { type IconName } from '@/components/Icon';
import { GradientBar, IMAGES, Screen } from '@/components/Layout';
import { useDocumentActions } from '@/components/Sheets';
import { FileIcon, StatusPill } from '@/components/Status';
import { DOCUMENTS } from '@/services/mock.data';
import { notify } from '@/services/notify.service';
import { C, SHADOW } from '@/theme';

const PLANNING = [
  [['Maths', C.bleu, C.pInk], ['Physique', C.menthe, C.successInk], ['Data', C.violet, C.violetInk], ['Anglais', C.orange, C.warningInk], ['Réseaux', C.cyan, C.cyanInk]],
  [['Algo', C.violet, C.violetInk], ['Maths', C.bleu, C.pInk], ['Projet', C.rose, C.roseInk], ['Data', C.violet, C.violetInk], ['Sport', C.menthe, C.successInk]],
  [['Réseaux', C.cyan, C.cyanInk], ['Anglais', C.orange, C.warningInk], ['Libre', '#F3F4F8', C.text3], ['Physique', C.menthe, C.successInk], ['Projet', C.rose, C.roseInk]]
];

function BarAction({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.barItem}>
      <Icon name={icon} size={22} color={C.pInk} />
      <AppText variant="tab" center>{label}</AppText>
    </Pressable>
  );
}

// Visionneuse de document (PDF ou image) avec la zone citée surlignée
export default function ViewerView() {
  const router = useRouter();
  const { id, page } = useLocalSearchParams<{ id: string; page?: string }>();
  const doc = DOCUMENTS.find((d) => String(d.id) === id) ?? DOCUMENTS[0];
  const isImage = doc.type === 'Image';
  const [zoom, setZoom] = useState(1);
  const [ocr, setOcr] = useState(true);
  const openActions = useDocumentActions();

  return (
    <Screen gap={14} footer={!isImage ? (
      <View style={styles.bar}>
        <BarAction icon="download-outline" label="Télécharger" onPress={() => notify('Document disponible hors ligne')} />
        <View style={styles.sep} />
        <BarAction icon="share-social-outline" label="Partager" onPress={() => Share.share({ message: `${doc.titre} · partagé depuis Mémo` })} />
        <View style={styles.sep} />
        <BarAction icon="bookmark-outline" label="Favoris" onPress={() => notify('Ajouté aux favoris')} />
        <View style={styles.sep} />
        <BarAction icon="chatbubble-ellipses-outline" label="Questionner" onPress={() => router.navigate({ pathname: '/chat', params: { q: `Résume le document ${doc.titre}` } })} />
      </View>
    ) : undefined}>
      <View style={styles.header}>
        <IconButton icon="chevron-back" onPress={() => router.back()} />
        <FileIcon type={doc.type} small />
        <View style={{ flex: 1 }}>
          <AppText variant="title" numberOfLines={1}>{doc.titre}</AppText>
          <AppText variant="caption" color={C.text2}>{doc.taille} • {doc.dateAjout}</AppText>
        </View>
        <IconButton icon="ellipsis-horizontal" onPress={() => openActions(doc)} />
      </View>

      <View style={styles.toolbar}>
        {isImage ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Switch value={ocr} onValueChange={setOcr} trackColor={{ false: '#DDE2EE', true: C.p500 }} thumbColor={C.white} />
            <AppText variant="captionM">Texte reconnu</AppText>
          </View>
        ) : (
          <View style={styles.pagePill}><AppText variant="captionM">{page ?? '1'} / {doc.pages ?? 24}</AppText></View>
        )}
        <View style={{ flex: 1 }} />
        <IconButton icon="remove-outline" size={40} onPress={() => setZoom(Math.max(1, zoom - 0.15))} />
        <IconButton icon="add-outline" size={40} onPress={() => setZoom(Math.min(1.6, zoom + 0.15))} />
        <IconButton icon="expand-outline" size={40} onPress={() => setZoom(1)} />
      </View>

      {isImage ? (
        <>
          <View style={[styles.imageFrame, { transform: [{ scale: zoom }] }]}>
            <View style={styles.planning}>
              <AppText variant="micro" color={C.text3}>EMPLOI DU TEMPS · SEMAINE 42</AppText>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {['Lun', 'Mar', 'Mer', 'Jeu', 'Ven'].map((d) => <AppText key={d} variant="label" color={C.text2} center style={{ flex: 1 }}>{d}</AppText>)}
              </View>
              {PLANNING.map((ligne, i) => (
                <View key={i} style={{ flexDirection: 'row', gap: 6 }}>
                  {ligne.map(([nom, bg, ink], j) => (
                    <View key={j} style={[styles.cell, { backgroundColor: bg }]}>
                      <AppText variant="tab" color={ink}>{nom}</AppText>
                    </View>
                  ))}
                </View>
              ))}
              {ocr ? <View style={styles.ocrZone}><View style={styles.ocrTag}><AppText variant="tab" color={C.white}>Texte reconnu</AppText></View></View> : null}
            </View>
          </View>
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Icon name="text-outline" size={18} color={C.pInk} />
              <AppText variant="micro" color={C.text3} style={{ flex: 1 }}>TEXTE RECONNU (OCR)</AppText>
              <StatusPill type="success" label="Confiance 96 %" />
            </View>
            <AppText variant="caption">{'Lundi 08:00 – 10:00 · Mathématiques · Salle B12\nMardi 08:00 – 10:00 · Algorithmique · Labo 2'}</AppText>
            <AppButton title="Copier le texte" type="secondary" small icon="copy-outline" full={false} onPress={() => notify('Texte copié')} />
          </Card>
          <AppButton title="Questionner cette image" icon="chatbubble-ellipses-outline" onPress={() => router.navigate({ pathname: '/chat', params: { q: 'Quel est mon emploi du temps du lundi ?' } })} />
        </>
      ) : (
        <>
          {page ? (
            <View style={styles.cited}>
              <Icon name="chatbox-ellipses-outline" size={16} color={C.pInk} />
              <AppText variant="label" color={C.pInk} style={{ flex: 1 }}>Passage cité dans « Qu’est-ce que le RAG ? » · référence [1]</AppText>
            </View>
          ) : null}
          <View style={[styles.page, { transform: [{ scale: zoom }] }]}>
            <Image source={IMAGES.waveTop} style={styles.pageWave} contentFit="contain" />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Image source={IMAGES.logo} style={{ width: 34, height: 26 }} contentFit="contain" />
              <AppText variant="title">Mémo</AppText>
            </View>
            <AppText variant="display">{'Guide\nd’études'}</AppText>
            <GradientBar width={90} />
            <AppText color={C.text2}>Réussir, apprendre, et aller plus loin.</AppText>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={[styles.num, { backgroundColor: C.p500 }]}><AppText variant="label" color={C.white}>1</AppText></View>
              <AppText variant="title">Introduction</AppText>
            </View>
            <View style={[styles.highlight, !page && { backgroundColor: 'transparent', paddingHorizontal: 0 }]}>
              {page ? <View style={styles.hlBar} /> : null}
              <AppText variant="caption" style={{ flex: 1 }}>Le RAG associe un moteur de recherche documentaire à un modèle de langage : les passages pertinents sont récupérés puis transmis au modèle.</AppText>
            </View>
            <View style={{ height: 1, backgroundColor: C.border }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={[styles.num, { backgroundColor: C.g3 }]}><AppText variant="label" color={C.white}>2</AppText></View>
              <AppText variant="title">Conseils clés</AppText>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1, gap: 6 }}>
                {['Organisez votre travail.', 'Utilisez les ressources disponibles.', 'Révisez régulièrement.'].map((t) => (
                  <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.p500 }} />
                    <AppText variant="caption">{t}</AppText>
                  </View>
                ))}
              </View>
              <Icon name="school-outline" size={54} color={C.p500} />
            </View>
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pagePill: { paddingVertical: 8, paddingHorizontal: 16, borderRadius: 100, backgroundColor: '#E9ECF7' },
  cited: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: C.p50 },
  page: { backgroundColor: C.white, borderRadius: 8, padding: 22, gap: 14, overflow: 'hidden', boxShadow: SHADOW.card },
  pageWave: { position: 'absolute', top: -10, right: -40, width: 230, height: 160, opacity: 0.55 },
  num: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  highlight: { flexDirection: 'row', gap: 10, padding: 10, borderRadius: 10, backgroundColor: C.p100 },
  hlBar: { width: 3, borderRadius: 2, backgroundColor: C.p500 },
  bar: { flexDirection: 'row', alignItems: 'center', height: 72, paddingHorizontal: 10, borderRadius: 24, backgroundColor: C.white, boxShadow: SHADOW.card },
  barItem: { flex: 1, alignItems: 'center', gap: 4 },
  sep: { width: 1, height: 32, backgroundColor: C.border },
  imageFrame: { padding: 10, borderRadius: 20, backgroundColor: '#E9ECF5' },
  planning: { backgroundColor: C.white, borderRadius: 16, padding: 14, gap: 6, boxShadow: SHADOW.card },
  cell: { flex: 1, height: 52, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  ocrZone: { position: 'absolute', left: 12, top: 66, width: 126, height: 66, borderRadius: 10, borderWidth: 2, borderColor: C.p500, borderStyle: 'dashed' },
  ocrTag: { position: 'absolute', top: -12, left: 8, paddingVertical: 2, paddingHorizontal: 8, borderRadius: 100, backgroundColor: C.p500 }
});
