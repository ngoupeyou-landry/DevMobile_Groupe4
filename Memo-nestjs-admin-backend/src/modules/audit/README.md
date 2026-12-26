# Module Audit - Directives de Réalisation pour Agent IA

Ce document définit les règles d'architecture, de structure et de bonnes pratiques à respecter obligatoirement lors de la réalisation ou de la modification du module **Audit**.

---

## 1. Structure du Dossier du Module

La structure du dossier de ce module doit **impérativement respecter** l'arborescence suivante :

```text
src/modules/audit/
├── controllers/          # Contrôleurs HTTP découpés par ressource (ex: audit logs)
├── dto/                  # Data Transfer Objects (Validation & Transformation)
├── entities/             # Entités ORM (TypeORM)
├── events/               # Événements applicatifs et Listeners (EventEmitter)
├── repositories/         # Repositories personnalisés / Couche d'accès aux données
├── services/             # Services métier et logique applicative
├── audit.module.ts       # Déclaration NestJS @Module
├── audit.service.ts      # Service principal du module
├── audit.controller.ts   # Contrôleur principal
├── index.ts              # Barrel file pour exporter l'API publique du module
└── README.md             # Ce guide d'architecture et de réalisation
```

---

## 2. Règles d'Architecture & Encapsulation

1. **Encapsulation stricte (`audit.module.ts`)** :
   - N'exporter dans le tableau `exports` du `@Module()` **que les services** devant être consommés par d'autres modules (`AuditService`).
   - Les contrôleurs, entités et repositories restent strictement privés au module.
2. **Exportation via Barrel (`index.ts`)** :
   - Exporter uniquement le module principal et les services/événements publics.
3. **Réception d'Événements (`events/`)** :
   - Ce module doit principalement fonctionner de manière réactive en écoutant les événements émis par d'autres modules via `@OnEvent(...)` de `EventEmitter2` pour enregistrer les journaux d'audit de manière asynchrone et découplée.

---

## 3. Normes de Développement

### A. Entités (`entities/`)
- Définir les entités TypeORM avec décorateurs explicites (`@Entity()`, `@Column()`, `@PrimaryGeneratedColumn()`).
- Inclure les horodatages automatiques (`@CreateDateColumn()`).

### B. DTOs (`dto/`)
- Séparer strictement les DTOs d'entrée et de sortie :
  - `create-audit-log.dto.ts`
  - `query-audit-log.dto.ts` (filtres de recherche d'audit)
  - `audit-log-response.dto.ts`
- Valider TOUS les champs d'entrée avec **`class-validator`** (`@IsString()`, `@IsUUID()`, `@IsOptional()`, etc.).
- Convertir les types complexes avec **`class-transformer`** (`@Type()`).

### C. Contrôleurs (`controllers/`)
- Décorer avec `@Controller('audit')` et `@ApiTags('audit')`.
- Protéger les endpoints de consultation d'audit via `@UseGuards(JwtAuthGuard, PermissionGuard)` et le décorateur `@Permissions(...)`.
- Documenter l'API avec Swagger (`@ApiOperation()`, `@ApiResponse()`).
- Utiliser `PaginationDto` pour les requêtes de consultation de journaux.

### D. Services (`services/`)
- Centraliser toute la logique d'enregistrement et d'analyse des journaux d'audit dans les services.
- Les contrôleurs ne doivent contenir **aucune** logique métier.
- Renvoyer des exceptions HTTP explicites (`NotFoundException`, `BadRequestException`).

### E. Repositories (`repositories/`)
- Isoler les requêtes TypeORM complexes (recherches multicritères dans les logs) dans la couche repository.

---

## 4. Checklist pour l'Agent IA

- [ ] La structure de dossiers ci-dessus est conservée à 100%.
- [ ] Le fichier `index.ts` est à jour.
- [ ] Les DTOs utilisent `class-validator` et `class-transformer`.
- [ ] Les routes HTTP de consultation d'audit sont sécurisées par les Guards appropriés.
- [ ] L'enregistrement des logs s'effectue préférentiellement via des Listeners d'événements (`@OnEvent`).
