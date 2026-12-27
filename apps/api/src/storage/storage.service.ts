import {
  BadRequestException,
  Injectable,
  Optional,
  PayloadTooLargeException,
  ServiceUnavailableException
} from '@nestjs/common';
import * as crypto from 'crypto';
import { PostgresService } from '../database/postgres.service';
import { S3StorageProvider } from './s3-storage.provider';
import {
  APP_MEDIA_BUDGET_BYTES,
  MAX_STORAGE_FILE_BYTES,
  ObjectStorageProvider,
  StorageMetadataResult,
  StorageScope,
  StorageUploadResult,
  USER_PRIVATE_BUDGET_BYTES
} from './storage-provider.interface';
import { SupabaseStorageProvider } from './supabase-storage.provider';

const ALLOWED_MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'application/pdf': 'pdf'
};

export function hasControlCharacters(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

export function verifyMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (!buffer || buffer.length < 12) return false;
  switch (mimeType) {
    case 'image/jpeg':
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case 'image/png':
      return (
        buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47
      );
    case 'image/gif':
      return buffer.subarray(0, 4).toString('ascii') === 'GIF8';
    case 'image/webp':
      return (
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    case 'application/pdf':
      return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    default:
      return false;
  }
}

@Injectable()
export class StorageService {
  private readonly quotaLocks = new Map<StorageScope, Promise<void>>();
  private readonly inFlightReservedBytes = new Map<StorageScope, number>();

  constructor(
    private readonly supabaseProvider: SupabaseStorageProvider,
    @Optional() private readonly s3Provider?: S3StorageProvider,
    @Optional() private readonly postgres?: PostgresService
  ) {}

  private get provider(): ObjectStorageProvider {
    return this.s3Provider?.isConfigured() ? this.s3Provider : this.supabaseProvider;
  }

  private get signedUploadProvider(): ObjectStorageProvider {
    return this.supabaseProvider.isConfigured() ? this.supabaseProvider : this.provider;
  }

  getBudgetBytes(scope: StorageScope): number {
    return scope === 'user_private' ? USER_PRIVATE_BUDGET_BYTES : APP_MEDIA_BUDGET_BYTES;
  }

  async getAggregateUsageBytes(scope: StorageScope): Promise<number> {
    const bucket = this.provider.resolveBucket(scope);
    if (this.postgres?.isConfigured) {
      const rows = await this.postgres.sql<Array<{ total_bytes: string | number }>>`
        SELECT COALESCE(SUM((metadata->>'size')::bigint), 0)::bigint AS total_bytes
        FROM storage.objects
        WHERE bucket_id = ${bucket}
      `;
      const raw = rows[0]?.total_bytes ?? 0;
      const parsed = typeof raw === 'number' ? raw : Number(raw);
      return Number.isFinite(parsed) ? parsed : 0;
    }

    if (this.provider.getBucketUsageBytes) {
      return this.provider.getBucketUsageBytes(scope);
    }

    return 0;
  }

  private async runWithScopeLock<T>(scope: StorageScope, task: () => Promise<T>): Promise<T> {
    const previous = this.quotaLocks.get(scope) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chained = previous.then(() => current);
    this.quotaLocks.set(scope, chained);

    await previous;
    try {
      return await task();
    } finally {
      release();
      if (this.quotaLocks.get(scope) === chained) {
        this.quotaLocks.delete(scope);
      }
    }
  }

  async withQuotaReservation<T>(
    scope: StorageScope,
    incomingBytes: number,
    operation: () => Promise<T>
  ): Promise<T> {
    const budgetBytes = this.getBudgetBytes(scope);

    if (this.postgres?.isConfigured) {
      const bucket = this.provider.resolveBucket(scope);
      return this.runWithScopeLock(scope, () =>
        this.postgres!.withTransaction(async (tx) => {
          await tx`SELECT pg_advisory_xact_lock(hashtext(${`storage_quota:${bucket}`}))`;
          const rows = await tx<Array<{ total_bytes: string | number }>>`
            SELECT COALESCE(SUM((metadata->>'size')::bigint), 0)::bigint AS total_bytes
            FROM storage.objects
            WHERE bucket_id = ${bucket}
          `;
          const raw = rows[0]?.total_bytes ?? 0;
          const usedBytes = typeof raw === 'number' ? raw : Number(raw);
          const safeUsed = Number.isFinite(usedBytes) ? usedBytes : 0;

          if (safeUsed + incomingBytes > budgetBytes) {
            throw new PayloadTooLargeException(
              `Storage quota exceeded for ${scope} (limit: ${budgetBytes} bytes)`
            );
          }

          return operation();
        })
      );
    }

    await this.runWithScopeLock(scope, async () => {
      const usedBytes = await this.getAggregateUsageBytes(scope);
      const reservedBytes = this.inFlightReservedBytes.get(scope) ?? 0;
      if (usedBytes + reservedBytes + incomingBytes > budgetBytes) {
        throw new PayloadTooLargeException(
          `Storage quota exceeded for ${scope} (limit: ${budgetBytes} bytes)`
        );
      }
      this.inFlightReservedBytes.set(scope, reservedBytes + incomingBytes);
    });

    try {
      return await operation();
    } finally {
      const currentReserved = this.inFlightReservedBytes.get(scope) ?? 0;
      this.inFlightReservedBytes.set(scope, Math.max(0, currentReserved - incomingBytes));
    }
  }

  isConfigured(): boolean {
    return this.provider.isConfigured();
  }

  getStatus() {
    return {
      provider: this.provider.providerName,
      configured: this.isConfigured(),
      s3Configured: Boolean(this.s3Provider?.isConfigured()),
      supabaseConfigured: this.supabaseProvider.isConfigured(),
      buckets: {
        appMedia: {
          name: this.provider.resolveBucket('app_media'),
          public: true,
          budgetBytes: APP_MEDIA_BUDGET_BYTES
        },
        userPrivate: {
          name: this.provider.resolveBucket('user_private'),
          public: false,
          budgetBytes: USER_PRIVATE_BUDGET_BYTES
        }
      }
    };
  }

  sanitizePath(rawPath: string): string {
    if (!rawPath || typeof rawPath !== 'string') {
      throw new BadRequestException('Storage path is required');
    }
    const normalized = rawPath.trim().replace(/^\/+/, '');
    if (
      !normalized ||
      normalized.includes('..') ||
      normalized.includes('\\') ||
      hasControlCharacters(normalized)
    ) {
      throw new BadRequestException('Invalid storage path');
    }
    return normalized;
  }

  private validateFile(
    file: { name: string; type: string; size: number },
    imageOnly = false
  ): string {
    if (
      typeof file.name !== 'string' ||
      !file.name ||
      file.name.includes('/') ||
      file.name.includes('\\') ||
      file.name.includes('..') ||
      hasControlCharacters(file.name) ||
      typeof file.type !== 'string' ||
      !Number.isFinite(file.size) ||
      file.size <= 0 ||
      file.size > MAX_STORAGE_FILE_BYTES
    ) {
      throw new BadRequestException('Files must be between 1 byte and 10 MB');
    }

    const ext = ALLOWED_MIME_EXTENSIONS[file.type];
    if (!ext) {
      throw new BadRequestException(
        'Unsupported file type. Allowed: JPEG, PNG, WebP, GIF, and PDF.'
      );
    }
    if (imageOnly && !file.type.startsWith('image/')) {
      throw new BadRequestException('Only image files are allowed');
    }
    return ext;
  }

  async createRegistrationUpload(
    registrationId: string,
    fieldId: string,
    file: { name: string; type: string; size: number }
  ): Promise<{ path: string; signedUrl: string; token: string }> {
    const ext = this.validateFile(file);
    const path = `registrations/${registrationId}/${fieldId}/${crypto.randomUUID()}.${ext}`;
    return this.withQuotaReservation('user_private', file.size, async () => {
      const res = await this.signedUploadProvider.createSignedUploadUrl('user_private', path);
      return { path: res.path, signedUrl: res.signedUrl, token: res.token };
    });
  }

  async createEventImageUpload(
    eventId: string,
    file: { name: string; type: string; size: number }
  ): Promise<{ path: string; signedUrl: string; token: string }> {
    const ext = this.validateFile(file, true);
    const path = `events/${eventId}/${crypto.randomUUID()}.${ext}`;
    return this.withQuotaReservation('app_media', file.size, async () => {
      const res = await this.signedUploadProvider.createSignedUploadUrl('app_media', path);
      return { path: res.path, signedUrl: res.signedUrl, token: res.token };
    });
  }

  async uploadBuffer(params: {
    scope: StorageScope;
    folder: string;
    originalName: string;
    mimeType: string;
    buffer: Buffer;
  }): Promise<StorageUploadResult> {
    const ext = this.validateFile(
      { name: params.originalName, type: params.mimeType, size: params.buffer.length },
      params.scope === 'app_media'
    );
    if (!verifyMagicBytes(params.buffer, params.mimeType)) {
      throw new BadRequestException('File contents do not match the declared file type');
    }
    const safeFolder = this.sanitizePath(params.folder).replace(/[^a-zA-Z0-9/_-]/g, '-');
    const path = `${safeFolder}/${crypto.randomUUID()}.${ext}`;
    return this.withQuotaReservation(params.scope, params.buffer.length, () =>
      this.provider.uploadBuffer({
        scope: params.scope,
        path,
        buffer: params.buffer,
        mimeType: params.mimeType,
        upsert: false
      })
    );
  }

  async getSignedDownloadUrl(
    scope: StorageScope,
    path: string,
    expiresInSeconds = 300
  ): Promise<string> {
    return this.provider.getSignedDownloadUrl(scope, this.sanitizePath(path), expiresInSeconds);
  }

  async downloadBuffer(scope: StorageScope, path: string): Promise<Buffer> {
    if (!this.provider.downloadBuffer) {
      throw new ServiceUnavailableException('Direct buffer download is not supported by provider');
    }
    return this.provider.downloadBuffer(scope, this.sanitizePath(path));
  }

  async getMetadata(scope: StorageScope, path: string): Promise<StorageMetadataResult> {
    return this.provider.getObjectMetadata(scope, this.sanitizePath(path));
  }

  async deleteFile(scope: StorageScope, path: string): Promise<{ deleted: boolean; path: string }> {
    return this.provider.deleteObject(scope, this.sanitizePath(path));
  }

  publicUrl(_bucket: string, path: string): string {
    return this.provider.getPublicUrl('app_media', this.sanitizePath(path));
  }

  async uploadCertificatePdfBuffer(
    eventId: string,
    certificateId: string,
    pdfBuffer: Buffer
  ): Promise<string> {
    const path = `certificates/${eventId}/${certificateId}.pdf`;
    if (!this.provider.isConfigured()) {
      return `/api/certificates/${certificateId}/pdf`;
    }
    try {
      await this.provider.uploadBuffer({
        scope: 'user_private',
        path,
        buffer: pdfBuffer,
        mimeType: 'application/pdf',
        upsert: true
      });
      return `/api/v1/storage/signed-url?scope=user_private&path=${encodeURIComponent(path)}`;
    } catch {
      return `/api/certificates/${certificateId}/pdf`;
    }
  }
}
