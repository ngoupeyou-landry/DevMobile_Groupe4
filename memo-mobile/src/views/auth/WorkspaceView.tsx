import { useState } from 'react';
import { useRouter } from 'expo-router';
import { AppButton } from '@/components/Buttons';
import { BackHeader, PageTitle, Screen } from '@/components/Layout';
import { RadioCard } from '@/components/Selection';
import { Note } from '@/components/Status';
import { notify } from '@/services/notify.service';

const ESPACES = [
  { titre: 'Institut Universitaire Saint-Jean', sousTitre: 'Étudiant · Général, Cours, Étudiants' },
  { titre: 'Institut Universitaire Saint-Jean', sousTitre: 'Enseignant · Sciences Informatiques' },
  { titre: 'Lycée Bilingue de Douala', sousTitre: 'Parent · Documents partagés' }
];

// Choix de l'école et du rôle actif
export default function WorkspaceView() {
  const router = useRouter();
  const [selected, setSelected] = useState(0);

  const confirmChoice = () => {
    notify(`Espace actif : ${ESPACES[selected].sousTitre.split(' · ')[0]}`);
    if (router.canGoBack()) router.back();
    else router.replace('/home');
  };

  return (
    <Screen gap={18} footer={<AppButton title="Continuer" icon="arrow-forward" onPress={confirmChoice} />}>
      <BackHeader title="Espace de travail" />
      <PageTitle small title="Choisissez votre espace de travail" subtitle="Votre compte est rattaché à plusieurs écoles. Mémo répondra uniquement avec les documents de l’espace choisi." />
      {ESPACES.map((e, i) => (
        <RadioCard key={e.sousTitre} title={e.titre} subtitle={e.sousTitre} selected={i === selected} onPress={() => setSelected(i)} />
      ))}
      <Note>Vous pourrez changer d’espace à tout moment depuis votre profil.</Note>
    </Screen>
  );
}
