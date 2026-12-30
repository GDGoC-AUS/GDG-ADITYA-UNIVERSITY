export type StorageScope = 'user_private' | 'app_media';

export const USER_PRIVATE_BUDGET_BYTES = 500 * 1024 * 1024; // 500 MB
export const APP_MEDIA_BUDGET_BYTES = 1024 * 1024 * 1024; // 1 GB
export const MAX_STORAGE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB per object

export interface StorageUploadInput {
  scope: StorageScope;
  path: string;
  buffer: Buffer;
  mimeType: string;
  upsert?: boolean;
}

export interface StorageUploadResult {
  provider: string;
  bucket: string;
  path: string;
  scope: StorageScope;
  size: number;
  mimeType: string;
  publicUrl: string | null;
}

export interface StorageSignedUploadResult {
  provider: string;
  bucket: string;
  path: string;
  signedUrl: string;
  token: string;
}

export interface StorageMetadataResult {
  provider: string;
  bucket: string;
  path: string;
  size: number | null;
  mimeType: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface ObjectStorageProvider {
  readonly providerName: string;
  isConfigured(): boolean;
  resolveBucket(scope: StorageScope): string;
  uploadBuffer(input: StorageUploadInput): Promise<StorageUploadResult>;
  downloadBuffer?(scope: StorageScope, path: string): Promise<Buffer>;
  createSignedUploadUrl(scope: StorageScope, path: string): Promise<StorageSignedUploadResult>;
  getSignedDownloadUrl(
    scope: StorageScope,
    path: string,
    expiresInSeconds?: number
  ): Promise<string>;
  getPublicUrl(scope: StorageScope, path: string): string;
  deleteObject(scope: StorageScope, path: string): Promise<{ deleted: boolean; path: string }>;
  getObjectMetadata(scope: StorageScope, path: string): Promise<StorageMetadataResult>;
  getBucketUsageBytes?(scope: StorageScope): Promise<number>;
}
