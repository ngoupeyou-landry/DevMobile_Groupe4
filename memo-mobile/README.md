# Mémo – Application mobile

Projet ISI 4 – Développement Mobile / Architecture web avancée.
Mémo est un assistant académique basé sur le RAG : l'étudiant pose une question et l'application répond à partir des documents de l'école, en citant ses sources.

Application réalisée avec **Expo SDK 58**, **React Native**, **TypeScript** et **Expo Router**.

## 1. Installation

```bash
npm install
npx expo start
```

- Appuyer sur `a` pour lancer sur un émulateur Android, ou scanner le QR code avec **Expo Go** (version SDK 58).
- Pour tester la caméra et les modules natifs dans les meilleures conditions, on peut utiliser un build de développement :

```bash
eas build -p android --profile development
```

## 2. Structure du projet

```
memo-mobile/
├── app.json              Configuration Expo (nom, icône, splash, permissions)
├── eas.json              Profils de build EAS
├── assets/
│   ├── fonts/            Police Plus Jakarta Sans
│   └── images/           Logo, logo Google, vagues de fond
└── src/
    ├── app/              Routes (Expo Router) – uniquement les routes
    │   ├── _layout.tsx   Stack principal
    │   └── (tabs)/       Barre d'onglets : Accueil, Documents, Notifications, Profil
    ├── views/            Écrans (auth, chat, documents, profile)
    ├── components/       Composants réutilisables (boutons, cartes, champs, bulles…)
    ├── services/         API (axios), base locale (SQLite), réseau, synchronisation
    ├── models/           Types TypeScript
    └── theme/            Couleurs, polices, tailles
```

Organisation suivie :

- `src/app` contient seulement les routes, chaque fichier affiche une vue de `src/views`.
- Navigation : `Stack` pour les pages, `Tabs` pour la barre du bas, `Link` et `useRouter` pour se déplacer, `useLocalSearchParams` pour les paramètres (`/viewer/[id]`, `/details/[id]`, `/chat?id=…`).
- Les confirmations utilisent `Alert`, les menus d'actions utilisent `@expo/react-native-action-sheet`.

## 3. Mode hors ligne et synchronisation

- Les données sont enregistrées dans une base **SQLite** locale (`src/services/db.service.ts`).
- L'état du réseau est récupéré avec **expo-network** (`src/services/network.service.ts`).
- La synchronisation se fait automatiquement juste après la connexion (écran de vérification) :

```ts
if (!online) loadFromStorage();
else loadFromServer(); // puis sauvegarde dans SQLite
```

- Hors ligne, l'accueil affiche une bannière et les questions sont mises dans une file d'attente.

## 4. Connexion au backend

L'URL du backend se configure dans `src/services/api.service.ts` :

```ts
export const API_URL = ''; // ex : 'https://api.memo-ecole.cm'
```

Tant que `API_URL` est vide, l'application utilise les données de test de `src/services/mock.data.ts`.
La connexion Google se trouve dans `src/services/auth.service.ts`.

## 5. Déploiement sur le Play Store avec EAS

### Préparation (une seule fois)

```bash
npm install -g eas-cli
eas login
eas init            # lie le projet à votre compte Expo
```

### Build preview (APK à installer directement sur un téléphone)

```bash
eas build -p android --profile preview
```

### Build production (AAB pour le Play Store)

```bash
eas build -p android --profile production
```

### Build production en APK

```bash
eas build -p android --profile production-apk
```

### Envoi sur le Play Store (piste de test interne)

```bash
eas submit -p android --profile production
```

> Le premier envoi d'un AAB doit être fait manuellement dans la Google Play Console. Les suivants peuvent se faire avec `eas submit`.

### Numéro de version

Avant chaque nouvelle publication, augmenter dans `app.json` :

- `expo.version` (ex : `1.0.1`) – version visible par l'utilisateur ;
- `expo.android.versionCode` (ex : `2`) – doit toujours augmenter pour le Play Store.

## 6. Commandes utiles

| Commande | Rôle |
|---|---|
| `npx expo start` | Lancer le serveur de développement |
| `npm run typecheck` | Vérifier les types TypeScript |
| `npm run lint` | Vérifier le code |
| `npx expo install <paquet>` | Ajouter une dépendance compatible SDK 58 |
