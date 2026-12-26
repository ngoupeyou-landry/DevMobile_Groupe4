import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

@Injectable()
export class SupabaseService implements OnModuleInit {
  private readonly logger = new Logger(SupabaseService.name);
  private client: SupabaseClient;
  private defaultBucket: string;

  constructor(private readonly configService: ConfigService) {
    this.defaultBucket =
      this.configService.get<string>('supabase.storageBucket') ||
      this.configService.get<string>('SUPABASE_STORAGE_BUCKET') ||
      'documents';
  }

  onModuleInit() {
    const supabaseUrl =
      this.configService.get<string>('supabase.url') ||
      this.configService.get<string>('SUPABASE_URL');
    const supabaseKey =
      this.configService.get<string>('supabase.secretKey') ||
      this.configService.get<string>('SUPABASE_SECRET_KEY') ||
      this.configService.get<string>('supabase.publishableKey') ||
      this.configService.get<string>('SUPABASE_PUBLISHABLE_KEY');

    if (!supabaseUrl || !supabaseKey) {
      this.logger.warn(
        'Supabase URL or Secret Key not provided. Supabase service is disabled.',
      );
      return;
    }

    this.client = createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    this.logger.log(`Supabase client initialized successfully with URL: ${supabaseUrl}`);
  }

  getClient(): SupabaseClient {
    if (!this.client) {
      throw new Error(
        'Supabase client is not initialized. Please verify SUPABASE_URL and SUPABASE_SECRET_KEY.',
      );
    }
    return this.client;
  }

  getDefaultBucket(): string {
    return this.defaultBucket;
  }

  /**
   * Uploads a file buffer or binary stream to a Supabase Storage bucket.
   */
  async uploadFile(
    filePath: string,
    fileBuffer: Buffer | Uint8Array,
    options?: {
      bucket?: string;
      contentType?: string;
      upsert?: boolean;
    },
  ) {
    const bucket = options?.bucket || this.defaultBucket;
    const { data, error } = await this.getClient().storage
      .from(bucket)
      .upload(filePath, fileBuffer, {
        contentType: options?.contentType,
        upsert: options?.upsert ?? true,
      });

    if (error) {
      this.logger.error(`Error uploading file to Supabase storage [${filePath}]: ${error.message}`);
      throw error;
    }

    return data;
  }

  /**
   * Generates a signed URL for private bucket access.
   */
  async createSignedUrl(
    filePath: string,
    expiresInSeconds = 3600,
    bucket?: string,
  ): Promise<string> {
    const targetBucket = bucket || this.defaultBucket;
    const { data, error } = await this.getClient().storage
      .from(targetBucket)
      .createSignedUrl(filePath, expiresInSeconds);

    if (error) {
      this.logger.error(`Error creating signed URL for [${filePath}]: ${error.message}`);
      throw error;
    }

    return data.signedUrl;
  }

  /**
   * Retrieves public URL of a file (for public buckets).
   */
  getPublicUrl(filePath: string, bucket?: string): string {
    const targetBucket = bucket || this.defaultBucket;
    const { data } = this.getClient().storage
      .from(targetBucket)
      .getPublicUrl(filePath);

    return data.publicUrl;
  }

  /**
   * Downloads a file from Supabase storage.
   */
  async downloadFile(filePath: string, bucket?: string): Promise<Blob> {
    const targetBucket = bucket || this.defaultBucket;
    const { data, error } = await this.getClient().storage
      .from(targetBucket)
      .download(filePath);

    if (error) {
      this.logger.error(`Error downloading file [${filePath}]: ${error.message}`);
      throw error;
    }

    return data;
  }

  /**
   * Deletes files from a storage bucket.
   */
  async deleteFiles(filePaths: string[], bucket?: string) {
    const targetBucket = bucket || this.defaultBucket;
    const { data, error } = await this.getClient().storage
      .from(targetBucket)
      .remove(filePaths);

    if (error) {
      this.logger.error(`Error deleting files [${filePaths.join(', ')}]: ${error.message}`);
      throw error;
    }

    return data;
  }
}
