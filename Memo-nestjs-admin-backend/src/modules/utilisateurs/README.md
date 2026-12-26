# Module Utilisateurs - Directives de Réalisation pour Agent IA

Ce document définit les règles d'architecture, de structure et de bonnes pratiques à respecter obligatoirement lors de la réalisation ou de la modification du module **Utilisateurs**.

---

## 1. Structure du Dossier du Module

La structure du dossier de ce module doit **impérativement respecter** l'arborescence suivante :

```text
src/modules/utilisateurs/
├── controllers/            # Contrôleurs HTTP de la gestion des utilisateurs et profils
├── dto/                    # Data Transfer Objects (Validation & Transformation)
├── entities/               # Entités ORM (User, UserProfile, etc.)
├── events/                 # Événements applicatifs (EventEmitter)
├── repositories/           # Repositories personnalisés / Couche d'accès aux données
├── services/               # Services applicatifs et gestion des utilisateurs
├── utilisateurs.module.ts  # Déclaration NestJS @Module
├── utilisateurs.service.ts # Service principal du module
├── utilisateurs.controller.ts # Contrôleur principal
├── index.ts                # Barrel file pour exporter l'API publique du module
└── README.md               # Ce guide d'architecture et de réalisation
```

---

## 2. Règles d'Architecture & Encapsulation

1. **Encapsulation stricte (`utilisateurs.module.ts`)** :
   - N'exporter dans le tableau `exports` du `@Module()` **que les services** devant être consommés par d'autres modules (`UtilisateursService`).
   - Les contrôleurs, entités et repositories restent strictement privés au module.
2. **Exportation via Barrel (`index.ts`)** :
   - Exporter uniquement le module principal et les services/événements publics.
3. **Découplage par Événements (`events/`)** :
   - Émettre des événements via `EventEmitter2` lors des créations, modifications de profil ou blocages d'utilisateurs (ex: `user.created`, `user.updated`, `user.deactivated`) pour déclencher les actions du module `audit` ou `notifications`.

---

## 3. Normes de Développement

### A. Entités (`entities/`)
- Définir les entités TypeORM représentant les utilisateurs (`@Entity()`, `@Column()`, `@PrimaryGeneratedColumn('uuid')`).
- Masquer les champs sensibles dans les réponses ORM (ex: mot de passe avec `{ select: false }`).
- Inclure systématiquement les horodatages automatiques (`@CreateDateColumn()`, `@UpdateDateColumn()`).

### B. DTOs (`dto/`)
- Séparer strictly les DTOs d'entrée et de sortie :
  - `create-utilisateur.dto.ts`
  - `update-utilisateur.dto.ts` (dérivé via `PartialType(CreateUtilisateurDto)`)
  - `query-utilisateur.dto.ts` (filtres de recherche et pagination)
  - `utilisateur-response.dto.ts` (sans données sensibles)
- Valider TOUS les champs d'entrée avec **`class-validator`** (`@IsEmail()`, `@IsString()`, `@IsEnum()`, `@IsOptional()`, `@IsUUID()`, etc.).
- Convertir les types avec **`class-transformer`** (`@Type()`, `@Exclude()`).

### C. Contrôleurs (`controllers/`)
- Décorer le contrôleur avec `@Controller('utilisateurs')` et `@ApiTags('utilisateurs')`.
- Protéger les endpoints via `@UseGuards(JwtAuthGuard, PermissionGuard)` et le décorateur `@Permissions(...)`.
- Documenter l'API avec Swagger (`@ApiOperation()`, `@ApiResponse()`, `@ApiBearerAuth()`).
- Utiliser `PaginationDto` pour les réponses de listes d'utilisateurs.

### D. Services (`services/`)
- Centraliser toute la gestion des comptes utilisateurs, la gestion des statuts (actif/inactif) et les règles d'unicité dans les services.
- Les contrôleurs ne doivent contenir **aucune** logique métier ni manipulation directe de base de données.
- Renvoyer des exceptions HTTP NestJS explicites (`NotFoundException`, `BadRequestException`, `ConflictException`, `ForbiddenException`).

### E. Repositories (`repositories/`)
- Isoler les requêtes TypeORM complexes (recherches multicritères avec jointures rôles/écoles) dans la couche repository.

---

## 4. Checklist de Validation pour Agent IA

- [ ] La structure de dossiers ci-dessus est conservée à 100%.
- [ ] Le fichier `index.ts` est à jour.
- [ ] Les DTOs utilisent `class-validator` et excluent les champs sensibles.
- [ ] Les mots de passe ne sont jamais renvoyés ni journalisés en clair.
- [ ] Les routes HTTP sont sécurisées par les Guards d'authentification et d'autorisation.
- [ ] Aucune logique métier ne réside dans le contrôleur.
- [ ] Les événements utilisateur sont émis via `EventEmitter2`.
