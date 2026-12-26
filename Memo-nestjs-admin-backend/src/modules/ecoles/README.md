# Module Ecoles - Directives de Réalisation pour Agent IA

Ce document définit les règles d'architecture, de structure et de bonnes pratiques à respecter obligatoirement lors de la réalisation ou de la modification du module **Ecoles**.

---

## 1. Structure du Dossier du Module

La structure du dossier de ce module doit **impérativement respecter** l'arborescence suivante :

```text
src/modules/ecoles/
├── controllers/          # Contrôleurs HTTP découpés par ressource
├── dto/                  # Data Transfer Objects (Validation & Transformation)
├── entities/             # Entités ORM (TypeORM)
├── events/               # Événements applicatifs (EventEmitter)
├── repositories/         # Repositories personnalisés / Couche d'accès aux données
├── services/             # Services applicatifs et logique de traitement
├── ecoles.module.ts      # Déclaration NestJS @Module
├── ecoles.service.ts     # Service principal du module
├── ecoles.controller.ts  # Contrôleur principal
├── index.ts              # Barrel file pour exporter l'API publique du module
└── README.md             # Ce guide d'architecture et de réalisation
```

---

## 2. Règles d'Architecture & Encapsulation

1. **Encapsulation stricte (`ecoles.module.ts`)** :
   - N'exporter dans le tableau `exports` du `@Module()` **que les services** devant être consommés par d'autres modules (`EcolesService`).
   - Les contrôleurs, entités et repositories restent strictement privés au module.
2. **Exportation via Barrel (`index.ts`)** :
   - Exporter uniquement le module principal et les services/événements publics. Ne jamais réexporter les contrôleurs ni les implémentations internes.
3. **Découplage par Événements (`events/`)** :
   - Utiliser `EventEmitter2` pour notifier les événements système (ex: création, suppression, mise à jour) vers d'autres modules (`audit`, `notifications`) afin de maintenir un découplage total.

---

## 3. Normes de Développement

### A. Entités (`entities/`)
- Définir les entités TypeORM avec les décorateurs explicites (`@Entity()`, `@Column()`, `@PrimaryGeneratedColumn('uuid')`).
- Inclure systématiquement les horodatages automatiques (`@CreateDateColumn()`, `@UpdateDateColumn()`).
- Utiliser des relations claires (`@ManyToOne`, `@OneToMany`) avec chargement explicite (`relations` ou `QueryBuilder`).

### B. DTOs (`dto/`)
- Séparer strictement les DTOs d'entrée et de sortie :
  - `create-ecole.dto.ts`
  - `update-ecole.dto.ts` (dérivé via `PartialType(CreateEcoleDto)`)
  - `query-ecole.dto.ts` (filtres de recherche et pagination)
  - `ecole-response.dto.ts`
- Valider TOUS les champs d'entrée avec **`class-validator`** (`@IsString()`, `@IsNotEmpty()`, `@IsOptional()`, `@IsUUID()`, etc.).
- Convertir les types avec **`class-transformer`** (`@Type()`, `@Transform()`).

### C. Contrôleurs (`controllers/`)
- Décorer le contrôleur avec `@Controller('ecoles')` et `@ApiTags('ecoles')`.
- Protéger les endpoints via `@UseGuards(JwtAuthGuard, PermissionGuard)` et les décorateurs de permissions `@Permissions(...)`.
- Documenter l'intégralité de l'API avec Swagger (`@ApiOperation()`, `@ApiResponse()`, `@ApiBearerAuth()`).
- Utiliser `PaginationDto` pour les réponses de listes paginées.

### D. Services (`services/`)
- Centraliser l'ensemble de la logique applicative et de traitement dans la couche service.
- Les contrôleurs ne doivent contenir **aucune** logique métier ni manipulation directe d'ORM.
- Renvoyer des exceptions HTTP NestJS explicites (`NotFoundException`, `BadRequestException`, `ConflictException`, `ForbiddenException`).

### E. Repositories (`repositories/`)
- Isoler les requêtes TypeORM complexes ou spécifiques (QueryBuilder, agrégations) dans la couche repository dédiée.

---

## 4. Checklist de Validation pour Agent IA

- [ ] La structure de dossiers ci-dessus est conservée à 100%.
- [ ] Le fichier `index.ts` est à jour avec les exports publics autorisés.
- [ ] Les DTOs utilisent `class-validator` et `class-transformer` de manière exhaustive.
- [ ] Les routes HTTP sont sécurisées par les Guards d'authentification et d'autorisation.
- [ ] Aucune logique applicative ne réside dans les contrôleurs.
- [ ] Les événements inter-modules sont émis via `EventEmitter2`.
