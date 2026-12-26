# Module RAG - Directives de Réalisation pour Agent IA

Ce document définit les règles d'architecture, de structure et de bonnes pratiques à respecter obligatoirement lors de la réalisation ou de la modification du module **RAG** (Retrieval-Augmented Generation).

---

## 1. Structure du Dossier du Module

La structure du dossier de ce module doit **impérativement respecter** l'arborescence suivante :

```text
src/modules/rag/
├── controllers/          # Contrôleurs HTTP RAG (requêtes de recherche sémantique, génération, statut)
├── dto/                  # Data Transfer Objects (Validation & Transformation)
├── entities/             # Entités ORM (TypeORM / Vector Embeddings)
├── events/               # Événements applicatifs et Listeners (EventEmitter)
├── repositories/         # Repositories personnalisés / Couche d'accès aux bases vectorielles
├── services/             # Services d'embedding, de découpage (chunking) et d'interaction LLM
├── rag.module.ts         # Déclaration NestJS @Module
├── rag.service.ts        # Service principal du module RAG
├── rag.controller.ts     # Contrôleur principal
├── index.ts              # Barrel file pour exporter l'API publique du module
└── README.md             # Ce guide d'architecture et de réalisation
```

---

## 2. Règles d'Architecture & Encapsulation

1. **Encapsulation stricte (`rag.module.ts`)** :
   - N'exporter dans le tableau `exports` du `@Module()` **que les services** devant être consommés par d'autres modules (`RagService`).
   - Les clients LLM / Vector DB, contrôleurs et stratégies d'indexation internes restent strictement privés au module.
2. **Exportation via Barrel (`index.ts`)** :
   - Exporter uniquement le module principal et les services/événements publics.
3. **Réception et Émission d'Événements (`events/`)** :
   - Écouter les événements d'upload ou de modification de documents (ex: `document.uploaded`) via `@OnEvent(...)` pour déclencher l'indexation asynchrone sans bloquer les requêtes HTTP.
   - Émettre des événements de statut d'indexation (ex: `rag.indexing.completed`, `rag.indexing.failed`) pour information du système.

---

## 3. Normes de Développement

### A. Entités (`entities/`)
- Définir les entités TypeORM pour le suivi de l'indexation, des chunks et des vecteurs d'embeddings (`@Entity()`, `@Column()`, `@PrimaryGeneratedColumn('uuid')`).
- Inclure les horodatages automatiques (`@CreateDateColumn()`, `@UpdateDateColumn()`).

### B. DTOs (`dto/`)
- Séparer strictement les DTOs d'entrée et de sortie :
  - `query-rag.dto.ts` (requête utilisateur, filtres et paramètres de recherche sémantique)
  - `index-document.dto.ts` (métadonnées du document à vectoriser)
  - `rag-response.dto.ts` (réponse générée, sources et scores de pertinence)
- Valider TOUS les champs d'entrée avec **`class-validator`** (`@IsString()`, `@IsNotEmpty()`, `@IsOptional()`, `@IsNumber()`, etc.).
- Convertir les types avec **`class-transformer`** (`@Type()`).

### C. Contrôleurs (`controllers/`)
- Décorer avec `@Controller('rag')` et `@ApiTags('rag')`.
- Protéger les endpoints via `@UseGuards(JwtAuthGuard, PermissionGuard)` et le décorateur `@Permissions(...)`.
- Appliquer des limites de débit (`@Throttle()`) sur les endpoints d'interrogation et de génération LLM.
- Documenter l'API avec Swagger (`@ApiOperation()`, `@ApiResponse()`, `@ApiBearerAuth()`).

### D. Services (`services/`)
- Centraliser le découpage des documents (chunking), l'appel aux modèles d'embedding et la communication avec le LLM dans les services.
- Les contrôleurs ne doivent contenir **aucune** logique d'embedding, de parsing de texte ou d'orchestration LLM.
- Gérer proprement les erreurs d'intégration externes (timeouts LLM, indisponibilité de la base vectorielle) et renvoyer des exceptions HTTP adaptées (`ServiceUnavailableException`, `InternalServerErrorException`, `BadRequestException`).

### E. Repositories (`repositories/`)
- Isoler la couche d'accès aux bases de données vectorielles (pgvector ou autre) et les requêtes de recherche par similarité cosinus / distance dans la couche repository.

---

## 4. Checklist de Validation pour Agent IA

- [ ] La structure de dossiers ci-dessus est conservée à 100%.
- [ ] Le fichier `index.ts` est à jour.
- [ ] Les DTOs de requête et d'indexation utilisent `class-validator`.
- [ ] L'indexation lourde est exécutée de manière asynchrone via des événements (`@OnEvent`).
- [ ] Les clés API et configurations d'IA sont lues via `ConfigService` (jamais écrites en dur).
- [ ] Aucune logique de traitement sémantique ou LLM n'est présente dans les contrôleurs.
