// Modèles de données de l'application Mémo

export type DocType = 'PDF' | 'Image' | 'Doc';
export type DocStatus = 'disponible' | 'traitement' | 'erreur';

export interface DocumentItem {
  id: number;
  titre: string;
  type: DocType;
  taille: string;
  dateAjout: string;
  espace: string;
  statut: DocStatus;
  horsLigne: boolean;
  pages?: number;
  auteur?: string;
  version?: string;
  progression?: number;
}

export interface Conversation {
  id: number;
  titre: string;
  apercu: string;
  date: string;
  couleur: 'bleu' | 'violet' | 'rose' | 'cyan';
}

export interface Reference {
  numero: number;
  document: string;
  page: number;
  version: string;
  extrait: string;
}

export interface Message {
  id: number;
  role: 'user' | 'assistant';
  texte: string;
  heure: string;
  references?: Reference[];
  insuffisant?: boolean;
}

export type NotifType = 'role' | 'nouveauRole' | 'espace' | 'document' | 'systeme' | 'acces';

export interface NotificationItem {
  id: number;
  type: NotifType;
  titre: string;
  message: string;
  date: string;
  nonLu: boolean;
}

export interface SavedAnswer {
  id: number;
  titre: string;
  date: string;
  extrait: string;
  references: number;
  sourceDisponible: boolean;
}

export interface QueuedQuestion {
  id: number;
  question: string;
  date: string;
  espace: string;
}

export interface Espace {
  id: number;
  nom: string;
  documents: number;
  taille: string;
  horsLigne: boolean;
}

export interface User {
  nom: string;
  email: string;
  telephone: string;
  role: string;
  espace: string;
  ecole: string;
}
