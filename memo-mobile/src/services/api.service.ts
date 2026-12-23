// Communication avec le backend Mémo (API REST) via axios.
// Tant que API_URL est vide, les données de démonstration sont renvoyées.
import axios from 'axios';
import * as mock from './mock.data';

export const API_URL = '';

const api = axios.create({
  baseURL: API_URL,
  timeout: 15000
});

// Ajoute le jeton de session à chaque requête
let token: string | null = null;
export function setToken(value: string | null) {
  token = value;
}
api.interceptors.request.use((config) => {
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

async function get<T>(path: string, fallback: T): Promise<T> {
  if (!API_URL) return fallback;
  const res = await api.get<T>(path);
  return res.data;
}

export const apiService = {
  getDocuments: () => get('/documents', mock.DOCUMENTS),
  getConversations: () => get('/conversations', mock.CONVERSATIONS),
  getMessages: (conversationId: number) => get(`/conversations/${conversationId}/messages`, mock.MESSAGES),
  getNotifications: () => get('/notifications', mock.NOTIFICATIONS),
  getSaved: () => get('/answers/saved', mock.SAVED),
  getEspaces: () => get('/espaces', mock.ESPACES),

  async ask(question: string) {
    if (!API_URL) {
      const known = /rag|mémo|memo|cours|document|hors ligne/i.test(question);
      return known
        ? mock.MESSAGES[1]
        : { id: Date.now(), role: 'assistant' as const, texte: mock.INSUFFICIENT_ANSWER, heure: '', insuffisant: true };
    }
    const res = await api.post('/chat/ask', { question });
    return res.data;
  },

  async reportAnswer(messageId: number, motif: string, commentaire: string) {
    if (!API_URL) return true;
    await api.post(`/answers/${messageId}/report`, { motif, commentaire });
    return true;
  }
};
