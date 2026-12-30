import {
  BadRequestException,
  ForbiddenException,
  PayloadTooLargeException,
  ServiceUnavailableException
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UserRole } from '@gdg/types';
import { StorageController } from './storage.controller';
import { StorageService } from './storage.service';
import { SupabaseStorageProvider } from './supabase-storage.provider';
import { APP_MEDIA_BUDGET_BYTES, USER_PRIVATE_BUDGET_BYTES } from './storage-provider.interface';

function makeConfig(configured = true): ConfigService {
  const map: Record<string, string | undefined> = configured
    ? {
        'supabase.url': 'https://tduospgqbxmfaulpxeot.supabase.co',
        'supabase.serviceRoleKey': 'test-service-role-key',
        'supabase.publicBucket': 'event-media',
        'supabase.privateBucket': 'user-private'
      }
    : {
        'supabase.publicBucket': 'event-media',
        'supabase.privateBucket': 'user-private'
      };
  return { get: jest.fn((key: string) => map[key]) } as unknown as ConfigService;
}

describe('SupabaseStorageProvider & StorageService', () => {
  it('reports configured=false and throws ServiceUnavailableException when credentials are missing', async () => {
    const provider = new SupabaseStorageProvider(makeConfig(false));
    const service = new StorageService(provider);

    expect(service.isConfigured()).toBe(false);
    expect(service.getStatus()).toEqual({
      provider: 'supabase',
      configured: false,
      s3Configured: false,
      supabaseConfigured: false,
      buckets: {
        appMedia: { name: 'event-media', public: true, budgetBytes: APP_MEDIA_BUDGET_BYTES },
        userPrivate: { name: 'user-private', public: false, budgetBytes: USER_PRIVATE_BUDGET_BYTES }
      }
    });
    await expect(
      service.createEventImageUpload('evt-1', { name: 'a.png', type: 'image/png', size: 100 })
    ).rejects.toThrow(ServiceUnavailableException);
  });

  it('blocks publicUrl on user_private scope', () => {
    const provider = new SupabaseStorageProvider(makeConfig(true));
    expect(() => provider.getPublicUrl('user_private', 'users/u1/doc.pdf')).toThrow(
      ForbiddenException
    );
  });

  it('validates MIME types, file sizes, and path traversal', async () => {
    const provider = new SupabaseStorageProvider(makeConfig(false));
    const service = new StorageService(provider);

    await expect(
      service.uploadBuffer({
        scope: 'app_media',
        folder: 'events',
        originalName: 'evil.exe',
        mimeType: 'application/x-msdownload',
        buffer: Buffer.from('MZ')
      })
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.uploadBuffer({
        scope: 'app_media',
        folder: 'events',
        originalName: 'doc.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('%PDF')
      })
    ).rejects.toThrow('Only image files are allowed');

    expect(() => service.sanitizePath('../secrets.txt')).toThrow(BadRequestException);
    expect(() => service.sanitizePath('users/u1/file\x00.pdf')).toThrow(BadRequestException);
  });

  it('uploads, signs, inspects metadata, and deletes via mocked provider', async () => {
    const mockProvider = {
      providerName: 'supabase',
      isConfigured: jest.fn().mockReturnValue(true),
      resolveBucket: jest.fn((s: string) => (s === 'app_media' ? 'event-media' : 'user-private')),
      uploadBuffer: jest.fn().mockResolvedValue({
        provider: 'supabase',
        bucket: 'user-private',
        path: 'users/u1/uuid.pdf',
        scope: 'user_private',
        size: 12,
        mimeType: 'application/pdf',
        publicUrl: null
      }),
      createSignedUploadUrl: jest.fn(),
      getSignedDownloadUrl: jest.fn().mockResolvedValue('https://signed.example/doc.pdf'),
      getPublicUrl: jest.fn().mockReturnValue('https://public.example/img.png'),
      deleteObject: jest.fn().mockResolvedValue({ deleted: true, path: 'users/u1/uuid.pdf' }),
      getObjectMetadata: jest.fn().mockResolvedValue({
        provider: 'supabase',
        bucket: 'user-private',
        path: 'users/u1/uuid.pdf',
        size: 12,
        mimeType: 'application/pdf',
        createdAt: '2026-12-27T00:00:00Z',
        updatedAt: '2026-12-27T00:00:00Z'
      })
    };

    const service = new StorageService(mockProvider as never);
    const uploaded = await service.uploadBuffer({
      scope: 'user_private',
      folder: 'users/u1',
      originalName: 'id.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4-test')
    });
    expect(uploaded.publicUrl).toBeNull();
    expect(uploaded.bucket).toBe('user-private');

    const signed = await service.getSignedDownloadUrl('user_private', 'users/u1/uuid.pdf', 300);
    expect(signed).toBe('https://signed.example/doc.pdf');

    const meta = await service.getMetadata('user_private', 'users/u1/uuid.pdf');
    expect(meta.size).toBe(12);

    const del = await service.deleteFile('user_private', 'users/u1/uuid.pdf');
    expect(del).toEqual({ deleted: true, path: 'users/u1/uuid.pdf' });
  });
});

describe('StorageController authorization', () => {
  it('enforces participant ownership on private files and blocks public media uploads', async () => {
    const storageService = {
      sanitizePath: (p: string) => p.replace(/^\/+/, ''),
      uploadBuffer: jest.fn().mockResolvedValue({
        provider: 'supabase',
        bucket: 'user-private',
        path: 'users/u1/file.pdf',
        scope: 'user_private',
        size: 10,
        mimeType: 'application/pdf',
        publicUrl: null
      }),
      getSignedDownloadUrl: jest.fn().mockResolvedValue('https://signed.example/u1'),
      getMetadata: jest.fn().mockResolvedValue({ path: 'users/u1/file.pdf', size: 10 }),
      deleteFile: jest.fn().mockResolvedValue({ deleted: true, path: 'users/u1/file.pdf' })
    };
    const auditService = { log: jest.fn().mockResolvedValue(undefined) };
    const controller = new StorageController(storageService as never, auditService as never);

    await expect(
      controller.upload(
        { originalname: 'banner.png', mimetype: 'image/png', size: 10, buffer: Buffer.from('x') },
        'app_media',
        'events',
        'u1',
        UserRole.PARTICIPANT
      )
    ).rejects.toThrow(ForbiddenException);

    await expect(
      controller.signedUrl('user_private', 'users/u2/secret.pdf', '300', 'u1', UserRole.PARTICIPANT)
    ).rejects.toThrow(ForbiddenException);

    await expect(
      controller.remove('user_private', 'users/u2/secret.pdf', 'u1', UserRole.PARTICIPANT)
    ).rejects.toThrow(ForbiddenException);

    const signed = await controller.signedUrl(
      'user_private',
      'users/u1/file.pdf',
      '300',
      'u1',
      UserRole.PARTICIPANT
    );
    expect(signed.url).toBe('https://signed.example/u1');
  });
});

describe('StorageService quotas and concurrency', () => {
  it('enforces 500 MB user_private and 1 GB app_media aggregate quotas', async () => {
    const pdfBuf = (size: number) => {
      const b = Buffer.alloc(size);
      Buffer.from('%PDF-1.4').copy(b);
      return b;
    };
    const pngBuf = (size: number) => {
      const b = Buffer.alloc(size);
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b);
      return b;
    };

    const provider = {
      providerName: 'supabase',
      isConfigured: () => true,
      resolveBucket: (scope: string) => (scope === 'app_media' ? 'event-media' : 'user-private'),
      getBucketUsageBytes: jest.fn().mockResolvedValue(USER_PRIVATE_BUDGET_BYTES - 15),
      uploadBuffer: jest.fn()
    };
    const service = new StorageService(provider as never);

    await expect(
      service.uploadBuffer({
        scope: 'user_private',
        folder: 'users/u1',
        originalName: 'doc.pdf',
        mimeType: 'application/pdf',
        buffer: pdfBuf(16)
      })
    ).rejects.toThrow(PayloadTooLargeException);

    provider.getBucketUsageBytes.mockResolvedValue(APP_MEDIA_BUDGET_BYTES - 15);
    await expect(
      service.uploadBuffer({
        scope: 'app_media',
        folder: 'events/e1',
        originalName: 'banner.png',
        mimeType: 'image/png',
        buffer: pngBuf(16)
      })
    ).rejects.toThrow(PayloadTooLargeException);
  });

  it('prevents concurrent uploads from overrunning the aggregate quota', async () => {
    const pdfBuf = (size: number) => {
      const b = Buffer.alloc(size);
      Buffer.from('%PDF-1.4').copy(b);
      return b;
    };
    const provider = {
      providerName: 'supabase',
      isConfigured: () => true,
      resolveBucket: () => 'user-private',
      getBucketUsageBytes: jest.fn().mockResolvedValue(USER_PRIVATE_BUDGET_BYTES - 100),
      uploadBuffer: jest
        .fn()
        .mockImplementation(async (input: { buffer: Buffer; path: string }) => {
          await new Promise((resolve) => setTimeout(resolve, 20));
          return {
            provider: 'supabase',
            bucket: 'user-private',
            path: input.path,
            scope: 'user_private',
            size: input.buffer.length,
            mimeType: 'application/pdf',
            publicUrl: null
          };
        })
    };
    const service = new StorageService(provider as never);

    const results = await Promise.allSettled([
      service.uploadBuffer({
        scope: 'user_private',
        folder: 'users/u1',
        originalName: 'first.pdf',
        mimeType: 'application/pdf',
        buffer: pdfBuf(60)
      }),
      service.uploadBuffer({
        scope: 'user_private',
        folder: 'users/u1',
        originalName: 'second.pdf',
        mimeType: 'application/pdf',
        buffer: pdfBuf(60)
      })
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(PayloadTooLargeException);
  });

  it('acquires a PostgreSQL advisory lock inside a transaction for multi-instance quota checks', async () => {
    const pdfBuf = (size: number) => {
      const b = Buffer.alloc(size);
      Buffer.from('%PDF-1.4').copy(b);
      return b;
    };
    const provider = {
      providerName: 's3',
      isConfigured: () => true,
      resolveBucket: () => 'user-private',
      uploadBuffer: jest.fn().mockResolvedValue({
        provider: 's3',
        bucket: 'user-private',
        path: 'users/u1/doc.pdf',
        scope: 'user_private',
        size: 50,
        mimeType: 'application/pdf',
        publicUrl: null
      })
    };
    const txCalls: string[] = [];
    const tx = jest.fn().mockImplementation(async (strings: TemplateStringsArray) => {
      const sqlText = strings.join(' ').trim();
      txCalls.push(sqlText);
      if (sqlText.includes('SUM')) {
        return [{ total_bytes: String(USER_PRIVATE_BUDGET_BYTES - 60) }];
      }
      return [];
    });
    const postgres = {
      isConfigured: true,
      withTransaction: jest
        .fn()
        .mockImplementation(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx))
    };

    const service = new StorageService(provider as never, undefined, postgres as never);
    await service.uploadBuffer({
      scope: 'user_private',
      folder: 'users/u1',
      originalName: 'doc.pdf',
      mimeType: 'application/pdf',
      buffer: pdfBuf(50)
    });

    expect(postgres.withTransaction).toHaveBeenCalledTimes(1);
    expect(txCalls.some((q) => q.includes('pg_advisory_xact_lock'))).toBe(true);
    expect(txCalls.some((q) => q.includes('FROM storage.objects'))).toBe(true);
  });
});
