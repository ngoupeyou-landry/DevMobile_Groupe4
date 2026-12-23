import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import AppText from '@/components/AppText';
import { Card, LastConversationCard, SuggestedQuestion } from '@/components/Cards';
import Icon from '@/components/Icon';
import { ChatInput, SearchBar } from '@/components/Inputs';
import { AppHeader, Screen, SectionLabel } from '@/components/Layout';
import { IconTile, OfflineBanner } from '@/components/Status';
import { authService } from '@/services/auth.service';
import { dbService } from '@/services/db.service';
import { SUGGESTIONS } from '@/services/mock.data';
import { useOnline } from '@/services/network.service';
import { notify } from '@/services/notify.service';
import { C } from '@/theme';

// Accueil : poser une question, reprendre la dernière conversation, questions suggérées.
// Sans connexion, la question est placée dans la file d'attente.
export default function HomeView() {
  const router = useRouter();
  const online = useOnline();
  const user = authService.getUser();
  const [question, setQuestion] = useState('');

  const ask = (q: string) => {
    const texte = q.trim();
    if (!texte) return;
    setQuestion('');
    router.navigate({ pathname: '/chat', params: { q: texte } });
  };

  const queueQuestion = async () => {
    const texte = question.trim();
    if (!texte) return;
    await dbService.save('queue', { id: Date.now(), question: texte, date: 'Posée à l’instant', espace: user.espace });
    setQuestion('');
    notify('Question ajoutée à la file d’attente');
  };

  return (
    <Screen tabs gap={22}>
      <AppHeader action="time-outline" onAction={() => router.navigate('/history')} />
      {!online ? <OfflineBanner /> : null}
      <View style={{ gap: 8 }}>
        <AppText variant="display">Bonjour {user.nom},</AppText>
        <AppText variant="lead" color={C.text2}>
          {online ? 'Posez une question à Mémo et trouvez rapidement ce que vous cherchez.' : 'Vos contenus téléchargés restent consultables. Vos questions partiront au retour du réseau.'}
        </AppText>
      </View>
      {online ? (
        <SearchBar placeholder="Tapez votre question…" value={question} onChangeText={setQuestion} onSubmit={() => ask(question)} withSend />
      ) : (
        <ChatInput value={question} onChangeText={setQuestion} onSend={queueQuestion} offline />
      )}
      {!online ? <SectionLabel>Disponible hors ligne</SectionLabel> : null}
      <LastConversationCard
        question="Qu’est-ce que le RAG ?"
        date="Aujourd’hui • 14:32"
        onPress={() => router.navigate({ pathname: '/chat', params: { id: '1' } })}
        onHistory={() => router.navigate('/history')}
      />
      {online ? (
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Icon name="sparkles" size={22} color={C.p500} />
            <AppText variant="h3">Questions suggérées</AppText>
          </View>
          {SUGGESTIONS.map((s) => (
            <SuggestedQuestion key={s.question} question={s.question} icon={s.icone} onPress={() => ask(s.question)} />
          ))}
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <Card row onPress={() => router.navigate('/downloads')}>
            <IconTile icon="download-outline" size={40} radius={12} iconSize={20} />
            <View style={{ flex: 1 }}>
              <AppText variant="title">Documents hors ligne</AppText>
              <AppText variant="caption" color={C.text2}>Consultables sans connexion</AppText>
            </View>
            <Icon name="chevron-forward" size={18} color={C.text3} />
          </Card>
          <Card row onPress={() => router.navigate('/queue')}>
            <IconTile icon="file-tray-outline" bg={C.orange} color={C.warningInk} size={40} radius={12} iconSize={20} />
            <View style={{ flex: 1 }}>
              <AppText variant="title">File d’attente</AppText>
              <AppText variant="caption" color={C.text2}>Questions à envoyer au retour du réseau</AppText>
            </View>
            <Icon name="chevron-forward" size={18} color={C.text3} />
          </Card>
        </View>
      )}
    </Screen>
  );
}
