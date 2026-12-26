# Module Roles - Directives de Réalisation pour Agent IA

Ce document définit les règles d'architecture, de structure et de bonnes pratiques à respecter obligatoirement lors de la réalisation ou de la modification du module **Roles**.

---

## 1. Structure du Dossier du Module

La structure du dossier de ce module doit **impérativement respecter** l'arborescence suivante :

```text
src/modules/roles/
├── controllers/          # Contrôleurs HTTP de gestion des rôles et des permissions
├── dto/                  # Data Transfer Objects (Validation & Transformation)
├── entities/             # Entités ORM (Role, Permission, etc.)
├── events/               # Événements applicatifs (EventEmitter)
├── repositories/         # Repositories personnalisés / Couche d'accès aux données
├── services/             # Services applicatifs et gestion des RBAC
├── roles.module.ts       # Déclaration NestJS @Module
├── roles.service.ts      # Service principal du module
├── roles.controller.ts   # Contrôleur principal
├── index.ts              # Barrel file pour exporter l'API publique du module
└── README.md             # Ce guide d'architecture et de réalisation
```

---

## 2. Règles d'Architecture & Encapsulation

1. **Encapsulation stricte (`roles.module.ts`)** :
   - N'exporter dans le tableau `exports` du `@Module()` **que les services** devant être consommés par d'autres modules (`RolesService`).
   - Les contrôleurs, entités et repositories restent strictement privés au module.
2. **Exportation via Barrel (`index.ts`)** :
   - Exporter uniquement le module principal et les services/événements publics.
3. **Découplage par Événements (`events/`)** :
   - Émettre des événements via `EventEmitter2` lors des modifications de rôles ou d'affectations de permissions (ex: `role.created`, `role.updated`, `permissions.changed`) pour informer les modules `audit` et `utilisateurs`.

---

## 3. Normes de Développement

### A. Entités (`entities/`)
- Définir les entités TypeORM pour `Role` et `Permission` (`@Entity()`, `@Column()`, `@PrimaryGeneratedColumn('uuid')`).
- Inclure systématiquement les horodatages automatiques (`@CreateDateColumn()`, `@UpdateDateColumn()`).
- Définir des relations `@ManyToMany` explicites entre `Role` et `Permission`.

### B. DTOs (`dto/`)
- Séparer strictement les DTOs d'entrée et de sortie :
  - `create-role.dto.ts`
  - `update-role.dto.ts` (dérivé via `PartialType(CreateRoleDto)`)
  - `assign-permissions.dto.ts`
  - `role-response.dto.ts`
- Valider TOUS les champs d'entrée avec **`class-validator`** (`@IsString()`, `@IsArray()`, `@IsUUID()`, `@IsOptional()`, etc.).
- Convertir les types avec **`class-transformer`** (`@Type()`).

### C. Contrôleurs (`controllers/`)
- Décorer le contrôleur avec `@Controller('roles')` et `@ApiTags('roles')`.
- Protéger tous les endpoints via `@UseGuards(JwtAuthGuard, PermissionGuard)` et le décorateur `@Permissions(...)`.
- Documenter l'API avec Swagger (`@ApiOperation()`, `@ApiResponse()`, `@ApiBearerAuth()`).
- Utiliser `PaginationDto` pour les réponses de listes paginées de rôles.

### D. Services (`services/`)
- Centraliser toute la logique de gestion des rôles, hiérarchies et vérifications d'autorisations dans les services.
- Les contrôleurs ne doivent contenir **aucune** logique métier ni manipulation de base de données.
- Renvoyer des exceptions HTTP NestJS explicites (`NotFoundException`, `BadRequestException`, `ConflictException`, `ForbiddenException`).

### E. Repositories (`repositories/`)
- Isoler les requêtes TypeORM complexes (jointures avec les permissions, vérification des rôles système protégés) dans la couche repository.

---

## 4. Checklist de Validation pour Agent IA

- [ ] La structure de dossiers ci-dessus est conservée à 100%.
- [ ] Le fichier `index.ts` est à jour.
- [ ] Les DTOs de création et mise à jour de rôles utilisent `class-validator`.
- [ ] Les routes HTTP de gestion des rôles sont sécurisées par les Guards appropriés.
- [ ] Aucune logique de vérification d'autorisation bas niveau ne réside dans le contrôleur.
- [ ] Les événements d'audit de modification de rôle sont émis via `EventEmitter2`.
