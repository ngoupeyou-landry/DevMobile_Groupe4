# Initialisation de l'authentification : API NestJS

Ce README est destiné à un agent de développement. Il décrit comment mettre en place le module
d'authentification de l'API (connexion Google et connexion email + mot de passe), étape par étape, avec les
critères de validation.

**Périmètre : l'authentification uniquement** (vérifier qui est l'utilisateur et lui délivrer des jetons).
L'autorisation (qui a le droit de faire quoi) appartient aux modules Rôles et Affectations et n'est pas traitée ici.

---

## 0. Contexte et prérequis

- L'API est un monolithe modulaire NestJS 11, initialisé selon `Initialisation_API_NestJS.md` (TypeORM,
  PostgreSQL via Supabase, `@nestjs/config` avec schéma Joi, `@nestjs/event-emitter`, `@nestjs/schedule`,
  Pino).
- Une entité `Utilisateur` et une entité `Ecole` existent ou doivent être créées au minimum (section 3).
- Chaque module n'expose que son `index.ts`. `AuthModule` lit les utilisateurs via `UtilisateursService`,
  **jamais** via le dépôt TypeORM d'un autre module.
- Les migrations sont gérées par TypeORM (`synchronize: false`). Jamais de `synchronize: true`.

## 1. Règles non négociables

1. L'application ne stocke **jamais** de mot de passe Google. Elle ne reçoit qu'un jeton d'identité (`idToken`).
2. Un compte Google valide **ne donne aucun droit** par lui-même : l'utilisateur doit avoir été pré-enregistré
   par un administrateur. Aucune création de compte automatique.
3. Le jeton d'accès ne contient **que** `sub`. Jamais de permissions, de rôle ni d'email.
4. Les erreurs de connexion sont **génériques** : le client ne doit pas pouvoir deviner si un email existe, si
   un domaine est refusé, ou si un compte est suspendu. Le détail va dans les logs serveur.
5. Aucun secret, jeton ou mot de passe dans les logs, les messages d'erreur ou le dépôt. `.env` n'est jamais
   commité.
6. Ne pas contourner un échec par un affaiblissement (désactiver une vérification, élargir un domaine,
   accepter un `email_verified` faux). En cas de blocage, s'arrêter et le signaler.

## 2. Décisions techniques

| Sujet | Décision |
|---|---|
| Authentification | Personnalisée (Supabase Auth écarté : la restriction par domaine Google est propre à chaque école) |
| Vérification Google | `google-auth-library`, `OAuth2Client.verifyIdToken` |
| Jeton d'accès | JWT signé HS256 via `@nestjs/jwt`, 15 minutes, payload `{ sub }` |
| Jeton de rafraîchissement | Aléatoire, forme `<id>.<secret>`, 30 jours, rotation à chaque usage |
| Stockage du refresh token | Table `refresh_token`, seul le hash bcrypt du secret est conservé |
| Mot de passe | bcrypt, `BCRYPT_ROUNDS=12` |
| Garde par défaut | `JwtAuthGuard` global (`APP_GUARD`), exceptions par `@Public()` |
| Limitation de débit | `@nestjs/throttler` |
| Validation | `class-validator` / `ValidationPipe` global déjà en place |

## 3. Procédure

### Étape 1. Dépendances

```bash
npm i @nestjs/jwt google-auth-library bcrypt cookie-parser
npm i -D @types/bcrypt @types/cookie-parser
```

`@nestjs/throttler`, `@nestjs/schedule` et `@nestjs/event-emitter` sont normalement déjà installés.
Vérifie-le avant d'ajouter quoi que ce soit.

### Étape 2. Configuration

Ajoute au `.env.example` **(sans valeur réelle)** et au schéma Joi (toutes obligatoires sauf mention) :

```
JWT_SECRET=                 # 32 caractères minimum
JWT_ACCESS_TTL=15m
REFRESH_TTL_DAYS=30
GOOGLE_CLIENT_IDS=          # liste séparée par des virgules : client web (portail) + client Android
BCRYPT_ROUNDS=12
CORS_ORIGIN=http://localhost:4200
COOKIE_SECURE=false         # true en production
```

Dans le schéma Joi : `JWT_SECRET` en `string().min(32).required()`, `GOOGLE_CLIENT_IDS` en `string().required()`,
`BCRYPT_ROUNDS` en `number().min(10).default(12)`. L'application doit refuser de démarrer si une variable
obligatoire manque.

Dans `main.ts` : `app.use(cookieParser())` et
`app.enableCors({ origin: process.env.CORS_ORIGIN?.split(','), credentials: true })`.

### Étape 3. Modèle de données

Modifie ou crée, puis génère **une migration** :

**`Ecole`** : ajoute `domaine_google` (`varchar`, nullable, exemple `saintjean.edu`).

**`Utilisateur`** (champs utiles à l'authentification ; les autres champs appartiennent au module Utilisateurs) :

| Colonne | Type | Remarque |
|---|---|---|
| `id` | uuid | clé primaire |
| `email` | varchar, unique | stocké en minuscules |
| `ecole_id` | uuid | clé étrangère vers `Ecole` |
| `statut` | enum `invite`, `actif`, `suspendu` | `invite` à la création |
| `google_sub` | varchar, nullable, unique | rempli à la première connexion Google |
| `mot_de_passe_hash` | varchar, nullable | seulement pour les comptes qui se connectent par mot de passe |

**`RefreshToken`** (nouvelle table `refresh_token`) :

| Colonne | Type |
|---|---|
| `id` | uuid, clé primaire |
| `utilisateur_id` | uuid, clé étrangère, index |
| `secret_hash` | varchar |
| `expire_a` | timestamptz, index |
| `cree_a` | timestamptz |
| `revoque_a` | timestamptz, nullable |

Dans la même migration, active la sécurité par ligne (Supabase) sur la nouvelle table, **sans politique** :

```sql
ALTER TABLE refresh_token ENABLE ROW LEVEL SECURITY;
```

### Étape 4. Structure du module

```
src/modules/auth/
  index.ts                         # n'exporte que AuthModule et ce que d'autres modules doivent utiliser
  auth.module.ts
  auth.controller.ts
  auth.service.ts
  token.service.ts
  password.service.ts
  google-verifier.service.ts
  refresh-token.entity.ts
  refresh-token.repository.ts      # interface + implémentation TypeORM, comme les autres modules
  guards/
    jwt-auth.guard.ts
  decorators/
    public.decorator.ts
    current-user.decorator.ts
  dto/
    login-google.dto.ts
    login-password.dto.ts
  listeners/
    utilisateur-suspendu.listener.ts
  tasks/
    purge-refresh-tokens.task.ts
  auth.service.spec.ts
  token.service.spec.ts
  google-verifier.service.spec.ts
```

Enregistre `JwtAuthGuard` comme garde global dans `AppModule` :

```typescript
providers: [
  { provide: APP_GUARD, useClass: ThrottlerGuard },
  { provide: APP_GUARD, useClass: JwtAuthGuard },
],
```

L'ordre compte : le limiteur de débit passe avant l'authentification.

### Étape 5. `PasswordService`

- `hash(motDePasse)` : `bcrypt.hash(motDePasse, rounds)`.
- `verify(motDePasse, hash)` : `bcrypt.compare`.
- Un hash factice calculé **une fois au démarrage** (`onModuleInit`), utilisé quand l'email est inconnu, pour
  que le temps de réponse ne révèle pas l'existence du compte.
- Politique à la création d'un mot de passe : 12 caractères minimum. (Le changement de mot de passe lui-même
  est hors périmètre, voir section 8.)

### Étape 6. `GoogleVerifierService`

```typescript
@Injectable()
export class GoogleVerifierService {
  private readonly client = new OAuth2Client();
  constructor(private readonly config: ConfigService) {}

  async verify(idToken: string) {
    const audiences = this.config.get<string>('GOOGLE_CLIENT_IDS')!.split(',').map(s => s.trim());
    const ticket = await this.client.verifyIdToken({ idToken, audience: audiences });
    const p = ticket.getPayload();
    if (!p?.email || !p.email_verified || !p.sub) throw new UnauthorizedException();
    return { email: p.email.toLowerCase(), sub: p.sub, hostedDomain: p.hd?.toLowerCase() };
  }
}
```

Toute exception levée par `verifyIdToken` doit être transformée en `UnauthorizedException` générique. Ne pas
écrire à la main le contrôle de signature, d'expiration ou d'audience.

### Étape 7. `TokenService`

**Jeton d'accès**
- `signerAcces(utilisateurId)` : `jwtService.signAsync({ sub: utilisateurId }, { expiresIn })`.
- `verifierAcces(token)` : retourne `{ sub }` ou lève `UnauthorizedException`.

**Jeton de rafraîchissement**
- `emettreRefresh(utilisateurId)` : génère `id = randomUUID()` et `secret = randomBytes(32).toString('hex')`,
  stocke `bcrypt(secret)` avec l'`id` et la date d'expiration, retourne `"<id>.<secret>"`.
- Le préfixe `id` permet de retrouver la ligne directement, sans parcourir tous les hashs.

**Rotation (`faireTourner(refreshToken)`)** : opération **atomique, dans une transaction** :

1. Découper `<id>.<secret>`. Si le format est invalide : 401.
2. Charger la ligne par `id`. Si elle n'existe pas : 401.
3. Comparer le secret avec `secret_hash`. Sinon : 401.
4. Si `revoque_a` est non nul → **réutilisation d'un jeton révoqué** : révoquer **tous** les refresh tokens de
   cet utilisateur, journaliser l'incident (sans le jeton), répondre 401.
5. Si `expire_a` est dépassé : 401.
6. Révoquer la ligne avec une condition qui protège contre deux appels simultanés :
   `UPDATE refresh_token SET revoque_a = now() WHERE id = $1 AND revoque_a IS NULL`. Si aucune ligne n'est
   modifiée, un autre appel l'a déjà consommée : traiter comme une réutilisation (étape 4).
7. Vérifier que l'utilisateur est toujours `actif`, puis émettre un nouveau couple de jetons.

**Autres méthodes** : `revoquer(refreshToken)`, `revoquerTous(utilisateurId)`.

### Étape 8. `AuthService`

**`loginWithGoogle(idToken)`**
1. `GoogleVerifierService.verify`.
2. `UtilisateursService.findByEmail(email)`. Absent → 401 générique (aucune création de compte).
3. `statut === 'suspendu'` → 401 générique.
4. Valider le domaine **de l'école de cet utilisateur** : charger l'école via `utilisateur.ecole_id`.
   - `ecole.domaine_google` absent → refuser.
   - `hostedDomain` absent (compte Gmail personnel) ou différent de `ecole.domaine_google` → refuser.
   - Le motif réel est journalisé côté serveur (niveau `warn`), jamais renvoyé au client.
5. `google_sub` : s'il est vide, l'enregistrer ; s'il est rempli et différent du `sub` reçu → refuser.
6. Si `statut === 'invite'`, passer à `actif`.
7. Émettre les jetons.

**`loginWithPassword(email, motDePasse)`**
1. Chercher l'utilisateur par email (en minuscules).
2. Si absent, ou sans `mot_de_passe_hash` : comparer au hash factice, puis 401 générique.
3. Comparer le mot de passe. Échec → 401 générique (même message que l'étape 2).
4. `statut === 'suspendu'` → 401 générique. `invite` n'est pas autorisé non plus pour cette voie : un compte qui n'a
   jamais été activé ne se connecte pas par mot de passe.
5. Émettre les jetons.

**Réponse commune** : `{ accessToken, expiresIn, utilisateur: { id, email, nom, ecoleId } }`.

**`refresh`**, **`logout`**, **`me`** : voir routes ci-dessous. `me` retourne l'utilisateur courant avec
`permissions: []` pour l'instant : le calcul réel viendra du module Affectations. Laisse un `// TODO` explicite.

### Étape 9. Contrôleur et routes

| Route | Accès | Corps | Remarque |
|---|---|---|---|
| `POST /auth/google` | `@Public()` | `{ idToken }` | `@Throttle` : 10 par minute et par IP |
| `POST /auth/login` | `@Public()` | `{ email, motDePasse }` | `@Throttle` : **5 par minute et par IP** |
| `POST /auth/refresh` | `@Public()` | cookie ou corps | rotation du jeton |
| `POST /auth/logout` | protégée | cookie ou corps | révoque le refresh token courant |
| `GET /auth/me` | protégée | aucun | utilisateur courant |

**Transport du refresh token** (hypothèse retenue, à confirmer) :
- Le client envoie l'en-tête `X-Client-Type: web` (valeur par défaut) ou `mobile`.
- **Web** : le refresh token est posé dans un cookie `refresh_token` avec `httpOnly`, `secure` selon
  `COOKIE_SECURE`, `sameSite: 'strict'`, `path: '/auth'`, `maxAge` de 30 jours. Il n'apparaît **jamais** dans
  le corps de la réponse.
- **Mobile** : le refresh token est renvoyé dans le corps (`refreshToken`) et attendu dans le corps.
- Précaution `SameSite=Strict` : cela suppose que le portail et l'API appartiennent au même site (par exemple
  `admin.exemple.cm` et `api.exemple.cm`). S'ils sont sur des domaines différents, il faudra `SameSite=None`
  avec une protection CSRF. À signaler si c'est le cas.

### Étape 10. Garde, décorateurs

- `@Public()` : `SetMetadata('isPublic', true)`.
- `JwtAuthGuard` : lit `isPublic` avec `Reflector.getAllAndOverride` ; si vrai, laisse passer. Sinon extrait le
  jeton de l'en-tête `Authorization: Bearer`, le vérifie via `TokenService.verifierAcces`, et place
  `request.user = { id: sub }`. Tout échec : `UnauthorizedException`.
- `@CurrentUser()` : décorateur de paramètre qui retourne `request.user`.

Le garde ne consulte pas la base. Une suspension prend donc effet au plus tard à l'expiration du jeton d'accès
(15 minutes), et immédiatement pour le rafraîchissement. Si une prise d'effet instantanée est demandée plus
tard, il suffira d'ajouter une lecture du statut dans le garde.

### Étape 11. Événements et tâches

- `UtilisateurSuspenduListener` : écoute `utilisateur.suspendu` (charge utile `{ utilisateurId }`) et appelle
  `TokenService.revoquerTous`. Il ne lance jamais d'exception vers l'émetteur : journaliser et continuer.
- `PurgeRefreshTokensTask` : `@Cron(CronExpression.EVERY_DAY_AT_3AM)`, supprime les lignes expirées depuis plus
  de 7 jours.

### Étape 12. Premier administrateur (amorçage)

Sans création automatique de compte, personne ne peut créer le premier utilisateur. Écris un script
`src/database/seed-admin.ts`, exposé par `npm run seed:admin` :

- Lit `SEED_ADMIN_EMAIL` et `SEED_ADMIN_PASSWORD` dans l'environnement (jamais en argument de ligne de commande).
- Refuse un mot de passe de moins de 12 caractères.
- Crée l'utilisateur au statut `actif`, avec `mot_de_passe_hash`, rattaché à une école de plateforme.
- Idempotent : s'il existe déjà, il ne fait rien.
- N'affiche **ni le mot de passe ni son hash**.
- Si le rôle « Administrateur plateforme » n'existe pas encore (module Rôles absent), crée seulement
  l'utilisateur et laisse un `// TODO` pour l'affectation du rôle.

Ajoute `SEED_ADMIN_EMAIL` et `SEED_ADMIN_PASSWORD` au `.env.example` (valeurs vides).

## 4. Tests à écrire (Jest)

**Google**
- jeton invalide ou expiré → 401 ;
- `email_verified` faux → 401 ;
- compte absent → 401 et **aucun utilisateur créé** ;
- compte suspendu → 401 ;
- `hd` d'une autre école → 401 ;
- `hd` absent (Gmail personnel) → 401 ;
- école sans `domaine_google` → 401 ;
- `google_sub` différent de celui enregistré → 401 ;
- première connexion valide : `google_sub` enregistré, statut `invite` → `actif`.

**Mot de passe**
- email inconnu et mauvais mot de passe renvoient **exactement la même réponse** ;
- compte sans `mot_de_passe_hash` → 401 ;
- compte `invite` ou `suspendu` → 401 ;
- 6e tentative dans la minute → 429.

**Jetons**
- le JWT d'accès ne contient que `sub` (et `iat`, `exp`) ;
- rotation nominale : l'ancien refresh token ne fonctionne plus, le nouveau oui ;
- **réutilisation d'un jeton révoqué** : tous les jetons de l'utilisateur sont révoqués ;
- deux appels simultanés de `refresh` avec le même jeton : un seul réussit ;
- refresh token expiré ou mal formé → 401 ;
- jeton d'accès falsifié ou expiré sur une route protégée → 401.

**Garde**
- une route sans `@Public()` répond 401 sans jeton ;
- les routes `@Public()` répondent sans jeton.

Utilise des doublures pour Google (aucun appel réseau réel dans les tests) et pour les dépôts.

## 5. Sécurité : vérifications à effectuer avant de rendre le travail

- [ ] Aucune route d'authentification ne renvoie un message qui distingue « inconnu », « suspendu » et
      « domaine refusé ».
- [ ] Les logs ne contiennent ni jeton, ni mot de passe, ni `idToken`. (Teste en lançant les scénarios et en
      lisant la sortie.)
- [ ] `JWT_SECRET` est lu dans la configuration et n'apparaît dans aucun fichier du dépôt.
- [ ] Le cookie de refresh est `httpOnly` et son `path` est limité à `/auth`.
- [ ] La table `refresh_token` a la sécurité par ligne activée, sans politique.
- [ ] La comparaison de domaine se fait contre l'école **de l'utilisateur**, pas contre une valeur globale.

## 6. Critères de fin

- [ ] `npm run build`, `npm run lint` et `npm test` réussissent.
- [ ] La migration s'applique sur une base vide et est réversible (`down` fonctionnel).
- [ ] Le démarrage échoue proprement si `JWT_SECRET` ou `GOOGLE_CLIENT_IDS` manquent.
- [ ] `POST /auth/login` avec le compte amorcé retourne un jeton, et `GET /auth/me` fonctionne avec lui.
- [ ] Le même appel sans jeton retourne 401.
- [ ] Les routes de la section 3, étape 9 existent avec les accès indiqués.
- [ ] `AuthModule` n'importe aucun dépôt d'un autre module (la règle `eslint-plugin-boundaries` passe).
- [ ] `.env.example` est à jour, sans valeur réelle.

## 7. À confirmer avec le propriétaire du projet

Fais ton choix par défaut, indique-le dans ton compte rendu, et ne bloque pas le travail :

1. **Transport du refresh token** : cookie `httpOnly` pour le web, corps de réponse pour le mobile (étape 9).
2. **École sans `domaine_google`** : refus par défaut. Le comportement alternatif serait d'accepter sans
   contrôle, ce qui est moins sûr.
3. **Site commun portail/API** pour `SameSite=Strict`.
4. **Suspension** : effet différé jusqu'à 15 minutes sur le jeton d'accès (étape 10).

## 8. Hors périmètre

Changement ou réinitialisation de mot de passe, email d'invitation, authentification à deux facteurs,
vérification d'email, gestion des permissions (modules Rôles et Affectations), interface de connexion
(portail Angular et application mobile), journal d'audit des connexions.
