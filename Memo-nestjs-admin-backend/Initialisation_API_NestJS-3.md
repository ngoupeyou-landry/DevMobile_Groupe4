# Document d'initialisation — API Backend NestJS

Ce document consolide toutes les décisions techniques prises pour ce projet et sert de spécification
d'exécution pour initialiser le dépôt de l'API. Suivre les sections dans l'ordre.

> **v1.1** — BullMQ est retiré. Le traitement asynchrone de l'ingestion repose désormais sur une file
> matérialisée directement dans PostgreSQL (`FOR UPDATE SKIP LOCKED`), déclenchée par `@nestjs/schedule`.
> Voir section 6, sous-section « Traitement asynchrone du pipeline ».
>
> **v1.2** — Confirmation explicite : l'authentification personnalisée (Passport + vérification directe
> des jetons Google) est conservée, Supabase Auth n'est **pas** adopté. Raison : la restriction d'accès
> par domaine Google Workspace propre à chaque école (une exigence multi-tenant du cadrage) doit de toute
> façon être validée côté serveur quel que soit le fournisseur d'authentification — Supabase configure
> l'OAuth Google au niveau du projet entier, pas par tenant, donc son adoption n'aurait pas réduit ce
> travail. Supabase reste en revanche utilisable comme fournisseur PostgreSQL managé (section 0), ce qui
> est indépendant de ce choix.

---

## 0. Résumé des choix retenus

| Domaine | Choix |
|---|---|
| Framework | NestJS, TypeScript strict |
| Architecture | Monolithe modulaire (frontières imposées par lint) |
| ORM | TypeORM |
| Base de données | PostgreSQL + extension `pgvector` |
| Cache | Redis — éviction LRU |
| File de traitement (ingestion) | Table PostgreSQL, verrouillage `FOR UPDATE SKIP LOCKED`, polling `@nestjs/schedule` |
| Authentification | Google OAuth 2.0 / OpenID Connect via Passport (personnalisée, pas Supabase Auth — voir note v1.2) |
| Logs | `nestjs-pino` (structurés JSON) |
| Documentation API | `@nestjs/swagger` |
| Sécurité | Helmet, `@nestjs/throttler`, `class-validator` |
| Supervision | `@nestjs/terminus` |
| Planification | `@nestjs/schedule` |
| Bus interne | `@nestjs/event-emitter` |
| Tests | Jest (natif NestJS) |
| Frontières de modules | `eslint-plugin-boundaries` |
| Déploiement | Docker + Railway / Render / Fly.io |
| CI/CD | GitHub Actions |
| Prod. Base de données | Supabase ou Neon (Postgres managé + pgvector) |
| Prod. Redis | Upstash — une seule base (cache uniquement) |

---

## 1. Prérequis

- Node.js LTS ≥ 20
- npm (ou pnpm)
- Docker + Docker Compose
- Un compte GitHub (dépôt déjà existant selon le cadrage)

---

## 2. Initialisation du projet

```bash
npm i -g @nestjs/cli
nest new api --package-manager npm --strict
cd api
```

Le flag `--strict` active TypeScript strict dès la création (`strict: true` dans `tsconfig.json`) — ne pas
le désactiver ensuite.

---

## 3. Dépendances à installer

```bash
# Base de données et ORM
npm install @nestjs/typeorm typeorm pg pgvector

# Configuration et validation
npm install @nestjs/config joi class-validator class-transformer

# Cache
npm install @nestjs/cache-manager cache-manager cache-manager-ioredis-yet

# Authentification
npm install @nestjs/passport passport passport-jwt google-auth-library
npm install -D @types/passport-jwt

# Sécurité
npm install helmet @nestjs/throttler compression

# Observabilité
npm install nestjs-pino pino-http pino-pretty
npm install @nestjs/terminus

# Planification (déclenche aussi le traitement du pipeline, voir section 6) et bus d'événements interne
npm install @nestjs/schedule @nestjs/event-emitter

# Documentation API
npm install @nestjs/swagger

# Temps réel (notifications de statut d'ingestion)
npm install @nestjs/websockets @nestjs/platform-socket.io

# Qualité et frontières de modules
npm install -D eslint-plugin-boundaries
```

---

## 4. Structure de dossiers à créer

```
src/
  main.ts
  app.module.ts
  config/
    configuration.ts
    validation.schema.ts
  modules/
    auth/
    ecoles/
    utilisateurs/
    roles/
    affectations/
    espaces-documentaires/
    documents/
    signalements/
    audit/
    rag/
  shared/
    guards/
    enums/
    filters/
    dto/
    decorators/
  database/
    migrations/
    data-source.ts
  health/
    health.controller.ts
```

Chaque dossier de `modules/` reprend, à l'identique, la structure suivante (exemple `roles/`) :

```
modules/roles/
  roles.module.ts
  controllers/
    roles.controller.ts
  services/
    roles.service.ts
  repositories/
    role.repository.ts
  dto/
  entities/
  events/
  roles.service.spec.ts
  index.ts          <- seul point d'entrée public du module
```

---

## 5. Docker Compose (développement)

```yaml
version: '3.8'
services:
  postgres:
    image: pgvector/pgvector:pg16
    restart: unless-stopped
    environment:
      POSTGRES_DB: rag_dev
      POSTGRES_USER: dev
      POSTGRES_PASSWORD: dev
    ports: ["5432:5432"]
    volumes: ["pgdata:/var/lib/postgresql/data"]

  redis:
    image: redis:7-alpine
    restart: unless-stopped
    ports: ["6379:6379"]
    command: redis-server --maxmemory-policy allkeys-lru

volumes:
  pgdata:
```

Redis ne sert plus qu'au cache : la politique d'éviction redevient `allkeys-lru` (perdre une clé de cache
sous pression mémoire est sans conséquence). Il n'y a plus de file à protéger d'une éviction, donc plus
besoin de bases logiques séparées ni de `noeviction`.

```bash
docker compose up -d
```

---

## 6. Fichiers de configuration

### `.env.example`

```
NODE_ENV=development
PORT=3000
ALLOWED_ORIGINS=http://localhost:4200

DATABASE_URL=postgresql://dev:dev@localhost:5432/rag_dev

REDIS_HOST=localhost
REDIS_PORT=6379

GOOGLE_CLIENT_ID=
JWT_ISSUER=https://accounts.google.com
# La restriction de domaine Google Workspace est par école, donc stockée en base
# (table Ecole), pas ici — cette variable ne couvre que la vérification globale du jeton.

THROTTLE_TTL=60
THROTTLE_LIMIT=30

JOB_POLL_INTERVAL_MS=5000
JOB_MAX_ATTEMPTS=3
JOB_BACKOFF_BASE_MS=60000
```

Copier ce fichier en `.env` pour le développement local. Ne jamais committer `.env`.

### `src/config/validation.schema.ts`

```typescript
import * as Joi from 'joi';

export const validationSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'production', 'test').default('development'),
  PORT: Joi.number().default(3000),
  ALLOWED_ORIGINS: Joi.string().required(),

  DATABASE_URL: Joi.string().uri().required(),

  REDIS_HOST: Joi.string().required(),
  REDIS_PORT: Joi.number().required(),

  GOOGLE_CLIENT_ID: Joi.string().required(),
  JWT_ISSUER: Joi.string().uri().required(),

  THROTTLE_TTL: Joi.number().default(60),
  THROTTLE_LIMIT: Joi.number().default(30),

  JOB_POLL_INTERVAL_MS: Joi.number().default(5000),
  JOB_MAX_ATTEMPTS: Joi.number().default(3),
  JOB_BACKOFF_BASE_MS: Joi.number().default(60000),
});
```

L'application doit refuser de démarrer si une variable requise manque — ne pas assouplir ce schéma pour
« faire marcher » un environnement mal configuré.

### `src/database/data-source.ts`

```typescript
import { DataSource } from 'typeorm';
import * as dotenv from 'dotenv';
dotenv.config();

export const AppDataSource = new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL,
  entities: ['src/modules/**/entities/*.entity{.ts,.js}'],
  migrations: ['src/database/migrations/*{.ts,.js}'],
  synchronize: false,   // toujours false ; migrations uniquement
});
```

### `src/main.ts`

```typescript
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import helmet from 'helmet';
import * as compression from 'compression';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));

  app.use(helmet());
  app.use(compression());
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }));
  app.enableCors({ origin: process.env.ALLOWED_ORIGINS?.split(',') ?? [] });

  const swaggerConfig = new DocumentBuilder()
    .setTitle('API — Gestion documentaire et Chat IA (RAG)')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document);

  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
```

### `src/app.module.ts` (squelette)

```typescript
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validationSchema }),
    LoggerModule.forRoot({ pinoHttp: { autoLogging: true } }),

    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        url: config.get('DATABASE_URL'),
        ssl: config.get('NODE_ENV') === 'production' ? { rejectUnauthorized: false } : false,
        entities: [__dirname + '/modules/**/entities/*.entity{.ts,.js}'],
        synchronize: false,
        poolSize: config.get('NODE_ENV') === 'production' ? 10 : 5,
      }),
    }),

    CacheModule.registerAsync({
      isGlobal: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        store: 'ioredis',
        host: config.get('REDIS_HOST'),
        port: config.get('REDIS_PORT'),
        ttl: 300,
      }),
    }),

    EventEmitterModule.forRoot(),
    ScheduleModule.forRoot(),   // pilote aussi le polling du pipeline d'ingestion, voir ci-dessous

    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ([{
        ttl: config.get('THROTTLE_TTL') * 1000,
        limit: config.get('THROTTLE_LIMIT'),
      }]),
    }),

    TerminusModule,

    // Modules métier
    AuthModule,
    EcolesModule,
    UtilisateursModule,
    RolesModule,
    AffectationsModule,
    EspacesDocumentairesModule,
    DocumentsModule,
    SignalementsModule,
    AuditModule,
    RagModule,
  ],
})
export class AppModule {}
```

### Traitement asynchrone du pipeline (remplace BullMQ)

Plutôt qu'une file dédiée, le statut d'ingestion vit directement sur l'entité `Document` — c'est le seul
type de job de ce système, une table séparée n'apporterait rien.

**Champs ajoutés à l'entité `Document`** (`modules/documents/entities/document.entity.ts`) :

```typescript
@Column({ default: 'en_attente' })
statut: 'en_attente' | 'en_cours' | 'disponible' | 'erreur' | 'erreur_definitive';

@Column({ default: 0 })
tentatives: number;

@Column({ type: 'timestamptz', default: () => 'now()' })
disponibleA: Date;

@Column({ type: 'text', nullable: true })
derniereErreur: string | null;
```

**Réservation atomique d'un document à traiter** (`modules/documents/repositories/document.repository.ts`) :

```typescript
async reserverProchainDocument(): Promise<Document | null> {
  const rows = await this.dataSource.query(`
    UPDATE document SET statut = 'en_cours'
    WHERE id = (
      SELECT id FROM document
      WHERE statut = 'en_attente' AND disponible_a <= now()
      ORDER BY cree_le
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    RETURNING *;
  `);
  return rows[0] ?? null;
}
```

`FOR UPDATE SKIP LOCKED` est l'équivalent Postgres natif de l'accusé de réception BullMQ : deux instances
du Worker ne peuvent jamais prendre le même document.

**Déclenchement par polling** (`modules/documents/services/ingestion-processor.service.ts`) :

```typescript
@Injectable()
export class IngestionProcessorService {
  constructor(
    private readonly documents: DocumentRepository,
    private readonly config: ConfigService,
    private readonly pipeline: PipelineService,   // orchestration OCR -> segmentation -> ...
  ) {}

  @Interval('poll-ingestion', 5000)   // ou lu depuis JOB_POLL_INTERVAL_MS via un provider custom
  async poll() {
    const document = await this.documents.reserverProchainDocument();
    if (!document) return;

    try {
      await this.pipeline.traiter(document);
      await this.documents.marquerDisponible(document.id);
    } catch (erreur) {
      await this.gererEchec(document, erreur);
    }
  }

  private async gererEchec(document: Document, erreur: Error) {
    const maxTentatives = this.config.get('JOB_MAX_ATTEMPTS');
    const backoffBase = this.config.get('JOB_BACKOFF_BASE_MS');
    const tentatives = document.tentatives + 1;

    if (tentatives >= maxTentatives) {
      await this.documents.marquerErreurDefinitive(document.id, erreur.message);
      return;
    }
    const delai = backoffBase * Math.pow(5, tentatives - 1);  // 1min, 5min, 25min
    await this.documents.replanifier(document.id, tentatives, erreur.message, delai);
  }
}
```

**File d'échecs (DLQ), sans infrastructure dédiée** — une simple requête :

```sql
SELECT * FROM document WHERE statut = 'erreur_definitive' ORDER BY cree_le;
```

Cette vue alimente directement l'écran « Gestion des documents » déjà prévu côté admin, avec une action
« réessayer » qui remet `statut = 'en_attente'` et `tentatives = 0`.

### `src/health/health.controller.ts`

```typescript
@Controller('health')
export class HealthController {
  constructor(
    private health: HealthCheckService,
    private db: TypeOrmHealthIndicator,
    private memory: MemoryHealthIndicator,
  ) {}

  @Get()
  @HealthCheck()
  check() {
    return this.health.check([
      () => this.db.pingCheck('database'),
      () => this.memory.checkHeap('memory_heap', 300 * 1024 * 1024),
    ]);
  }
}
```

---

## 7. Modules métier à scaffolder

Pour chacun des 10 modules listés en section 4, générer le squelette puis compléter manuellement selon la
structure imposée :

```bash
nest g module modules/roles
nest g controller modules/roles/controllers/roles --flat
nest g service modules/roles/services/roles --flat
```

Répéter pour : `auth`, `ecoles`, `utilisateurs`, `roles`, `affectations`, `espaces-documentaires`,
`documents`, `signalements`, `audit`, `rag`. Créer ensuite manuellement dans chaque module les dossiers
`repositories/`, `dto/`, `entities/`, `events/` et le fichier `index.ts` qui ne réexporte que le module
NestJS lui-même.

---

## 8. Scripts `package.json`

```json
{
  "scripts": {
    "start:dev": "nest start --watch",
    "build": "nest build",
    "start:prod": "node dist/main",
    "migration:generate": "typeorm-ts-node-commonjs migration:generate -d src/database/data-source.ts",
    "migration:run": "typeorm-ts-node-commonjs migration:run -d src/database/data-source.ts",
    "test": "jest",
    "test:e2e": "jest --config ./test/jest-e2e.json",
    "lint": "eslint \"{src,apps,libs,test}/**/*.ts\" --fix"
  }
}
```

---

## 9. CI/CD — squelette GitHub Actions

`.github/workflows/ci.yml` :

```yaml
name: CI
on: [push, pull_request]
jobs:
  build-and-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20' }
      - run: npm ci
      - run: npm run lint
      - run: npm run build
      - run: npm run test
```

Le déploiement (build image Docker, push GHCR, déploiement Railway/Render) s'ajoute dans un second
workflow une fois l'API stable — non requis pour l'initialisation.

---

## 10. Checklist de vérification finale

- [ ] `docker compose up -d` démarre Postgres et Redis sans erreur
- [ ] `npm run start:dev` démarre l'API sans erreur de validation d'environnement (Joi)
- [ ] `GET /health` répond `200` avec le statut de la base de données
- [ ] `GET /docs` affiche l'interface Swagger
- [ ] `npm run migration:generate` puis `migration:run` s'exécutent sans erreur sur une entité de test
- [ ] Deux instances locales du Worker lancées simultanément ne traitent jamais le même document (test du
      verrouillage `FOR UPDATE SKIP LOCKED`)
- [ ] Un document dont le traitement échoue systématiquement passe bien en `erreur_definitive` après
      `JOB_MAX_ATTEMPTS` tentatives, avec le message d'erreur conservé dans `derniereErreur`
- [ ] `npm run lint` ne remonte aucune violation de frontière de module
- [ ] La vérification du jeton Google valide bien le claim `hd` contre le domaine Workspace enregistré
      pour l'école de l'utilisateur (table `Ecole`), et non une valeur globale unique — c'est le point
      précis qui a motivé de garder une authentification personnalisée plutôt que Supabase Auth (v1.2)

---

## 11. Explicitement hors périmètre de cette initialisation

Éléments déjà discutés mais reportés après la mise en production initiale (non bloquants pour janvier) :

- Sentry (capture d'erreurs)
- Métriques Prometheus
- Circuit breaker sur les appels LLM/embeddings
- CQRS
- Contrôle fin de la concurrence du polling (limiter à N documents traités en parallèle) — à ajouter si
  le volume d'ingestion le justifie ; un seul `@Interval` suffit pour le MVP
- `@angular/aria` côté frontend (sans lien avec ce document, pour mémoire)

Ces éléments s'ajoutent sans remettre en cause la structure posée ici.
