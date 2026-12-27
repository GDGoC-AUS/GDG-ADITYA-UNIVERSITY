import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  ObjectStorageProvider,
  StorageMetadataResult,
  StorageScope,
  StorageSignedUploadResult,
  StorageUploadInput,
  StorageUploadResult
} from './storage-provider.interface';

@Injectable()
export class SupabaseStorageProvider implements ObjectStorageProvider {
  readonly providerName = 'supabase';
  private readonly logger = new Logger(SupabaseStorageProvider.name);
  private readonly client: SupabaseClient | null;
  private readonly publicBucket: string;
  private readonly privateBucket: string;

  constructor(private readonly configService: ConfigService) {
    const url = this.configService.get<string>('supabase.url');
    const key = this.configService.get<string>('supabase.serviceRoleKey');
    this.publicBucket =
      this.configService.get<string>('supabase.publicBucket') || 'event-media';
    this.privateBucket =
      this.configService.get<string>('supabase.privateBucket') || 'user-private';

    this.client =
      url && key
        ? createClient(url, key, { auth: { persistSession: false } })
        : null;
  }

  isConfigured(): boolean {
    return Boolean(this.client);
  }

  resolveBucket(scope: StorageScope): string {
    return scope === 'app_media' ? this.publicBucket : this.privateBucket;
  }

  private requireClient(): SupabaseClient {
    if (!this.client) {
      throw new ServiceUnavailableException(
        'Supabase Storage is not configured (missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY)'
      );
    }
    return this.client;
  }

  async uploadBuffer(input: StorageUploadInput): Promise<StorageUploadResult> {
    const bucket = this.resolveBucket(input.scope);
    const { error } = await this.requireClient()
      .storage.from(bucket)
      .upload(input.path, input.buffer, {
        contentType: input.mimeType,
        upsert: Boolean(input.upsert)
      });

    if (error) {
      this.logger.error(`Supabase upload failed (${bucket}/${input.path}): ${error.message}`);
      throw new BadRequestException(error.message || 'Failed to upload file to storage');
    }

    const publicUrl =
      input.scope === 'app_media'
        ? this.getPublicUrl('app_media', input.path)
        : null;

    return {
      provider: this.providerName,
      bucket,
      path: input.path,
      scope: input.scope,
      size: input.buffer.length,
      mimeType: input.mimeType,
      publicUrl
    };
  }

  async createSignedUploadUrl(
    scope: StorageScope,
    path: string
  ): Promise<StorageSignedUploadResult> {
    const bucket = this.resolveBucket(scope);
    const { data, error } = await this.requireClient()
      .storage.from(bucket)
      .createSignedUploadUrl(path, { upsert: false });

    if (error || !data) {
      throw new BadRequestException(error?.message || 'Unable to create signed upload URL');
    }

    return {
      provider: this.providerName,
      bucket,
      path,
      signedUrl: data.signedUrl,
      token: data.token
    };
  }

  async getSignedDownloadUrl(
    scope: StorageScope,
    path: string,
    expiresInSeconds = 300
  ): Promise<string> {
    const bucket = this.resolveBucket(scope);
    const ttl = Math.min(Math.max(expiresInSeconds, 30), 3600);
    const { data, error } = await this.requireClient()
      .storage.from(bucket)
      .createSignedUrl(path, ttl);

    if (error || !data?.signedUrl) {
      throw new NotFoundException(error?.message || 'Unable to generate signed download URL');
    }
    return data.signedUrl;
  }

  getPublicUrl(scope: StorageScope, path: string): string {
    if (scope !== 'app_media') {
      throw new ForbiddenException('Public URLs are not permitted for private user storage');
    }
    const bucket = this.resolveBucket('app_media');
    const { data } = this.requireClient().storage.from(bucket).getPublicUrl(path);
    return data.publicUrl;
  }

  async deleteObject(
    scope: StorageScope,
    path: string
  ): Promise<{ deleted: boolean; path: string }> {
    const bucket = this.resolveBucket(scope);
    const { error } = await this.requireClient().storage.from(bucket).remove([path]);
    if (error) {
      throw new BadRequestException(error.message || 'Failed to delete object from storage');
    }
    return { deleted: true, path };
  }

  async getObjectMetadata(
    scope: StorageScope,
    path: string
  ): Promise<StorageMetadataResult> {
    const bucket = this.resolveBucket(scope);
    const lastSlash = path.lastIndexOf('/');
    const folder = lastSlash >= 0 ? path.slice(0, lastSlash) : '';
    const filename = lastSlash >= 0 ? path.slice(lastSlash + 1) : path;

    const { data, error } = await this.requireClient()
      .storage.from(bucket)
      .list(folder, { search: filename, limit: 10 });

    if (error) {
      throw new BadRequestException(error.message || 'Unable to inspect object metadata');
    }

    const match = (data || []).find((item) => item.name === filename);
    if (!match) {
      throw new NotFoundException('Stored file not found');
    }

    const meta = (match.metadata || {}) as Record<string, unknown>;
    return {
      provider: this.providerName,
      bucket,
      path,
      size: typeof meta.size === 'number' ? meta.size : null,
      mimeType: typeof meta.mimetype === 'string' ? meta.mimetype : null,
      createdAt: match.created_at ?? null,
      updatedAt: match.updated_at ?? null
    };
  }

  async getBucketUsageBytes(scope: StorageScope): Promise<number> {
    const bucket = this.resolveBucket(scope);
    const client = this.requireClient();
    const { data, error } = await client.storage.from(bucket).list('', { limit: 1000 });
    if (error) {
      this.logger.warn(`Unable to list bucket ${bucket} for usage calculation: ${error.message}`);
      return 0;
    }
    return (data || []).reduce((sum, item) => {
      const meta = (item.metadata || {}) as Record<string, unknown>;
      return sum + (typeof meta.size === 'number' ? meta.size : 0);
    }, 0);
  }
}
