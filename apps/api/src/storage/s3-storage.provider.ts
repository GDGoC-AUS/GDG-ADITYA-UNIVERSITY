import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
  ObjectStorageProvider,
  StorageMetadataResult,
  StorageScope,
  StorageSignedUploadResult,
  StorageUploadInput,
  StorageUploadResult
} from './storage-provider.interface';

@Injectable()
export class S3StorageProvider implements ObjectStorageProvider {
  readonly providerName = 's3';
  private readonly logger = new Logger(S3StorageProvider.name);
  private readonly client: S3Client | null;
  private readonly publicBucket: string;
  private readonly privateBucket: string;
  private readonly publicBaseUrl: string | null;

  constructor(private readonly configService: ConfigService) {
    const endpoint = this.configService.get<string>('s3.endpoint');
    const region = this.configService.get<string>('s3.region') || 'ap-southeast-2';
    const accessKeyId = this.configService.get<string>('s3.accessKeyId');
    const secretAccessKey = this.configService.get<string>('s3.secretAccessKey');

    this.publicBucket =
      this.configService.get<string>('s3.publicBucket') ||
      this.configService.get<string>('supabase.publicBucket') ||
      'event-media';
    this.privateBucket =
      this.configService.get<string>('s3.privateBucket') ||
      this.configService.get<string>('supabase.privateBucket') ||
      'user-private';

    const configuredPublicBase = this.configService.get<string>('s3.publicBaseUrl');
    const supabaseUrl = this.configService.get<string>('supabase.url');
    if (configuredPublicBase) {
      this.publicBaseUrl = configuredPublicBase.replace(/\/+$/, '');
    } else if (supabaseUrl) {
      this.publicBaseUrl = `${supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/public`;
    } else if (endpoint) {
      try {
        const parsed = new URL(endpoint);
        this.publicBaseUrl = `${parsed.origin}/storage/v1/object/public`;
      } catch {
        this.publicBaseUrl = null;
      }
    } else {
      this.publicBaseUrl = null;
    }

    this.client =
      endpoint && accessKeyId && secretAccessKey
        ? new S3Client({
            endpoint,
            region,
            forcePathStyle: true,
            credentials: {
              accessKeyId,
              secretAccessKey
            }
          })
        : null;
  }

  isConfigured(): boolean {
    return Boolean(this.client);
  }

  resolveBucket(scope: StorageScope): string {
    return scope === 'app_media' ? this.publicBucket : this.privateBucket;
  }

  private requireClient(): S3Client {
    if (!this.client) {
      throw new ServiceUnavailableException(
        'S3 Storage is not configured (missing S3_ENDPOINT, S3_ACCESS_KEY_ID, or S3_SECRET_ACCESS_KEY)'
      );
    }
    return this.client;
  }

  async uploadBuffer(input: StorageUploadInput): Promise<StorageUploadResult> {
    const bucket = this.resolveBucket(input.scope);
    try {
      await this.requireClient().send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: input.path,
          Body: input.buffer,
          ContentType: input.mimeType
        })
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : 'S3 upload failed';
      this.logger.error(`S3 upload failed (${bucket}/${input.path}): ${message}`);
      throw new BadRequestException(message);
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

  async downloadBuffer(scope: StorageScope, path: string): Promise<Buffer> {
    const bucket = this.resolveBucket(scope);
    try {
      const response = await this.requireClient().send(
        new GetObjectCommand({
          Bucket: bucket,
          Key: path
        })
      );
      if (!response.Body) {
        throw new NotFoundException('Stored file not found');
      }
      const bytes = await response.Body.transformToByteArray();
      return Buffer.from(bytes);
    } catch (error) {
      if (this.isNotFoundError(error)) {
        throw new NotFoundException('Stored file not found');
      }
      const message = error instanceof Error ? error.message : 'Failed to download object';
      throw new BadRequestException(message);
    }
  }

  async createSignedUploadUrl(
    scope: StorageScope,
    path: string
  ): Promise<StorageSignedUploadResult> {
    const bucket = this.resolveBucket(scope);
    const signedUrl = await getSignedUrl(
      this.requireClient(),
      new PutObjectCommand({
        Bucket: bucket,
        Key: path
      }),
      { expiresIn: 300 }
    );

    return {
      provider: this.providerName,
      bucket,
      path,
      signedUrl,
      token: ''
    };
  }

  async getSignedDownloadUrl(
    scope: StorageScope,
    path: string,
    expiresInSeconds = 300
  ): Promise<string> {
    const bucket = this.resolveBucket(scope);
    const ttl = Math.min(Math.max(expiresInSeconds, 30), 3600);
    return getSignedUrl(
      this.requireClient(),
      new GetObjectCommand({
        Bucket: bucket,
        Key: path
      }),
      { expiresIn: ttl }
    );
  }

  getPublicUrl(scope: StorageScope, path: string): string {
    if (scope !== 'app_media') {
      throw new ForbiddenException('Public URLs are not permitted for private user storage');
    }
    if (!this.publicBaseUrl) {
      throw new ServiceUnavailableException('Public storage base URL is not configured');
    }
    const bucket = this.resolveBucket('app_media');
    return `${this.publicBaseUrl}/${bucket}/${path.replace(/^\/+/, '')}`;
  }

  async deleteObject(
    scope: StorageScope,
    path: string
  ): Promise<{ deleted: boolean; path: string }> {
    const bucket = this.resolveBucket(scope);
    try {
      await this.requireClient().send(
        new DeleteObjectCommand({
          Bucket: bucket,
          Key: path
        })
      );
      return { deleted: true, path };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to delete object from S3';
      throw new BadRequestException(message);
    }
  }

  async getObjectMetadata(
    scope: StorageScope,
    path: string
  ): Promise<StorageMetadataResult> {
    const bucket = this.resolveBucket(scope);
    try {
      const head = await this.requireClient().send(
        new HeadObjectCommand({
          Bucket: bucket,
          Key: path
        })
      );
      return {
        provider: this.providerName,
        bucket,
        path,
        size: typeof head.ContentLength === 'number' ? head.ContentLength : null,
        mimeType: head.ContentType ?? null,
        createdAt: head.LastModified ? head.LastModified.toISOString() : null,
        updatedAt: head.LastModified ? head.LastModified.toISOString() : null
      };
    } catch (error) {
      if (this.isNotFoundError(error)) {
        throw new NotFoundException('Stored file not found');
      }
      const message = error instanceof Error ? error.message : 'Unable to inspect object metadata';
      throw new BadRequestException(message);
    }
  }

  async getBucketUsageBytes(scope: StorageScope): Promise<number> {
    const bucket = this.resolveBucket(scope);
    const client = this.requireClient();
    let totalBytes = 0;
    let continuationToken: string | undefined;

    do {
      const page = await client.send(
        new ListObjectsV2Command({
          Bucket: bucket,
          ContinuationToken: continuationToken
        })
      );
      for (const item of page.Contents ?? []) {
        if (typeof item.Size === 'number') {
          totalBytes += item.Size;
        }
      }
      continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (continuationToken);

    return totalBytes;
  }

  private isNotFoundError(error: unknown): boolean {
    if (!error || typeof error !== 'object') return false;
    const candidate = error as { name?: string; $metadata?: { httpStatusCode?: number } };
    return (
      candidate.name === 'NotFound' ||
      candidate.name === 'NoSuchKey' ||
      candidate.$metadata?.httpStatusCode === 404
    );
  }
}
