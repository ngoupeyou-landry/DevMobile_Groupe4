import { useState } from 'react';
import { FlatList, Pressable, Switch, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import AppText from '@/components/AppText';
import BottomSheetModal from '@/components/BottomSheetModal';
import { AppButton, Fab, IconButton } from '@/components/Buttons';
import { DocumentCard } from '@/components/Cards';
import Icon from '@/components/Icon';
import { SearchBar } from '@/components/Inputs';
import { AppHeader, PageTitle, Screen, SectionLabel } from '@/components/Layout';
import { useDocumentActions, useImportActions } from '@/components/Sheets';
import { FilterChips, MultiChips, RadioList } from '@/components/Selection';
import { IconTile } from '@/components/Status';
import type { DocumentItem } from '@/models';
import { DOCUMENTS } from '@/services/mock.data';
import { useOnline } from '@/services/network.service';
import { useCollection } from '@/services/sync.service';
import { C, MARGIN, SHADOW, TAB_SPACE } from '@/theme';

const TYPES = [
  { label: 'Tous' }, { label: 'PDF', icon: 'document-text-outline' as const }, { label: 'Images', icon: 'image-outline' as const },
  { label: 'Cours', icon: 'school-outline' as const }, { label: 'Autres', icon: 'folder-outline' as const }
];

// Liste des documents de l'utilisateur
export default function DocumentsView() {
  const router = useRouter();
  const { items } = useCollection<DocumentItem>('documents', DOCUMENTS);
  const [type, setType] = useState(0);
  const [filters, setFilters] = useState(false);
  const [date, setDate] = useState(0);
  const [offlineOnly, setOfflineOnly] = useState(false);
  const openActions = useDocumentActions();
  const online = useOnline();

  const openImport = useImportActions(async (source) => {
    if (source === 'camera') return router.navigate('/scan');
    if (source === 'fichiers') {
      const res = await DocumentPicker.getDocumentAsync({ type: 'application/pdf' });
      if (!res.canceled) router.navigate({ pathname: '/import', params: { name: res.assets[0].name } });
    } else {
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
      if (!res.canceled) router.navigate({ pathname: '/import', params: { name: res.assets[0].fileName ?? 'Image importée.jpg' } });
    }
  });

  const docs = items.filter((d) => {
    if (offlineOnly && !d.horsLigne) return false;
    if (type === 1) return d.type === 'PDF';
    if (type === 2) return d.type === 'Image';
    if (type === 3) return d.espace === 'Cours';
    if (type === 4) return d.espace !== 'Cours' && d.type === 'Doc';
    return true;
  });

  const open = (d: DocumentItem) => {
    if (!online && !d.horsLigne) router.navigate('/unavailable');
    else if (d.statut === 'traitement') router.navigate({ pathname: '/import', params: { name: d.titre } });
    else router.navigate({ pathname: '/viewer/[id]', params: { id: String(d.id) } });
  };

  return (
    <Screen tabs scroll={false} contentStyle={{ paddingHorizontal: 0, paddingBottom: 0 }}>
      <FlatList
        data={docs}
        keyExtractor={(d) => String(d.id)}
        contentContainerStyle={{ paddingHorizontal: MARGIN, paddingBottom: TAB_SPACE + 20, gap: 12 }}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={{ gap: 18, marginBottom: 6 }}>
            <AppHeader
              right={
                <Pressable onPress={() => router.navigate('/downloads')} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, paddingLeft: 6, paddingRight: 16, borderRadius: 100, backgroundColor: C.white, borderWidth: 1, borderColor: C.border, boxShadow: SHADOW.card }}>
                  <IconTile icon="download-outline" size={36} iconSize={18} />
                  <AppText variant="label">{'Mes\nTéléchargements'}</AppText>
                </Pressable>
              }
            />
            <PageTitle title="Mes Documents" subtitle="Retrouvez et interrogez vos documents à tout moment." />
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <SearchBar placeholder="Rechercher un document…" onPress={() => router.navigate('/search')} />
              </View>
              <IconButton icon="options-outline" onPress={() => setFilters(true)} />
            </View>
            <FilterChips chips={TYPES} selected={type} onChange={setType} />
          </View>
        }
        ListEmptyComponent={<AppText color={C.text2} center>Aucun document pour ce filtre.</AppText>}
        renderItem={({ item }) => <DocumentCard doc={item} onPress={() => open(item)} onMenu={() => openActions(item)} />}
      />
      <Fab onPress={openImport} />

      <BottomSheetModal visible={filters} title="Filtrer les documents" onClose={() => setFilters(false)}>
        <SectionLabel>Type</SectionLabel>
        <MultiChips labels={['Tous', 'PDF', 'Images', 'Scans']} initial={[0]} />
        <SectionLabel>Espace</SectionLabel>
        <MultiChips labels={['Étudiants', 'Général', 'Cours', 'Administration']} initial={[0, 2]} />
        <SectionLabel>Date d’ajout</SectionLabel>
        <RadioList options={['Toutes les dates', '7 derniers jours', '30 derniers jours']} selected={date} onChange={setDate} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: C.border }}>
          <Icon name="download-outline" size={20} color={C.pInk} />
          <AppText variant="bodyM" style={{ flex: 1 }}>Uniquement hors ligne</AppText>
          <Switch value={offlineOnly} onValueChange={setOfflineOnly} trackColor={{ false: '#DDE2EE', true: C.p500 }} thumbColor={C.white} />
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <AppButton title="Réinitialiser" type="secondary" style={{ flex: 1 }} onPress={() => { setOfflineOnly(false); setDate(0); setType(0); }} />
          <AppButton title="Appliquer" style={{ flex: 1 }} onPress={() => setFilters(false)} />
        </View>
      </BottomSheetModal>
    </Screen>
  );
}
