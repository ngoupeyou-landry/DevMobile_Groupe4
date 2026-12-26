# Module Auth - Directives de Réalisation pour Agent IA

Ce document définit les règles d'architecture, de structure et de bonnes pratiques à respecter obligatoirement lors de la réalisation ou de la modification du module **Auth**.

---

## 1. Structure du Dossier du Module

La structure du dossier de ce module doit **impérativement respecter** l'arborescence suivante :

```text
src/modules/auth/
├── controllers/          # Contrôleurs HTTP de l'authentification (login, refresh, logout)
├── dto/                  # Data Transfer Objects (Validation & Transformation)
├── entities/             # Entités ORM spécifiques à l'authentification (ex: RefreshToken)
├── events/               # Événements applicatifs (EventEmitter)
├── repositories/         # Repositories personnalisés / Couche d'accès aux données
├── services/             # Services métier et logique d'authentification
├── strategies/           # Stratégies Passport (ex: jwt.strategy.ts, local.strategy.ts)
├── auth.module.ts        # Déclaration NestJS @Module
├── auth.service.ts       # Service principal d'authentification
├── auth.controller.ts    # Contrôleur principal d'authentification
├── index.ts              # Barrel file pour exporter l'API publique du module
└── README.md             # Ce guide d'architecture et de réalisation
```

---

## 2. Règles d'Architecture & Encapsulation

1. **Encapsulation stricte (`auth.module.ts`)** :
   - N'exporter dans le tableau `exports` du `@Module()` **que les services** devant être consommés par d'autres modules (`AuthService`, `PassportModule`, `JwtModule`).
   - Les stratégies Passport, contrôleurs et entités internes restent strictement privés au module.
2. **Exportation via Barrel (`index.ts`)** :
   - Exporter uniquement le module principal et les services/événements publics.
3. **Découplage par Événements (`events/`)** :
   - Émettre des événements lors des tentatives de connexion réussies ou échouées (ex: `auth.login.success`, `auth.login.failed`) à destination du module `audit` sans créer de dépendance directe.

---

## 3. Normes de Développement

### A. Stratégies (`strategies/`)
- Encapsuler les stratégies Passport dans le répertoire `strategies/`.
- Utiliser la configuration via `ConfigService` pour la lecture des clés secrètes et variables d'environnement (ex: JWT secret, expiration).

### B. DTOs (`dto/`)
- Séparer strictement les DTOs d'entrée et de sortie :
  - `login.dto.ts`
  - `refresh-token.dto.ts`
  - `auth-response.dto.ts`
- Valider TOUS les champs d'entrée avec **`class-validator`** (`@IsEmail()`, `@IsString()`, `@MinLength()`, etc.).
- Transformer les données d'entrée si nécessaire avec **`class-transformer`**.

### C. Contrôleurs (`controllers/`)
- Décorer avec `@Controller('auth')` et `@ApiTags('auth')`.
- Appliquer les limiteurs de débit (`@Throttle()`) sur les endpoints d'authentification sensibles.
- Documenter l'API avec Swagger (`@ApiOperation()`, `@ApiResponse()`).

### D. Services (`services/`)
- Centraliser le hachage des mots de passe (bcrypt/argon2), la génération et la vérification des tokens JWT dans la couche service.
- Les contrôleurs ne doivent contenir **aucune** logique de hachage ou de validation de jeton.
- Renvoyer des exceptions HTTP explicites (`UnauthorizedException`, `BadRequestException`).

---

## 4. Checklist pour l'Agent IA

- [ ] La structure de dossiers ci-dessus (incluant `strategies/`) est conservée à 100%.
- [ ] Le fichier `index.ts` est à jour.
- [ ] Les DTOs de connexion et de rafraîchissement d'authentification utilisent `class-validator`.
- [ ] Les mots de passe et secrets sont manipulés de façon sécurisée (pas de logs en clair).
- [ ] Les événements de connexion/déconnexion sont émis via `EventEmitter2`.
