# Module Documents - Directives de Réalisation pour Agent IA

Ce document définit les règles d'architecture, de structure et de bonnes pratiques à respecter obligatoirement lors de la réalisation ou de la modification du module **Documents**.

---

## 1. Structure du Dossier du Module

La structure du dossier de ce module doit **impérativement respecter** l'arborescence suivante :

```text
src/modules/documents/
├── controllers/          # Contrôleurs HTTP des documents (upload, download, metadata)
├── dto/                  # Data Transfer Objects (Validation & Transformation)
├── entities/             # Entités ORM (TypeORM)
├── events/               # Événements applicatifs (EventEmitter)
├── repositories/         # Repositories personnalisés / Couche d'accès aux données
├── services/             # Services métier et stockage de documents
├── documents.module.ts   # Déclaration NestJS @Module
├── documents.service.ts  # Service principal du module
├── documents.controller.ts # Contrôleur principal
├── index.ts              # Barrel file pour exporter l'API publique du module
└── README.md             # Ce guide d'architecture et de réalisation
```

---

## 2. Règles d'Architecture & Encapsulation

1. **Encapsulation stricte (`documents.module.ts`)** :
   - N'exporter dans le tableau `exports` du `@Module()` **que les services** devant être consommés par d'autres modules (`DocumentsService`).
   - Les contrôleurs, entités et repositories restent strictly privés au module.
2. **Exportation via Barrel (`index.ts`)** :
   - Exporter uniquement le module principal et les services/événements publics.
3. **Découplage par Événements (`events/`)** :
   - Utiliser `EventEmitter2` pour émettre des événements lors de l'ajout ou de la suppression d'un document (ex: `document.uploaded`, `document.deleted`) pour déclencher l'indexation dans le module `rag` ou l'audit dans `audit` de façon asynchrone.

---

## 3. Normes de Développement

### A. Entités (`entities/`)
- Définir les entités TypeORM représentant les fichiers et leurs métadonnées (`@Entity()`, `@Column()`, `@PrimaryGeneratedColumn()`).
- Inclure les horodatages automatiques (`@CreateDateColumn()`, `@UpdateDateColumn()`).

### B. DTOs (`dto/`)
- Séparer strictement les DTOs d'entrée et de sortie :
  - `upload-document.dto.ts`
  - `update-document.dto.ts` (dérivé via `PartialType`)
  - `document-response.dto.ts`
- Valider TOUS les champs d'entrée avec **`class-validator`** (`@IsString()`, `@IsNumber()`, `@IsOptional()`, etc.).
- Convertir les types avec **`class-transformer`** (`@Type()`).

### C. Contrôleurs (`controllers/`)
- Décorer avec `@Controller('documents')` et `@ApiTags('documents')`.
- Gérer l'upload de fichiers via les interceptors apppropriés (`FileInterceptor`).
- Protéger les endpoints sensibles via `@UseGuards(JwtAuthGuard, PermissionGuard)` et le décorateur `@Permissions(...)`.
- Documenter l'API avec Swagger (`@ApiOperation()`, `@ApiResponse()`, `@ApiConsumes('multipart/form-data')`).
- Utiliser `PaginationDto` pour les requêtes de liste de documents.

### D. Services (`services/`)
- Centraliser le traitement des fichiers, la validation des types MIME, de la taille maximale et la persistance des métadonnées dans les services.
- Les contrôleurs ne doivent contenir **aucune** logique de manipulation de fichiers ou métier.
- Renvoyer des exceptions HTTP explicites (`NotFoundException`, `BadRequestException`, `PayloadTooLargeException`).

### E. Repositories (`repositories/`)
- Isoler les requêtes TypeORM complexes dans la couche repository.

---

## 4. Checklist pour l'Agent IA

- [ ] La structure de dossiers ci-dessus est conservée à 100%.
- [ ] Le fichier `index.ts` est à jour.
- [ ] Les DTOs et filtres d'upload utilisent `class-validator` et la validation de types MIME.
- [ ] Les routes HTTP sont sécurisées par les Guards appropriés.
- [ ] L'indexation ou l'analyse asynchrone des documents est déclenchée par des événements (`EventEmitter2`).
