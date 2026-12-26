# Module Affectations - Directives de Réalisation pour Agent IA

Ce document définit les règles d'architecture, de structure et de bonnes pratiques à respecter obligatoirement lors de la réalisation ou de la modification du module **Affectations**.

---

## 1. Structure du Dossier du Module

La structure du dossier de ce module doit **impérativement respecter** l'arborescence suivante :

```text
src/modules/affectations/
├── controllers/          # Contrôleurs HTTP découpés par ressource
├── dto/                  # Data Transfer Objects (Validation & Transformation)
├── entities/             # Entités ORM (TypeORM)
├── events/               # Événements applicatifs (EventEmitter)
├── repositories/         # Repositories personnalisés / Couche d'accès aux données
├── services/             # Services métier et logique applicative
├── affectations.module.ts# Déclaration NestJS @Module
├── affectations.service.ts# Service principal du module
├── affectations.controller.ts# Contrôleur principal
├── index.ts              # Barrel file pour exporter l'API publique du module
└── README.md             # Ce guide d'architecture et de réalisation
```

---

## 2. Règles d'Architecture & Encapsulation

1. **Encapsulation stricte (`affectations.module.ts`)** :
   - N'exporter dans le tableau `exports` du `@Module()` **que les services** devant être consommés par d'autres modules (`AffectationsService`).
   - Les contrôleurs, entités et repositories restent strictement privés au module.
2. **Exportation via Barrel (`index.ts`)** :
   - Exporter uniquement le module principal et les services/événements publics.
3. **Découplage par Événements (`events/`)** :
   - Utiliser `EventEmitter2` pour notifier les actions importantes (ex: création/modification d'une affectation) vers d'autres modules (`audit`, `notifications`) sans créer de couplage fort.

---

## 3. Normes de Développement

### A. Entités (`entities/`)
- Définir les entités TypeORM avec décorateurs explicites (`@Entity()`, `@Column()`, `@PrimaryGeneratedColumn()`).
- Inclure les horodatages automatiques (`@CreateDateColumn()`, `@UpdateDateColumn()`).

### B. DTOs (`dto/`)
- Séparer strictement les DTOs d'entrée et de sortie :
  - `create-affectation.dto.ts`
  - `update-affectation.dto.ts` (dérivé via `PartialType`)
  - `affectation-response.dto.ts`
- Valider TOUS les champs d'entrée avec **`class-validator`** (`@IsString()`, `@IsUUID()`, `@IsOptional()`, etc.).
- Convertir les types complexes avec **`class-transformer`** (`@Type()`).

### C. Contrôleurs (`controllers/`)
- Décorer avec `@Controller('affectations')` et `@ApiTags('affectations')`.
- Protéger les endpoints sensibles via `@UseGuards(JwtAuthGuard, PermissionGuard)` et le décorateur `@Permissions(...)`.
- Documenter l'API avec Swagger (`@ApiOperation()`, `@ApiResponse()`).
- Utiliser `PaginationDto` pour les requêtes de liste.

### D. Services (`services/`)
- Centraliser toute la logique applicative dans les services.
- Les contrôleurs ne doivent contenir **aucune** logique métier.
- Renvoyer des exceptions HTTP explicites (`NotFoundException`, `BadRequestException`, `ForbiddenException`).

### E. Repositories (`repositories/`)
- Isoler les requêtes TypeORM complexes (QueryBuilder) dans la couche repository.

---

## 4. Checklist pour l'Agent IA

- [ ] La structure de dossiers ci-dessus est conservée à 100%.
- [ ] Le fichier `index.ts` est à jour.
- [ ] Les DTOs utilisent `class-validator` et `class-transformer`.
- [ ] Les routes HTTP sont sécurisées par les Guards appropriés.
- [ ] Aucune logique métier ne réside dans le contrôleur.
- [ ] Les événements inter-modules sont émis via `EventEmitter2`.
