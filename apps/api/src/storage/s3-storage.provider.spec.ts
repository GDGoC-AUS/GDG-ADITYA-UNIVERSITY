import { ForbiddenException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3StorageProvider } from './s3-storage.provider';
import { StorageService } from './storage.service';
import { SupabaseStorageProvider } from './supabase-storage.provider';

describe('S3StorageProvider', () => {
  const createConfig = (values: Record<string, string | undefined>) =>
    ({
      get: (key: string) => values[key]
    }) as unknown as ConfigService;

  it('reports unconfigured when S3 credentials are missing', () => {
    const provider = new S3StorageProvider(createConfig({}));
    expect(provider.isConfigured()).toBe(false);
    expect(() => provider.getPublicUrl('user_private', 'users/u1/doc.pdf')).toThrow(
      ForbiddenException
    );
    expect(() => provider.getPublicUrl('app_media', 'events/e1/banner.png')).toThrow(
      ServiceUnavailableException
    );
  });

  it('configures forcePathStyle, resolves buckets, and builds public URLs for app_media', () => {
    const provider = new S3StorageProvider(
      createConfig({
        's3.endpoint': 'https://tduospgqbxmfaulpxeot.storage.supabase.co/storage/v1/s3',
        's3.region': 'ap-southeast-2',
        's3.accessKeyId': 'access-key',
        's3.secretAccessKey': 'secret-key',
        's3.publicBucket': 'event-media',
        's3.privateBucket': 'user-private',
        'supabase.url': 'https://tduospgqbxmfaulpxeot.supabase.co'
      })
    );

    expect(provider.isConfigured()).toBe(true);
    expect(provider.providerName).toBe('s3');
    expect(provider.resolveBucket('app_media')).toBe('event-media');
    expect(provider.resolveBucket('user_private')).toBe('user-private');
    expect(provider.getPublicUrl('app_media', 'events/e1/banner.png')).toBe(
      'https://tduospgqbxmfaulpxeot.supabase.co/storage/v1/object/public/event-media/events/e1/banner.png'
    );
    expect(() => provider.getPublicUrl('user_private', 'users/u1/file.pdf')).toThrow(
      ForbiddenException
    );
  });

  it('handles upload, download, metadata, signed URL, and delete via S3Client', async () => {
    const provider = new S3StorageProvider(
      createConfig({
        's3.endpoint': 'https://tduospgqbxmfaulpxeot.storage.supabase.co/storage/v1/s3',
        's3.region': 'ap-southeast-2',
        's3.accessKeyId': 'access-key',
        's3.secretAccessKey': 'secret-key',
        'supabase.url': 'https://tduospgqbxmfaulpxeot.supabase.co'
      })
    );

    const sendMock = jest
      .fn()
      .mockImplementation(async (command: { constructor: { name: string } }) => {
        switch (command.constructor.name) {
          case 'PutObjectCommand':
            return {};
          case 'GetObjectCommand':
            return { Body: { transformToByteArray: async () => new Uint8Array([1, 2, 3]) } };
          case 'HeadObjectCommand':
            return {
              ContentLength: 3,
              ContentType: 'application/pdf',
              LastModified: new Date('2026-12-27T00:00:00.000Z')
            };
          case 'DeleteObjectCommand':
            return {};
          default:
            return {};
        }
      });

    (provider as unknown as { client: { send: typeof sendMock; config: unknown } }).client.send =
      sendMock;

    const uploaded = await provider.uploadBuffer({
      scope: 'user_private',
      path: 'users/u1/doc.pdf',
      buffer: Buffer.from([1, 2, 3]),
      mimeType: 'application/pdf'
    });
    expect(uploaded.provider).toBe('s3');
    expect(uploaded.publicUrl).toBeNull();

    const downloaded = await provider.downloadBuffer('user_private', 'users/u1/doc.pdf');
    expect(downloaded).toEqual(Buffer.from([1, 2, 3]));

    const meta = await provider.getObjectMetadata('user_private', 'users/u1/doc.pdf');
    expect(meta).toMatchObject({
      provider: 's3',
      bucket: 'user-private',
      path: 'users/u1/doc.pdf',
      size: 3,
      mimeType: 'application/pdf'
    });

    const signed = await provider.getSignedDownloadUrl('user_private', 'users/u1/doc.pdf', 120);
    expect(signed).toContain('X-Amz-Signature=');

    const deleted = await provider.deleteObject('user_private', 'users/u1/doc.pdf');
    expect(deleted).toEqual({ deleted: true, path: 'users/u1/doc.pdf' });

    sendMock.mockRejectedValueOnce({ name: 'NotFound', $metadata: { httpStatusCode: 404 } });
    await expect(
      provider.getObjectMetadata('user_private', 'users/u1/missing.pdf')
    ).rejects.toThrow(NotFoundException);
  });

  it('prefers S3StorageProvider over SupabaseStorageProvider in StorageService when S3 is configured', () => {
    const supabaseProvider = new SupabaseStorageProvider(createConfig({}));
    const s3Provider = new S3StorageProvider(
      createConfig({
        's3.endpoint': 'https://tduospgqbxmfaulpxeot.storage.supabase.co/storage/v1/s3',
        's3.region': 'ap-southeast-2',
        's3.accessKeyId': 'access-key',
        's3.secretAccessKey': 'secret-key'
      })
    );
    const service = new StorageService(supabaseProvider, s3Provider);
    const status = service.getStatus();
    expect(status.provider).toBe('s3');
    expect(status.s3Configured).toBe(true);
    expect(status.supabaseConfigured).toBe(false);
  });
});
