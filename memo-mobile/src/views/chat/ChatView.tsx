import { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Share, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import AppText from '@/components/AppText';
import { AssistantBubble, InsufficientBubble, TypingBubble, UserBubble } from '@/components/Chat';
import { ChatInput } from '@/components/Inputs';
import { BackHeader, Screen } from '@/components/Layout';
import { ReferenceSheet, ReportSheet } from '@/components/Sheets';
import { OfflineBanner } from '@/components/Status';
import type { Message, Reference } from '@/models';
import { apiService } from '@/services/api.service';
import { dbService } from '@/services/db.service';
import { MESSAGES } from '@/services/mock.data';
import { useOnline } from '@/services/network.service';
import { notify } from '@/services/notify.service';
import { C } from '@/theme';

const now = () => new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

// Conversation avec l'assistant : réponses sourcées, citations, actions
export default function ChatView() {
  const router = useRouter();
  const online = useOnline();
  const { q, id } = useLocalSearchParams<{ q?: string; id?: string }>();
  const [messages, setMessages] = useState<Message[]>(id ? MESSAGES : []);
  const [typing, setTyping] = useState(false);
  const [input, setInput] = useState('');
  const [reference, setReference] = useState<Reference | null>(null);
  const [report, setReport] = useState(false);
  const listRef = useRef<FlatList<Message>>(null);
  const title = messages.find((m) => m.role === 'user')?.texte ?? q ?? 'Nouvelle conversation';

  const send = async (texte: string) => {
    const question = texte.trim();
    if (!question) return;
    setInput('');
    if (!online) {
      await dbService.save('queue', { id: Date.now(), question, date: 'Posée à l’instant', espace: 'Étudiants' });
      notify('Hors ligne : question ajoutée à la file d’attente');
      return;
    }
    setMessages((m) => [...m, { id: Date.now(), role: 'user', texte: question, heure: now() }]);
    setTyping(true);
    const answer = await apiService.ask(question);
    setTimeout(() => {
      setTyping(false);
      setMessages((m) => [...m, { ...answer, id: Date.now() + 1, heure: now() }]);
    }, 1200);
  };

  useEffect(() => {
    if (q) send(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const copy = async (m: Message) => {
    await Clipboard.setStringAsync(m.texte);
    notify('Réponse copiée');
  };
  const save = async (m: Message) => {
    await dbService.save('saved', { id: m.id, titre: title, date: 'Enregistrée aujourd’hui', extrait: m.texte, references: m.references?.length ?? 0, sourceDisponible: true });
    notify('Réponse enregistrée · disponible hors ligne');
  };

  return (
    <Screen scroll={false} gap={12} contentStyle={{ paddingBottom: 0 }}>
      <BackHeader title={title} subtitle="Espace : Étudiants · réponses sourcées" />
      {!online ? <OfflineBanner message="Vous êtes hors ligne · vos questions seront envoyées plus tard" /> : null}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={8}>
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => String(m.id)}
          contentContainerStyle={{ gap: 16, paddingBottom: 16 }}
          showsVerticalScrollIndicator={false}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          ListHeaderComponent={
            <View style={{ alignItems: 'center' }}>
              <View style={{ paddingVertical: 4, paddingHorizontal: 12, borderRadius: 100, backgroundColor: C.segTrack }}>
                <AppText variant="label" color={C.text2}>Aujourd’hui</AppText>
              </View>
            </View>
          }
          ListFooterComponent={typing ? <TypingBubble /> : undefined}
          renderItem={({ item }) => {
            if (item.role === 'user') return <UserBubble text={item.texte} />;
            if (item.insuffisant) {
              return <InsufficientBubble message={item} onRephrase={() => setInput(title)} onSearch={() => router.navigate('/search')} />;
            }
            return (
              <AssistantBubble
                message={item}
                onReference={setReference}
                onCopy={() => copy(item)}
                onSave={() => save(item)}
                onShare={() => Share.share({ message: `${item.texte}\n\n— Réponse de Mémo` })}
                onReport={() => setReport(true)}
              />
            );
          }}
        />
        <View style={{ paddingBottom: 12 }}>
          <ChatInput value={input} onChangeText={setInput} onSend={() => send(input)} offline={!online} />
        </View>
      </KeyboardAvoidingView>
      <ReferenceSheet reference={reference} onClose={() => setReference(null)} />
      <ReportSheet visible={report} onClose={() => setReport(false)} />
    </Screen>
  );
}
