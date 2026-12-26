# Module Espaces Documentaires - Directives de Réalisation pour Agent IA

Ce document définit les règles d'architecture, de structure et de bonnes pratiques à respecter obligatoirement lors de la réalisation ou de la modification du module **Espaces Documentaires**.

---

## 1. Structure du Dossier du Module

La structure du dossier de ce module doit **impérativement respecter** l'arborescence suivante :

```text
src/modules/espaces-documentaires/
├── controllers/                  # Contrôleurs HTTP des espaces documentaires
├── dto/                          # Data Transfer Objects (Validation & Transformation)
├── entities/                     # Entités ORM (TypeORM)
├── events/                       # Événements applicatifs (EventEmitter)
├── repositories/                 # Repositories personnalisés / Couche d'accès aux données
├── services/                     # Services applicatifs et gestion des espaces
├── espaces-documentaires.module.ts # Déclaration NestJS @Module
├── espaces-documentaires.service.ts # Service principal du module
├── espaces-documentaires.controller.ts # Contrôleur principal
├── index.ts                      # Barrel file pour exporter l'API publique du module
└── README.md                     # Ce guide d'architecture et de réalisation
```

---

## 2. Règles d'Architecture & Encapsulation

1. **Encapsulation stricte (`espaces-documentaires.module.ts`)** :
   - N'exporter dans le tableau `exports` du `@Module()` **que les services** devant être consommés par d'autres modules (`EspacesDocumentairesService`).
   - Les contrôleurs, entités et repositories restent strictement privés au module.
2. **Exportation via Barrel (`index.ts`)** :
   - Exporter uniquement le module principal et les services/événements publics. Ne pas exposer d'éléments internes du module.
3. **Découplage par Événements (`events/`)** :
   - Émettre des événements via `EventEmitter2` lors des créations, modifications ou suppressions d'espaces (ex: `espace-documentaire.created`, `espace-documentaire.deleted`) pour interagir de manière asynchrone avec d'autres modules (`audit`, `documents`, `rag`).

---

## 3. Normes de Développement

### A. Entités (`entities/`)
- Définir les entités TypeORM représentant les espaces documentaires et leurs relations (`@Entity()`, `@Column()`, `@PrimaryGeneratedColumn('uuid')`).
- Inclure systématiquement les horodatages automatiques (`@CreateDateColumn()`, `@UpdateDateColumn()`).
- Gérer l'arborescence et les liaisons éventuelles (dossiers parent/enfant, autorisations d'accès) avec des décorateurs appropriés.

### B. DTOs (`dto/`)
- Séparer strictement les DTOs d'entrée et de sortie :
  - `create-espace-documentaire.dto.ts`
  - `update-espace-documentaire.dto.ts` (dérivé via `PartialType(CreateEspaceDocumentaireDto)`)
  - `query-espace-documentaire.dto.ts` (recherche et filtres)
  - `espace-documentaire-response.dto.ts`
- Valider TOUS les champs d'entrée avec **`class-validator`** (`@IsString()`, `@IsNotEmpty()`, `@IsOptional()`, `@IsUUID()`, etc.).
- Convertir les types complexes avec **`class-transformer`** (`@Type()`).

### C. Contrôleurs (`controllers/`)
- Décorer le contrôleur avec `@Controller('espaces-documentaires')` et `@ApiTags('espaces-documentaires')`.
- Protéger les endpoints via `@UseGuards(JwtAuthGuard, PermissionGuard)` et le décorateur `@Permissions(...)`.
- Documenter l'API avec Swagger (`@ApiOperation()`, `@ApiResponse()`, `@ApiBearerAuth()`).
- Utiliser `PaginationDto` pour les réponses de listes d'espaces documentaires.

### D. Services (`services/`)
- Centraliser toute la logique de gestion des espaces documentaires dans les services.
- Les contrôleurs ne doivent contenir **aucune** logique métier ni manipulation de persistance.
- Renvoyer des exceptions HTTP NestJS explicites (`NotFoundException`, `BadRequestException`, `ForbiddenException`, `ConflictException`).

### E. Repositories (`repositories/`)
- Isoler les requêtes TypeORM complexes (arborescences, permissions d'accès, filtres multi-critères) dans la couche repository.

---

## 4. Checklist de Validation pour Agent IA

- [ ] La structure de dossiers ci-dessus est conservée à 100%.
- [ ] Le fichier `index.ts` est à jour.
- [ ] Les DTOs utilisent `class-validator` et `class-transformer`.
- [ ] Les routes HTTP sont sécurisées par les Guards appropriés.
- [ ] Aucune logique métier ne réside dans le contrôleur.
- [ ] Les événements inter-modules sont émis via `EventEmitter2`.
