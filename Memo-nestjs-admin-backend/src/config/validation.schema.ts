import * as Joi from 'joi';

export const validationSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'production', 'test').default('development'),
  PORT: Joi.number().default(3000),
  ALLOWED_ORIGINS: Joi.string().optional(),
  CORS_ORIGIN: Joi.string().default('http://localhost:4200'),

  DATABASE_URL: Joi.string().uri().required(),
  DB_SSL: Joi.boolean().default(false),

  SUPABASE_URL: Joi.string().uri().optional(),
  SUPABASE_PUBLISHABLE_KEY: Joi.string().optional(),
  SUPABASE_SECRET_KEY: Joi.string().optional(),
  SUPABASE_JWKS_URL: Joi.string().uri().optional(),
  SUPABASE_STORAGE_BUCKET: Joi.string().default('documents'),

  REDIS_HOST: Joi.string().required(),
  REDIS_PORT: Joi.number().required(),
  REDIS_PASSWORD: Joi.string().allow('').optional(),

  GOOGLE_CLIENT_ID: Joi.string().optional(),
  GOOGLE_CLIENT_IDS: Joi.string().required(),
  JWT_ISSUER: Joi.string().uri().optional(),
  JWT_SECRET: Joi.string().min(32).required(),
  JWT_ACCESS_TTL: Joi.string().default('15m'),
  REFRESH_TTL_DAYS: Joi.number().default(30),
  BCRYPT_ROUNDS: Joi.number().min(10).default(12),
  COOKIE_SECURE: Joi.boolean().default(false),

  SEED_ADMIN_EMAIL: Joi.string().email({ tlds: { allow: false } }).optional(),
  SEED_ADMIN_PASSWORD: Joi.string().min(12).optional(),

  THROTTLE_TTL: Joi.number().default(60),
  THROTTLE_LIMIT: Joi.number().default(30),

  JOB_POLL_INTERVAL_MS: Joi.number().default(5000),
  JOB_MAX_ATTEMPTS: Joi.number().default(3),
  JOB_BACKOFF_BASE_MS: Joi.number().default(60000),

  // RAG : modèles d'IA (Gemini) et indexation
  GEMINI_API_KEY: Joi.string().optional(),
  GEMINI_EMBEDDING_MODEL: Joi.string().default('gemini-embedding-001'),
  /** « gemini » en temps normal ; « factice » pour développer ou tester sans clé ni quota. */
  EMBEDDING_PROVIDER: Joi.string().valid('gemini', 'factice').default('gemini'),
  /** Langues de l'OCR (codes Tesseract). */
  OCR_LANGUES: Joi.string().default('fra+eng'),
  /** Dossier où Tesseract garde ses données de langue (téléchargées une seule fois). */
  TESSERACT_CACHE_PATH: Joi.string().optional(),
  /** Nombre maximal de pages traitées par document. */
  RAG_PAGES_MAX: Joi.number().integer().min(1).default(300),

  // RAG : recherche (étape 3)
  /** Reranker : « aucun » (ordre RRF, aucun jeton consommé) ou « gemini » (Gemini Flash). */
  RERANKER: Joi.string().valid('aucun', 'gemini').default('aucun'),
  /** Délai maximal du reranker, au-delà duquel l'ordre RRF est gardé. */
  RERANKER_TIMEOUT_MS: Joi.number().integer().min(100).default(2500),
  /** Modèle du reranker ; vide : celui de GEMINI_LLM_MODEL. */
  GEMINI_RERANKER_MODEL: Joi.string().allow('').optional(),
  /** Similarité minimale (0 à 1) d'un passage trouvé par le sens pour être jugé pertinent. */
  RAG_SEUIL_SIMILARITE: Joi.number().min(0).max(1).default(0.55),
  /** Nombre de passages transmis au modèle de langage (5 à 8 selon le README RAG). */
  RAG_PASSAGES_PROMPT: Joi.number().integer().min(1).max(20).default(8),

  // RAG : rédaction des réponses (étape 4)
  /** « gemini » en temps normal ; « factice » pour tester sans clé ni quota. */
  LLM_PROVIDER: Joi.string().valid('gemini', 'factice').default('gemini'),
  /** Modèle Gemini Flash : les noms évoluent vite, vérifiez-le dans Google AI Studio. */
  GEMINI_LLM_MODEL: Joi.string().default('gemini-3.8-flash'),
  /** Niveau de « raisonnement » des modèles Gemini 3 et plus (low conseillé pour la vitesse). */
  GEMINI_THINKING_LEVEL: Joi.string().valid('minimal', 'low', 'medium', 'high').default('low'),
  /** Délai maximal d'un appel au modèle. */
  LLM_TIMEOUT_MS: Joi.number().integer().min(1000).default(30000),
  /** Longueur maximale d'une réponse, en jetons. */
  LLM_MAX_JETONS: Joi.number().integer().min(100).max(8000).default(800),

  // RAG : quota et caches (étape 7)
  /** Fuseau de la remise à zéro mensuelle du quota. */
  QUOTA_FUSEAU: Joi.string().default('Africa/Douala'),
  /** Cache du RAG : « redis » (repli automatique en mémoire si Redis est absent), « memoire » ou « aucun ». */
  RAG_CACHE: Joi.string().valid('redis', 'memoire', 'aucun').default('redis'),
  /** Durée de vie, en secondes, des espaces accessibles en cache (invalidés aussi par événements). */
  RAG_CACHE_ACCES_TTL: Joi.number().integer().min(5).max(3600).default(120),
});
