import { join } from 'path';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';

/**
 * Connexion à la base, partagée par les deux processus : l'API et le Worker du RAG.
 * Ils utilisent la même base Supabase (README RAG, 4.1).
 */
export function configurationTypeOrm(config: ConfigService, tailleDuPool?: number): TypeOrmModuleOptions {
  const isSsl =
    config.get<string>('NODE_ENV') === 'production' ||
    config.get<string>('DB_SSL') === 'true' ||
    config.get<boolean>('database.ssl') ||
    Boolean(config.get<string>('DATABASE_URL')?.includes('supabase.co'));

  return {
    type: 'postgres',
    url: config.get<string>('DATABASE_URL'),
    ssl: isSsl ? { rejectUnauthorized: false } : false,
    entities: [join(__dirname, '..', 'modules', '**', '*.entity{.ts,.js}')],
    synchronize: false,
    poolSize: tailleDuPool ?? (config.get<string>('NODE_ENV') === 'production' ? 10 : 5),
  };
}
