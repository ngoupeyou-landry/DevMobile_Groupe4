// Données de démonstration utilisées tant que le backend n'est pas connecté.
import type {
  Conversation, DocumentItem, Espace, Message, NotificationItem, QueuedQuestion, SavedAnswer, User
} from '@/models';

export const USER: User = {
  nom: 'Jean Dupont',
  email: 'jean.dupont@ecole.cm',
  telephone: '+237 6 12 34 56 78',
  role: 'Étudiant',
  espace: 'Général',
  ecole: 'Institut Universitaire Saint-Jean'
};

export const DOCUMENTS: DocumentItem[] = [
  { id: 1, titre: 'Guide des études.pdf', type: 'PDF', taille: '2,4 Mo', dateAjout: '12 oct. 2026', espace: 'Étudiants', statut: 'disponible', horsLigne: true, pages: 24, auteur: 'Service de la scolarité', version: 'v2' },
  { id: 2, titre: 'Planning_scolaire.jpg', type: 'Image', taille: '1,1 Mo', dateAjout: '10 oct. 2026', espace: 'Général', statut: 'disponible', horsLigne: false },
  { id: 3, titre: 'Règlement intérieur.pdf', type: 'PDF', taille: '856 Ko', dateAjout: '08 oct. 2026', espace: 'Administration', statut: 'disponible', horsLigne: true, pages: 12, auteur: 'Direction', version: 'v1' },
  { id: 4, titre: 'Cours_Physique.pdf', type: 'Doc', taille: '3,2 Mo', dateAjout: '05 oct. 2026', espace: 'Cours', statut: 'disponible', horsLigne: true, pages: 40, auteur: 'Dr. Mbarga', version: 'v1' },
  { id: 5, titre: 'TP_Réseaux.pdf', type: 'PDF', taille: '4,8 Mo', dateAjout: 'Aujourd’hui', espace: 'Cours', statut: 'traitement', horsLigne: false, progression: 70 }
];

export const CONVERSATIONS: Conversation[] = [
  { id: 1, titre: 'Qu’est-ce que le RAG ?', apercu: 'Le RAG (Retrieval-Augmented Generation)…', date: 'Aujourd’hui • 14:32', couleur: 'bleu' },
  { id: 2, titre: 'Explique-moi le cours de data…', apercu: 'Voici un résumé détaillé du cours de data…', date: 'Hier • 16:20', couleur: 'violet' },
  { id: 3, titre: 'Comment fonctionne Mémo ?', apercu: 'Mémo est une application intelligente…', date: '10 oct. 2026 • 15:45', couleur: 'rose' },
  { id: 4, titre: 'Où trouver les documents ?', apercu: 'Vous pouvez trouver vos documents dans…', date: '08 oct. 2026 • 11:12', couleur: 'cyan' },
  { id: 5, titre: 'Quelles sont les ressources ?', apercu: 'Voici les principales ressources disponibles…', date: '05 oct. 2026 • 09:50', couleur: 'violet' }
];

export const MESSAGES: Message[] = [
  { id: 1, role: 'user', texte: 'Qu’est-ce que le RAG ?', heure: '14:32' },
  {
    id: 2, role: 'assistant', heure: '14:32',
    texte: 'Le RAG (Retrieval-Augmented Generation) combine une recherche dans vos documents et la génération de texte [1]. Mémo retrouve d’abord les passages pertinents, puis rédige une réponse fondée uniquement sur ces sources [2].',
    references: [
      { numero: 1, document: 'Guide des études.pdf', page: 4, version: 'Version 2', extrait: 'Le RAG associe un moteur de recherche documentaire à un modèle de langage : les passages les plus pertinents sont d’abord récupérés, puis transmis au modèle pour rédiger une réponse vérifiable.' },
      { numero: 2, document: 'Cours_Data.pdf', page: 12, version: 'Version 1', extrait: 'La réponse générée ne doit s’appuyer que sur les passages retrouvés, afin de rester vérifiable par l’utilisateur.' }
    ]
  }
];

export const INSUFFICIENT_ANSWER =
  'Je n’ai pas trouvé de preuve suffisante dans vos documents pour répondre à cette question. Je préfère ne pas inventer de réponse.';

export const NOTIFICATIONS: NotificationItem[] = [
  { id: 1, type: 'role', titre: 'Changement de rôle', message: 'Votre rôle a été mis à jour : Enseignant', date: 'Aujourd’hui • 09:24', nonLu: true },
  { id: 2, type: 'nouveauRole', titre: 'Nouveau rôle ajouté', message: 'On vous a attribué le rôle Parent', date: 'Hier • 16:30', nonLu: true },
  { id: 3, type: 'espace', titre: 'Nouvel espace assigné', message: 'Vous avez été ajouté à l’espace « Sciences Informatiques »', date: 'Hier • 14:12', nonLu: false },
  { id: 4, type: 'document', titre: 'Nouveau document', message: 'Un nouveau document a été ajouté : Guide d’utilisation Mémo.pdf', date: '10 oct. 2026 • 18:45', nonLu: false },
  { id: 5, type: 'systeme', titre: 'Mise à jour système', message: 'Une nouvelle version de l’application est disponible (v1.2.0).', date: '10 oct. 2026 • 10:20', nonLu: false },
  { id: 6, type: 'acces', titre: 'Accès accordé', message: 'Vous avez désormais accès à l’espace « Bibliothèque ».', date: '09 oct. 2026 • 17:33', nonLu: false }
];

export const SAVED: SavedAnswer[] = [
  { id: 1, titre: 'Qu’est-ce que le RAG ?', date: 'Enregistrée le 12 oct. 2026', extrait: 'Le RAG combine une recherche dans vos documents et la génération de texte…', references: 2, sourceDisponible: true },
  { id: 2, titre: 'Dates des examens de janvier', date: 'Enregistrée le 10 oct. 2026', extrait: 'Les examens du premier semestre se dérouleront du 12 au 23 janvier 2027…', references: 3, sourceDisponible: true },
  { id: 3, titre: 'Procédure de stage', date: 'Enregistrée le 02 oct. 2026', extrait: 'La convention de stage doit être signée par les trois parties avant le début…', references: 1, sourceDisponible: false }
];

export const QUEUE: QueuedQuestion[] = [
  { id: 1, question: 'Quelles sont les dates des examens de janvier ?', date: 'Posée aujourd’hui à 10:42', espace: 'Étudiants' },
  { id: 2, question: 'Résume le chapitre 3 du cours de physique', date: 'Posée aujourd’hui à 10:47', espace: 'Cours' }
];

export const ESPACES: Espace[] = [
  { id: 1, nom: 'Étudiants', documents: 12, taille: '≈ 420 Mo', horsLigne: true },
  { id: 2, nom: 'Général', documents: 8, taille: '≈ 510 Mo', horsLigne: true },
  { id: 3, nom: 'Cours', documents: 15, taille: '≈ 270 Mo', horsLigne: true },
  { id: 4, nom: 'Administration', documents: 5, taille: '≈ 90 Mo', horsLigne: false },
  { id: 5, nom: 'Sciences Informatiques', documents: 21, taille: '≈ 640 Mo', horsLigne: false },
  { id: 6, nom: 'Bibliothèque', documents: 34, taille: '≈ 1,1 Go', horsLigne: false }
];

export const SUGGESTIONS = [
  { question: 'Comment fonctionne Mémo ?', icone: 'document-text-outline' },
  { question: 'Où trouver les cours de mon école ?', icone: 'school-outline' },
  { question: 'Explique-moi le RAG simplement', icone: 'book-outline' },
  { question: 'Puis-je utiliser Mémo hors ligne ?', icone: 'help-circle-outline' }
] as const;
