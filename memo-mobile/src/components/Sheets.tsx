import { useState } from 'react';
import { Share, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useActionSheet } from '@expo/react-native-action-sheet';
import AppText from './AppText';
import BottomSheetModal from './BottomSheetModal';
import Icon from './Icon';
import { AppButton } from './Buttons';
import { TextArea } from './Inputs';
import { RadioList } from './Selection';
import { FileIcon, SpaceBadge, StatusPill } from './Status';
import type { DocumentItem, Reference } from '@/models';
import { apiService } from '@/services/api.service';
import { confirm, notify } from '@/services/notify.service';
import { C, FONT } from '@/theme';

// Fiche de référence : document, version, page et extrait cité
export function ReferenceSheet({ reference, onClose }: { reference: Reference | null; onClose: () => void }) {
  const router = useRouter();
  if (!reference) return null;
  return (
    <BottomSheetModal visible={!!reference} title={`Référence [${reference.numero}]`} onClose={onClose}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <FileIcon type="PDF" />
        <View style={{ flex: 1 }}>
          <AppText variant="title">{reference.document}</AppText>
          <AppText variant="caption" color={C.text2}>{reference.version} · Page {reference.page}</AppText>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <SpaceBadge espace="Étudiants" />
        <StatusPill type="success" label="Disponible hors ligne" />
      </View>
      <AppText variant="micro" color={C.text3}>EXTRAIT CITÉ</AppText>
      <View style={{ flexDirection: 'row', gap: 12, padding: 14, borderRadius: 14, backgroundColor: C.p50 }}>
        <View style={{ width: 3, borderRadius: 2, backgroundColor: C.p500 }} />
        <AppText style={{ flex: 1 }}>« {reference.extrait} »</AppText>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Icon name="chatbubble-outline" size={16} color={C.text3} />
        <AppText variant="label" color={C.text2}>Cité dans « Qu’est-ce que le RAG ? » · pertinence 94 %</AppText>
      </View>
      <AppButton title={`Ouvrir à la page ${reference.page}`} icon="document-text-outline" onPress={() => { onClose(); router.navigate({ pathname: '/viewer/[id]', params: { id: '1', page: String(reference.page) } }); }} />
      <AppButton title="Copier l’extrait" type="secondary" icon="copy-outline" onPress={() => { onClose(); notify('Extrait copié'); }} />
    </BottomSheetModal>
  );
}

const MOTIFS = ['Information incorrecte', 'Citation erronée ou hors sujet', 'Source inaccessible', 'Réponse incomplète', 'Autre'];

// Signaler une réponse incorrecte
export function ReportSheet({ visible, onClose, messageId = 0 }: { visible: boolean; onClose: () => void; messageId?: number }) {
  const [motif, setMotif] = useState(0);
  const [comment, setComment] = useState('');
  const send = async () => {
    await apiService.reportAnswer(messageId, MOTIFS[motif], comment);
    onClose();
    setComment('');
    notify('Signalement envoyé · merci pour votre retour');
  };
  return (
    <BottomSheetModal visible={visible} title="Signaler la réponse" onClose={onClose}>
      <AppText color={C.text2}>Votre retour aide à améliorer la fiabilité de Mémo. Que se passe-t-il ?</AppText>
      <RadioList options={MOTIFS} selected={motif} onChange={setMotif} />
      <TextArea value={comment} onChangeText={setComment} placeholder="Précisez le problème (facultatif)…" />
      <AppButton title="Envoyer le signalement" icon="flag-outline" onPress={send} />
    </BottomSheetModal>
  );
}

const sheetStyle = {
  textStyle: { fontFamily: FONT.medium, fontSize: 15, color: C.text },
  titleTextStyle: { fontFamily: FONT.semibold, fontSize: 17, color: C.text },
  messageTextStyle: { fontFamily: FONT.regular, fontSize: 13, color: C.text2 },
  containerStyle: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 8 },
  showSeparators: false
};

// Menu d'actions d'un document (ActionSheet)
export function useDocumentActions() {
  const { showActionSheetWithOptions } = useActionSheet();
  const router = useRouter();
  return (doc: DocumentItem) => {
    const options = ['Ouvrir', 'Détails', doc.horsLigne ? 'Retirer du hors ligne' : 'Rendre disponible hors ligne', 'Partager', 'Supprimer', 'Annuler'];
    const icons = ['document-text-outline', 'information-circle-outline', 'download-outline', 'share-social-outline', 'trash-outline', 'close'] as const;
    const destructiveButtonIndex = 4;
    const cancelButtonIndex = 5;
    showActionSheetWithOptions(
      {
        title: doc.titre,
        options,
        cancelButtonIndex,
        destructiveButtonIndex,
        destructiveColor: C.dangerInk,
        icons: icons.map((n, i) => <Icon key={n} name={n} size={22} color={i === destructiveButtonIndex ? C.dangerInk : C.text} />),
        ...sheetStyle
      },
      (selectedIndex?: number) => {
        switch (selectedIndex) {
          case 0:
            router.navigate({ pathname: '/viewer/[id]', params: { id: String(doc.id) } });
            break;
          case 1:
            router.navigate({ pathname: '/details/[id]', params: { id: String(doc.id) } });
            break;
          case 2:
            notify(doc.horsLigne ? 'Document retiré du hors ligne' : 'Document disponible hors ligne');
            break;
          case 3:
            Share.share({ message: `${doc.titre} · partagé depuis Mémo` });
            break;
          case destructiveButtonIndex:
            confirm('Supprimer ce document ?', 'Il ne sera plus utilisé pour les nouvelles réponses.', 'Supprimer', () => notify('Document supprimé'));
            break;
          case cancelButtonIndex:
        }
      }
    );
  };
}

// Choix de la source d'import (fichiers, galerie, appareil photo)
export function useImportActions(onPick: (source: 'fichiers' | 'galerie' | 'camera') => void) {
  const { showActionSheetWithOptions } = useActionSheet();
  return () => {
    const options = ['Fichiers (PDF)', 'Galerie (JPEG, PNG, HEIC)', 'Appareil photo', 'Annuler'];
    const icons = ['folder-outline', 'image-outline', 'camera-outline', 'close'] as const;
    showActionSheetWithOptions(
      {
        title: 'Importer un document',
        message: 'Le document sera analysé (OCR, indexation) puis ajouté à votre espace.',
        options,
        cancelButtonIndex: 3,
        icons: icons.map((n) => <Icon key={n} name={n} size={22} color={C.text} />),
        ...sheetStyle
      },
      (selectedIndex?: number) => {
        if (selectedIndex === 0) onPick('fichiers');
        if (selectedIndex === 1) onPick('galerie');
        if (selectedIndex === 2) onPick('camera');
      }
    );
  };
}
