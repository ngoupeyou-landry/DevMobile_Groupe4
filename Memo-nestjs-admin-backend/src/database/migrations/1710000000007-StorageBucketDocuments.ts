import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bucket Supabase Storage des fichiers originaux des documents (README Module RAG, 5.6).
 *
 * - Privé : aucune lecture publique. Sans aucune policy, tout accès par l'API publique de Supabase
 *   est refusé ; seul le backend (clé de service) lit et écrit. Les utilisateurs n'obtiennent un
 *   fichier que par une URL signée de courte durée, délivrée après vérification de l'espace.
 * - Limites contrôlées par Supabase lui-même, en plus des vérifications du backend :
 *   taille maximale et formats acceptés (PDF et images, cahier des charges 4.1).
 *
 * Le nom vient de SUPABASE_STORAGE_BUCKET (défaut « documents »), comme dans SupabaseService.
 * Sur une base PostgreSQL locale sans Supabase (schéma `storage` absent), la migration ne fait rien.
 */
const TAILLE_MAX_OCTETS = 50 * 1024 * 1024; // 50 Mo, plafonné par la limite globale du plan Supabase
const FORMATS_ACCEPTES = ['application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/heif'];

function nomBucket(): string {
  return (process.env.SUPABASE_STORAGE_BUCKET || 'documents').trim();
}

export class StorageBucketDocuments1710000000007 implements MigrationInterface {
  name = 'StorageBucketDocuments1710000000007';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await this.storageDisponible(queryRunner))) {
      console.warn('Schéma « storage » absent (base hors Supabase) : bucket non créé.');
      return;
    }

    const bucket = nomBucket();
    // Les colonnes de limites n'existent que dans les versions récentes de Supabase Storage
    if (await this.colonnesLimitesDisponibles(queryRunner)) {
      await queryRunner.query(
        `INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
         VALUES ($1, $1, false, $2, $3)
         ON CONFLICT (id) DO UPDATE
           SET public = false,
               file_size_limit = EXCLUDED.file_size_limit,
               allowed_mime_types = EXCLUDED.allowed_mime_types`,
        [bucket, TAILLE_MAX_OCTETS, FORMATS_ACCEPTES],
      );
    } else {
      await queryRunner.query(
        `INSERT INTO storage.buckets (id, name, public)
         VALUES ($1, $1, false)
         ON CONFLICT (id) DO UPDATE SET public = false`,
        [bucket],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (!(await this.storageDisponible(queryRunner))) return;

    // Par sécurité, le bucket n'est supprimé que s'il ne contient aucun fichier
    const bucket = nomBucket();
    const [{ nb }] = await queryRunner.query(
      `SELECT COUNT(*)::int AS nb FROM storage.objects WHERE bucket_id = $1`,
      [bucket],
    );
    if (nb > 0) {
      console.warn(`Bucket « ${bucket} » non supprimé : il contient ${nb} fichier(s).`);
      return;
    }
    await queryRunner.query(`DELETE FROM storage.buckets WHERE id = $1`, [bucket]);
  }

  private async storageDisponible(queryRunner: QueryRunner): Promise<boolean> {
    const [ligne] = await queryRunner.query(
      `SELECT to_regclass('storage.buckets') IS NOT NULL AS existe`,
    );
    return !!ligne?.existe;
  }

  private async colonnesLimitesDisponibles(queryRunner: QueryRunner): Promise<boolean> {
    const lignes = await queryRunner.query(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = 'storage' AND table_name = 'buckets'
         AND column_name IN ('file_size_limit', 'allowed_mime_types')`,
    );
    return lignes.length === 2;
  }
}
