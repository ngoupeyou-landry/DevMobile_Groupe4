# Module Signalements - Directives de Réalisation pour Agent IA

Ce document définit les règles d'architecture, de structure et de bonnes pratiques à respecter obligatoirement lors de la réalisation ou de la modification du module **Signalements**.

---

## 1. Structure du Dossier du Module

La structure du dossier de ce module doit **impérativement respecter** l'arborescence suivante :

```text
src/modules/signalements/
├── controllers/            # Contrôleurs HTTP des signalements et leurs suivis
├── dto/                    # Data Transfer Objects (Validation & Transformation)
├── entities/               # Entités ORM (TypeORM)
├── events/                 # Événements applicatifs (EventEmitter)
├── repositories/           # Repositories personnalisés / Couche d'accès aux données
├── services/               # Services applicatifs et gestion du flux de signalement
├── signalements.module.ts  # Déclaration NestJS @Module
├── signalements.service.ts # Service principal du module
├── signalements.controller.ts # Contrôleur principal
├── index.ts                # Barrel file pour exporter l'API publique du module
└── README.md               # Ce guide d'architecture et de réalisation
```

---

## 2. Règles d'Architecture & Encapsulation

1. **Encapsulation stricte (`signalements.module.ts`)** :
   - N'exporter dans le tableau `exports` du `@Module()` **que les services** devant être consommés par d'autres modules (`SignalementsService`).
   - Les contrôleurs, entités et repositories restent strictement privés au module.
2. **Exportation via Barrel (`index.ts`)** :
   - Exporter uniquement le module principal et les services/événements publics.
3. **Découplage par Événements (`events/`)** :
   - Émettre des événements via `EventEmitter2` lors des changements d'état d'un signalement (ex: `signalement.created`, `signalement.status_updated`, `signalement.resolved`) pour notifier les modules `audit` et `notifications`.

---

## 3. Normes de Développement

### A. Entités (`entities/`)
- Définir les entités TypeORM représentant les signalements, leurs statuts, catégories et historiques (`@Entity()`, `@Column()`, `@PrimaryGeneratedColumn('uuid')`).
- Inclure systématiquement les horodatages automatiques (`@CreateDateColumn()`, `@UpdateDateColumn()`).
- Utiliser des énumérations TypeScript strictes pour les statuts et priorités des signalements.

### B. DTOs (`dto/`)
- Séparer strictement les DTOs d'entrée et de sortie :
  - `create-signalement.dto.ts`
  - `update-signalement.dto.ts` (dérivé via `PartialType(CreateSignalementDto)`)
  - `change-status-signalement.dto.ts`
  - `query-signalement.dto.ts` (filtres de recherche par statut, date, école, etc.)
  - `signalement-response.dto.ts`
- Valider TOUS les champs d'entrée avec **`class-validator`** (`@IsString()`, `@IsEnum()`, `@IsOptional()`, `@IsUUID()`, etc.).
- Convertir les types avec **`class-transformer`** (`@Type()`).

### C. Contrôleurs (`controllers/`)
- Décorer le contrôleur avec `@Controller('signalements')` et `@ApiTags('signalements')`.
- Protéger les endpoints via `@UseGuards(JwtAuthGuard, PermissionGuard)` et le décorateur `@Permissions(...)`.
- Documenter l'API avec Swagger (`@ApiOperation()`, `@ApiResponse()`, `@ApiBearerAuth()`).
- Utiliser `PaginationDto` pour les réponses de listes paginées.

### D. Services (`services/`)
- Centraliser toute la logique du cycle de vie des signalements dans les services.
- Les contrôleurs ne doivent contenir **aucune** logique métier ni transition d'état directe.
- Renvoyer des exceptions HTTP NestJS explicites (`NotFoundException`, `BadRequestException`, `ForbiddenException`, `UnprocessableEntityException`).

### E. Repositories (`repositories/`)
- Isoler les requêtes TypeORM complexes (statistiques par statut/école, filtres temporels, jointures) dans la couche repository.

---

## 4. Checklist de Validation pour Agent IA

- [ ] La structure de dossiers ci-dessus est conservée à 100%.
- [ ] Le fichier `index.ts` est à jour.
- [ ] Les DTOs de création, mise à jour et filtre utilisent `class-validator` et `class-transformer`.
- [ ] Les routes HTTP sont sécurisées par les Guards appropriés.
- [ ] Aucune logique de transition d'état ne réside dans les contrôleurs.
- [ ] Les événements de suivi sont émis via `EventEmitter2`.
