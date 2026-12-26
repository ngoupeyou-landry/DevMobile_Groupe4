# Contrat d'API — Application mobile Memo

Ce document décrit tout ce que l'application mobile (React Native) appelle sur le backend NestJS :
connexion, chat RAG, historique, preuves, quota, et synchronisation hors ligne.

La référence exacte des champs est la documentation Swagger, servie par l'API sur `GET /docs`
(onglets `auth`, `rag`, `sync`). Ce document explique **comment** enchaîner les appels.

---

## 1. Conventions

| Sujet | Règle |
|---|---|
| Format | JSON en UTF-8. Champs en `snake_case`, sauf les routes `/auth` (`camelCase`, historique) |
| Dates | Chaînes ISO 8601 en UTC (`2026-12-06T10:00:00.000Z`) |
| Identifiants | UUID |
| Authentification | En-tête `Authorization: Bearer <accessToken>` sur toutes les routes sauf `/auth/google`, `/auth/login`, `/auth/refresh` |
| Champs inconnus | Refusés (400) : n'envoyez que les champs documentés |
| Limite de débit | 30 requêtes par minute et par client par défaut ; `429` au-delà |

**Erreurs.** Format standard de NestJS :

```json
{ "statusCode": 404, "message": "Conversation introuvable", "error": "Not Found" }
```

`message` peut être une liste de textes pour une erreur de validation (400). Les messages sont en
français et peuvent être affichés tels quels.

| Code | Sens pour l'application |
|---|---|
| 400 | Requête invalide (champ manquant ou trop long) |
| 401 | Jeton absent ou expiré : rafraîchir (section 2), sinon renvoyer vers la connexion |
| 403 | Permission manquante (ex. pas `interroger`) : masquer la fonction |
| 404 | Introuvable, **ou** pas le droit de le voir (le serveur ne distingue pas, volontairement) |
| 429 | Trop de requêtes : réessayer plus tard |
| 503 | Service momentanément indisponible (modèle d'IA, recherche, stockage) : proposer de réessayer |

---

## 2. Connexion et session

Envoyez **toujours** l'en-tête `X-Client-Type: mobile` sur les routes `/auth` : le jeton de
rafraîchissement est alors renvoyé dans le corps (et non dans un cookie, réservé au portail web).

| Route | Corps | Réponse |
|---|---|---|
| `POST /auth/google` | `{ "idToken": "<jeton Google>" }` | `{ accessToken, refreshToken, expiresIn, utilisateur }` |
| `POST /auth/login` | `{ "email", "motDePasse" }` | idem |
| `POST /auth/refresh` | `{ "refreshToken" }` | idem, avec un **nouveau** `refreshToken` |
| `POST /auth/logout` | `{ "refreshToken" }` | `{ message }` |
| `GET /auth/me` | — | profil + `permissions`, `estAdminPlateforme`, `ecolesAdministrees` |

- `accessToken` vit 15 minutes (`expiresIn` en secondes). Rafraîchissez à l'expiration ou sur un `401`.
- Le `refreshToken` change à chaque rafraîchissement : **remplacez** l'ancien. Gardez-le dans un stockage
  sécurisé (Keychain / Keystore), jamais en clair.
- Les permissions utiles au mobile sont `interroger` (poser des questions, rechercher, télécharger
  pour le hors ligne) et `consulter_historique` (historique des conversations). Masquez les écrans
  correspondants si la permission manque.

---

## 3. Poser une question (chat)

### 3.1 En flux (à utiliser dans l'application)

`POST /rag/questions/flux`

```json
{ "question": "Quand ont lieu les épreuves de mathématiques ?", "conversation_id": "<facultatif>" }
```

- Sans `conversation_id`, une nouvelle conversation est créée.
- `question` : 3 à 1 000 caractères.
- Utilisez `fetch` avec lecture du corps en flux, ou une bibliothèque SSE qui accepte un `POST` et des
  en-têtes (pas `EventSource`, qui n'envoie pas l'en-tête `Authorization`).

La réponse est un flux `text/event-stream`. Chaque événement a la forme :

```
event: <type>
data: <JSON>

```

| Événement | Données | Que faire |
|---|---|---|
| `debut` | `{ conversation_id, message_id }` | Mémoriser l'identifiant de la conversation |
| `etape` | `{ etape: "recherche" \| "redaction" }` | Afficher « Recherche dans vos documents… » puis « Rédaction… » |
| `jeton` | `{ texte }` | Ajouter le texte à la bulle, au fil de l'eau |
| `fin` | un **message** complet (section 3.3) | **Remplacer** tout le texte reçu par `reponse`, afficher les citations |
| `erreur` | `{ message, message_id }` | Afficher `message` et proposer de réessayer |

Important : le texte de `fin` peut **différer** du texte reçu en `jeton`. Le serveur vérifie les
références après la rédaction et retire celles qui ne correspondent à aucune source. Seul `fin` fait
foi.

Si l'application ferme la connexion (écran quitté, réseau perdu), la rédaction est arrêtée côté
serveur. Le message passe à `interrompu` et le texte déjà reçu est conservé.

Les erreurs détectées **avant** l'ouverture du flux (conversation inconnue → 404, permission → 403)
arrivent comme des réponses HTTP normales, pas comme un événement `erreur`.

### 3.2 En une fois (tests, outils)

`POST /rag/questions` avec le même corps renvoie directement le message de la section 3.3
(`503` si le service est indisponible).

### 3.3 Le message

```json
{
  "id": "…",
  "conversation_id": "…",
  "question": "Quand ont lieu les épreuves de mathématiques ?",
  "reponse": "Les épreuves ont lieu le lundi 14 mars [1].",
  "statut": "termine",
  "incomplet": false,
  "modele": "gemini-…",
  "citations": [
    {
      "numero": 1,
      "passage_id": "…",
      "document_id": "…",
      "version_id": "…",
      "espace_id": "…",
      "titre_document": "Calendrier des examens",
      "numero_version": 2,
      "page": 3,
      "zone": { "x": 0.1, "y": 0.2, "largeur": 0.5, "hauteur": 0.1 },
      "extrait": "Les épreuves de mathématiques ont lieu…",
      "trouve_par": "sens_et_mots",
      "disponible": true
    }
  ],
  "documents_requis": [{ "document_id": "…", "version_id": "…" }],
  "avertissement": null,
  "erreur": null,
  "id_client": null,
  "duree_ms": 3120,
  "cree_a": "…",
  "termine_a": "…"
}
```

| `statut` | Signification | Affichage conseillé |
|---|---|---|
| `termine` | Réponse avec au moins une référence vérifiée | Réponse + citations |
| `sans_preuve` | Rien d'assez fiable dans les documents accessibles | Afficher `reponse` (formulation d'incertitude), sans citation |
| `refuse_quota` | Quota mensuel atteint (mode blocage) | Afficher `reponse`, qui explique le refus et la date de renouvellement |
| `interrompu` | Réponse coupée en route (`incomplet: true`) | Texte partiel, marqué incomplet |
| `erreur` | Échec du service | Afficher `erreur`, proposer de réessayer |
| `en_cours` | Réponse pas encore terminée (vu dans l'historique uniquement) | Indicateur d'attente |

- **Citations** : `[1]`, `[2]`… dans `reponse` renvoient au `numero` des citations. Rendez-les
  cliquables (section 5).
- `zone` : rectangle à surligner sur la page, en proportions de 0 à 1 de la page (peut être `null`).
- `disponible: false` : la source n'est plus accessible (droit retiré, document supprimé ou dépublié).
  `extrait` vaut alors `null` : affichez « source non disponible ». La réponse reste lisible.
- `avertissement` : message lié au quota (seuil approché, quota dépassé en mode alerte). Affichez-le
  discrètement sous la réponse.
- `documents_requis` : sert au hors ligne (section 7.4).

---

## 4. Historique (`consulter_historique`)

| Route | Rôle |
|---|---|
| `GET /rag/conversations?page=1&limit=10` | Liste, de la plus récente à la plus ancienne : `{ data: [{ id, titre, nb_messages, derniere_question, cree_a, mis_a_jour_a }], total, page, limit, totalPages }` |
| `GET /rag/conversations/:id` | Une conversation et tous ses messages (format 3.3) |
| `PATCH /rag/conversations/:id` | Renommer : `{ "titre": "…" }` → 204 |
| `DELETE /rag/conversations/:id` | Supprimer de l'historique → 204 |

Chacun ne voit que **ses** conversations. La disponibilité des citations est recalculée à chaque
lecture.

Pour garder l'historique **sur l'appareil**, utilisez plutôt la synchronisation (section 7.3).

---

## 5. Ouvrir la preuve d'une citation

`GET /rag/citations/:passage_id`

```json
{
  "passage_id": "…",
  "disponible": true,
  "raison": null,
  "document_id": "…",
  "version_id": "…",
  "titre_document": "Calendrier des examens",
  "numero_version": 2,
  "version_courante": false,
  "nom_fichier": "calendrier.pdf",
  "type_mime": "application/pdf",
  "page": 3,
  "zone": { "x": 0.1, "y": 0.2, "largeur": 0.5, "hauteur": 0.1 },
  "extrait": "…",
  "url": "https://…",
  "expire_dans": 300
}
```

- Ouvrez le fichier à `page` et surlignez `zone`.
- `url` est valable **5 minutes** : demandez-la au moment d'ouvrir, ne la stockez pas.
- `version_courante: false` : la réponse s'appuie sur une version plus ancienne que la dernière.
  Affichez « Version utilisée pour cette réponse : v2 ». C'est voulu : on montre la version citée.
- `disponible: false` (`raison` : `acces_retire`, `document_supprime`, `document_non_publie`) :
  pas d'URL ni d'extrait. Affichez « source non disponible ».
- **Hors ligne** : si le document (`document_id` et la même `version_id`) est sur l'appareil, ouvrez
  le fichier local à la même page, sans appeler cette route.

---

## 6. Recherche directe, quota et signalements

### 6.1 Recherche directe (sans rédaction)

`POST /rag/recherche`

```json
{
  "question": "épreuves de mathématiques",
  "limite": 8,
  "espace_ids": ["…"],
  "tags": ["examens"],
  "auteur": "Direction",
  "date_min": "2026-01-01",
  "date_max": "2026-12-31"
}
```

Seul `question` est obligatoire. Les filtres ne font que **réduire** la recherche aux espaces
accessibles. La réponse contient des passages (document, version, page, zone, extrait). Une recherche
ne compte pas dans le quota.

### 6.2 Mon quota

`GET /rag/quota/moi`

```json
{
  "periode": "2026-12",
  "exempte": false,
  "illimite": false,
  "mode": "blocage",
  "seuil_alerte_pct": 80,
  "questions_utilisees": 12,
  "part": 20,
  "restantes": 8,
  "reinitialisation": "2027-01-01"
}
```

- `exempte: true` : administrateur, ni limité ni compté.
- `illimite: true` : aucun quota défini pour l'école.
- Une question compte seulement si le modèle a rédigé une réponse. Une question sans source
  pertinente ne compte pas, et une question en échec est rendue.

### 6.3 Signaler une réponse

Sous chaque réponse, proposez « Signaler » (réponse fausse ou inadaptée).

`POST /signalements`

```json
{ "message_id": "…", "motif": "reponse_fausse", "commentaire": "La date est celle de l’an dernier" }
```

| `motif` | Libellé conseillé |
|---|---|
| `reponse_fausse` | La réponse est fausse |
| `source_incorrecte` | La source ne dit pas cela |
| `reponse_incomplete` | Il manque quelque chose |
| `document_perime` | Le document n’est plus à jour |
| `inadaptee` | Contenu inadapté |
| `autre` | Autre (préciser en commentaire) |

- `commentaire` est facultatif (1 000 caractères au plus).
- Seules les réponses `termine`, `sans_preuve` et `interrompu` peuvent être signalées (`400` sinon).
- Une réponse ne se signale qu’**une fois** par personne : `409` ensuite. Affichez alors « déjà signalée ».
- `404` : la réponse n’existe pas, ou n’est pas à vous.

Réponse `201` : `{ id, message_id, conversation_id, motif, commentaire, statut, cree_a, traite_a }`.

`GET /signalements/moi?page=1&limit=20` : mes signalements et leur `statut` (`nouveau`, `en_cours`,
`traite`, `rejete`), pour un écran « Mes signalements ». La note interne des administrateurs n’est
pas transmise.

---

## 7. Hors ligne et synchronisation

Le serveur ne garde **aucun état par appareil**. Pour les fichiers, l'appareil envoie son
inventaire. Pour l'historique, il envoie un curseur. Un appel répété ou interrompu ne casse donc
rien.

Toutes les routes `/sync` exigent `interroger`, sauf `/sync/conversations` qui exige
`consulter_historique`.

### 7.1 Choisir les espaces à télécharger

`GET /sync/espaces`

```json
[
  {
    "id": "…",
    "nom": "3e A",
    "ecole_id": "…",
    "ecole_nom": "Lycée…",
    "parent_id": "…",
    "origine": "directe",
    "nb_documents": 14,
    "taille_octets": 23456789
  }
]
```

Affichez la taille avant le téléchargement. Mémorisez sur l'appareil les espaces choisis.

### 7.2 Synchroniser les fichiers

`POST /sync/documents`

```json
{
  "espace_ids": ["<espaces choisis>"],
  "documents_locaux": [{ "document_id": "…", "version_id": "…" }],
  "curseur": "<curseur précédent, facultatif>"
}
```

Réponse :

```json
{
  "curseur": "2026-12-06T10:00:00.000Z",
  "espaces_synchronises": ["…"],
  "espaces_retires": ["…"],
  "a_telecharger": [ { "document_id": "…", "version_id": "…", "titre": "…", "taille_octets": 12345,
                       "empreinte_sha256": "…", "type_mime": "application/pdf", "raison": "nouveau", "…": "…" } ],
  "a_mettre_a_jour": [ { "document_id": "…", "titre": "…", "…": "…" } ],
  "a_supprimer": [ { "document_id": "…", "raison": "acces_retire" } ],
  "taille_a_telecharger": 12345
}
```

| Liste | Action de l'appareil |
|---|---|
| `a_telecharger` | Télécharger le fichier (7.2.1), puis ses passages (7.2.2). `raison` : `nouveau` ou `nouvelle_version` (remplacer l'ancien fichier) |
| `a_mettre_a_jour` | Même fichier ; mettre à jour titre, tags, auteur, etc. |
| `a_supprimer` | **Effacer** le fichier et ses passages. Obligatoire : le droit a pu être retiré (`acces_retire`), ou le document `supprime`, `depublie`, `espace_non_selectionne` ou `indisponible` |
| `espaces_retires` | Espaces demandés mais plus accessibles : les retirer du choix de la personne |

Conservez `curseur` et renvoyez-le à la synchronisation suivante. Il ne sert qu'à détecter les
métadonnées modifiées : l'inventaire suffit pour le reste. Synchronisez à chaque retour du réseau
et à l'ouverture de l'application.

#### 7.2.1 Télécharger les fichiers

`POST /sync/documents/telechargements` avec `{ "version_ids": ["…"] }`, **20 au plus** par appel.

```json
[
  { "version_id": "…", "url": "https://…", "expire_dans": 300, "refus": null },
  { "version_id": "…", "url": null, "expire_dans": null, "refus": "acces_retire" }
]
```

- Les URL vivent 5 minutes : demandez-les par petits lots, juste avant de télécharger.
- Vérifiez le fichier reçu avec `empreinte_sha256`.
- `refus` (`introuvable`, `acces_retire`, `supprime`, `depublie`) : ne pas télécharger ; la prochaine
  synchronisation demandera de l'effacer.

#### 7.2.2 Texte pour la recherche hors ligne

`GET /sync/versions/:version_id/passages`

```json
{
  "document_id": "…",
  "version_id": "…",
  "passages": [ { "id": "…", "page": 3, "position": 12, "zone": { "…": "…" }, "contenu": "…", "langue": "fr" } ]
}
```

Indexez `contenu` dans SQLite (FTS5 conseillé) pour la recherche locale. `page` et `zone` permettent
d'ouvrir le fichier local au bon endroit. `404` : document plus disponible, effacez-le.

La recherche hors ligne se fait **entièrement sur l'appareil**. Elle ne rédige pas de réponse : elle
montre des passages.

### 7.3 Synchroniser l'historique

`GET /sync/conversations?curseur=<curseur précédent>` (sans curseur : tout l'historique)

```json
{
  "curseur": "2026-12-06T10:00:00.000Z",
  "encore": false,
  "conversations": [ { "id": "…", "titre": "…", "cree_a": "…", "mis_a_jour_a": "…", "supprimee": false } ],
  "messages": [ { "…": "format 3.3" } ]
}
```

- Fusionnez par `id` : une conversation ou un message déjà présent est **remplacé**. Les doublons
  sont normaux et sans effet.
- `supprimee: true` : effacer la conversation et ses messages de l'appareil.
- `encore: true` : rappelez **tout de suite** avec le nouveau `curseur`, jusqu'à `encore: false`.
- La disponibilité des citations est celle du moment de la synchronisation.

### 7.4 Une réponse est-elle lisible hors ligne ?

Pour chaque message, `documents_requis` liste les documents **et versions** dont dépendent ses
références. Présentez la réponse comme « disponible hors ligne » **seulement si tous** sont sur
l'appareil, avec la même `version_id`. Sinon, affichez le texte avec la mention « sources à
télécharger ».

### 7.5 Questions posées hors ligne

Sans réseau, mettez la question **en file** sur l'appareil avec :

- un `id_client` : un UUID généré par l'application, **gardé** jusqu'à la fin du traitement ;
- la date de saisie `pose_a` ;
- le `conversation_id` éventuel. Pour une conversation **commencée hors ligne**, générez vous-même
  son UUID et utilisez-le pour toutes ses questions : le serveur la crée avec cet identifiant.

Au retour du réseau : `POST /sync/questions`, **5 questions au plus** par appel, dans l'ordre de saisie.

```json
{
  "questions": [
    {
      "id_client": "…",
      "question": "Quand a lieu le conseil de classe ?",
      "conversation_id": "…",
      "pose_a": "2026-12-06T08:00:00.000Z"
    }
  ]
}
```

Réponse :

```json
{
  "resultats": [
    { "id_client": "…", "statut_traitement": "traitee", "message": { "…": "format 3.3" }, "erreur": null }
  ]
}
```

| `statut_traitement` | Action de l'appareil |
|---|---|
| `traitee` | Retirer de la file ; afficher `message`. **Si `message.statut` vaut `refuse_quota`**, prévenir la personne par une notification : la question n'est pas perdue, elle est refusée avec un motif |
| `deja_traitee` | Déjà reçue lors d'un envoi précédent (réseau coupé pendant la réponse) : retirer de la file, afficher `message`. Rien n'est recompté |
| `a_reessayer` | Service indisponible : **garder** en file et renvoyer plus tard. Les questions suivantes du lot ne sont pas tentées |
| `rejetee` | Conversation inconnue ou supprimée : retirer de la file et prévenir la personne |

- Le **quota est compté au moment de l'envoi**, pas au moment de la saisie. Les droits appliqués
  sont aussi ceux du moment de l'envoi.
- Renvoyer la même file est **sans risque** : grâce à `id_client`, une question n'est jamais traitée
  ni comptée deux fois.
- Une question en `a_reessayer` laisse une trace `erreur` dans l'historique. Le renvoi crée un
  nouveau message.

### 7.6 Ordre conseillé au retour du réseau

1. Rafraîchir le jeton si besoin (`POST /auth/refresh`).
2. `POST /sync/questions` (par lots de 5) : vider la file.
3. `GET /sync/conversations?curseur=…` jusqu'à `encore: false`.
4. `POST /sync/documents` avec l'inventaire, puis effacer, télécharger et mettre à jour.

---

## 8. Récapitulatif des routes

| Méthode et route | Permission | Section |
|---|---|---|
| `POST /auth/google`, `/auth/login`, `/auth/refresh` | aucune | 2 |
| `POST /auth/logout`, `GET /auth/me` | connecté | 2 |
| `POST /rag/questions/flux` | `interroger` | 3.1 |
| `POST /rag/questions` | `interroger` | 3.2 |
| `GET /rag/conversations`, `GET/PATCH/DELETE /rag/conversations/:id` | `consulter_historique` | 4 |
| `GET /rag/citations/:passage_id` | connecté (droits revérifiés) | 5 |
| `POST /rag/recherche` | `interroger` | 6.1 |
| `GET /rag/quota/moi` | `interroger` | 6.2 |
| `POST /signalements`, `GET /signalements/moi` | connecté (la réponse doit être à soi) | 6.3 |
| `GET /sync/espaces` | `interroger` | 7.1 |
| `POST /sync/documents` | `interroger` | 7.2 |
| `POST /sync/documents/telechargements` | `interroger` | 7.2.1 |
| `GET /sync/versions/:version_id/passages` | `interroger` | 7.2.2 |
| `GET /sync/conversations` | `consulter_historique` | 7.3 |
| `POST /sync/questions` | `interroger` | 7.5 |
