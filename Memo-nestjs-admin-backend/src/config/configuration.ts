export default () => ({
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '3000', 10),
  allowedOrigins: process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : [],
  database: {
    url: process.env.DATABASE_URL,
    ssl: process.env.DB_SSL === 'true' || process.env.NODE_ENV === 'production',
  },
  supabase: {
    url: process.env.SUPABASE_URL,
    publishableKey: process.env.SUPABASE_PUBLISHABLE_KEY,
    secretKey: process.env.SUPABASE_SECRET_KEY,
    jwksUrl: process.env.SUPABASE_JWKS_URL,
    storageBucket: process.env.SUPABASE_STORAGE_BUCKET || 'documents',
  },
  redis: {
    host: process.env.REDIS_HOST,
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
  },
  auth: {
    googleClientId: process.env.GOOGLE_CLIENT_ID,
    jwtIssuer: process.env.JWT_ISSUER,
    jwtSecret: process.env.JWT_SECRET,
  },
  throttle: {
    ttl: parseInt(process.env.THROTTLE_TTL || '60', 10),
    limit: parseInt(process.env.THROTTLE_LIMIT || '30', 10),
  },
  jobs: {
    pollIntervalMs: parseInt(process.env.JOB_POLL_INTERVAL_MS || '5000', 10),
    maxAttempts: parseInt(process.env.JOB_MAX_ATTEMPTS || '3', 10),
    backoffBaseMs: parseInt(process.env.JOB_BACKOFF_BASE_MS || '60000', 10),
  },
});
