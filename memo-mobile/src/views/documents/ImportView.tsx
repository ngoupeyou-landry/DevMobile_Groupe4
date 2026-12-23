import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import AppText from '@/components/AppText';
import { AppButton } from '@/components/Buttons';
import { Card, Divider } from '@/components/Cards';
import { BackHeader, Screen } from '@/components/Layout';
import { FileIcon, Note, ProcessingStepper, ProgressBar, StatusPill } from '@/components/Status';
import { notify } from '@/services/notify.service';
import { C } from '@/theme';

// Suivi de l'import : OCR, segmentation, indexation
export default function ImportView() {
  const router = useRouter();
  const { name = 'TP_Réseaux.pdf' } = useLocalSearchParams<{ name?: string }>();
  const [step, setStep] = useState(1);
  const isImage = /\.(jpe?g|png|heic)$/i.test(name);

  useEffect(() => {
    if (step >= 5) {
      notify('Document disponible pour Mémo');
      return;
    }
    const t = setTimeout(() => setStep((s) => s + 1), 1500);
    return () => clearTimeout(t);
  }, [step]);

  const percent = Math.min(100, step * 20);

  return (
    <Screen gap={16} footer={<AppButton title="Retour à mes documents" type="secondary" onPress={() => router.navigate('/documents')} />}>
      <BackHeader title={step >= 5 ? 'Import terminé' : 'Import en cours'} subtitle="Espace : Cours" />
      <Card style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <FileIcon type={isImage ? 'Image' : 'PDF'} />
          <View style={{ flex: 1 }}>
            <AppText variant="title" numberOfLines={1}>{name}</AppText>
            <AppText variant="caption" color={C.text2}>Espace : Cours</AppText>
          </View>
          <AppText variant="captionM" color={C.pInk}>{percent} %</AppText>
        </View>
        <ProgressBar value={percent} />
        {step >= 5 ? <StatusPill type="success" label="Disponible pour vos questions" /> : null}
        <Divider />
        <ProcessingStepper step={step} />
      </Card>
      <Note>Vous pouvez quitter cet écran : une notification vous préviendra quand le document sera disponible.</Note>
    </Screen>
  );
}
