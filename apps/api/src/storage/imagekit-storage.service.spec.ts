import {
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ImageKitStorageService,
  validateFileId,
  validateObjectKey,
  verifyMagicBytes
} from './imagekit-storage.service';

const PNG_HEADER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const JPEG_HEADER = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
const PDF_HEADER = Buffer.from('%PDF-1.7\n1 0 obj', 'ascii');

function makeService(values: Record<string, string | undefined> = {}) {
  const config = {
    get: jest.fn((key: string) => values[key])
  } as unknown as ConfigService;
  return new ImageKitStorageService(config);
}

const configuredEnv = {
  'imagekit.publicKey': 'public_test_key',
  'imagekit.privateKey': 'private_test_key',
  'imagekit.urlEndpoint': 'https://ik.imagekit.io/gdg-test/'
};

describe('ImageKitStorageService', () => {
  it('validates magic bytes strictly for allowed MIME types', () => {
    expect(verifyMagicBytes(PNG_HEADER, 'image/png')).toBe(true);
    expect(verifyMagicBytes(JPEG_HEADER, 'image/jpeg')).toBe(true);
    expect(verifyMagicBytes(PDF_HEADER, 'application/pdf')).toBe(true);
    expect(verifyMagicBytes(PNG_HEADER, 'image/jpeg')).toBe(false);
    expect(verifyMagicBytes(Buffer.from('<svg></svg>'), 'image/svg+xml')).toBe(false);
  });

  it('validates object keys and fileIds against path traversal and invalid input', () => {
    expect(() => validateObjectKey('../secret.sql')).toThrow(BadRequestException);
    expect(() => validateObjectKey('private/../public/a.png')).toThrow(BadRequestException);
    expect(() => validateObjectKey('unscoped/file.png')).toThrow(BadRequestException);
    expect(validateObjectKey('/private/documents/test.pdf')).toBe('private/documents/test.pdf');
    expect(validateObjectKey('public/events/banner.webp')).toBe('public/events/banner.webp');

    expect(() => validateFileId('../bad')).toThrow(BadRequestException);
    expect(() => validateFileId('short')).toThrow(BadRequestException);
    expect(validateFileId('67ab12cd34ef567890')).toBe('67ab12cd34ef567890');
  });

  it('rejects SVG uploads, spoofed MIME types, and oversized images', () => {
    const service = makeService(configuredEnv);
    expect(() =>
      service.validateUpload({ originalName: 'evil.svg', mimeType: 'image/svg+xml', size: 100 })
    ).toThrow(BadRequestException);

    expect(() =>
      service.validateUpload({
        originalName: 'fake.png',
        mimeType: 'image/png',
        size: JPEG_HEADER.length,
        buffer: JPEG_HEADER
      })
    ).toThrow(BadRequestException);

    expect(() =>
      service.validateUpload({
        originalName: 'huge.png',
        mimeType: 'image/png',
        size: 6 * 1024 * 1024
      })
    ).toThrow(BadRequestException);
  });

  it('fails explicitly with 503 when ImageKit credentials are not configured', async () => {
    const service = makeService();
    expect(service.isConfigured()).toBe(false);
    await expect(
      service.uploadBuffer({
        buffer: PNG_HEADER,
        originalName: 'test.png',
        mimeType: 'image/png',
        visibility: 'private',
        folder: 'events'
      })
    ).rejects.toThrow(ServiceUnavailableException);
    expect(() => service.getSignedDownloadUrl('private/events/a.png')).toThrow(
      ServiceUnavailableException
    );
  });

  it('prevents storing backups under public visibility', async () => {
    const service = makeService(configuredEnv);
    await expect(
      service.uploadBuffer({
        buffer: PDF_HEADER,
        originalName: 'dump.pdf',
        mimeType: 'application/pdf',
        visibility: 'public',
        folder: 'backups'
      })
    ).rejects.toThrow(BadRequestException);
  });

  it('uploads public and private assets properly via ImageKit SDK', async () => {
    const service = makeService(configuredEnv);
    const mockUpload = jest
      .fn()
      .mockResolvedValueOnce({
        fileId: 'file_pub_123456',
        filePath: '/public/events/banner.png',
        url: 'https://ik.imagekit.io/gdg-test/public/events/banner.png',
        size: PNG_HEADER.length
      })
      .mockResolvedValueOnce({
        fileId: 'file_priv_123456',
        filePath: '/private/documents/doc.pdf',
        url: 'https://ik.imagekit.io/gdg-test/private/documents/doc.pdf',
        size: PDF_HEADER.length
      });

    (service as unknown as { client: { files: { upload: jest.Mock } } }).client = {
      files: { upload: mockUpload }
    };

    const pub = await service.uploadBuffer({
      buffer: PNG_HEADER,
      originalName: 'banner.png',
      mimeType: 'image/png',
      visibility: 'public',
      folder: 'events'
    });
    expect(pub.fileId).toBe('file_pub_123456');
    expect(pub.url).toBe('https://ik.imagekit.io/gdg-test/public/events/banner.png');
    expect(mockUpload).toHaveBeenCalledWith(
      expect.objectContaining({ folder: '/public/events', isPrivateFile: false })
    );

    const priv = await service.uploadBuffer({
      buffer: PDF_HEADER,
      originalName: 'doc.pdf',
      mimeType: 'application/pdf',
      visibility: 'private',
      folder: 'documents'
    });
    expect(priv.fileId).toBe('file_priv_123456');
    expect(priv.url).toBeNull(); // Private files never return raw unauthenticated URLs
    expect(mockUpload).toHaveBeenCalledWith(
      expect.objectContaining({ folder: '/private/documents', isPrivateFile: true })
    );
  });

  it('builds bounded signed URLs for private delivery', () => {
    const service = makeService(configuredEnv);
    const buildSrc = jest
      .fn()
      .mockReturnValue('https://ik.imagekit.io/gdg-test/private/a.pdf?ik-s=sig');
    (service as unknown as { client: { helper: { buildSrc: jest.Mock } } }).client = {
      helper: { buildSrc }
    };

    const url = service.getSignedDownloadUrl('private/documents/a.pdf', 99999);
    expect(url).toContain('ik-s=sig');
    expect(buildSrc).toHaveBeenCalledWith({
      src: '/private/documents/a.pdf',
      urlEndpoint: 'https://ik.imagekit.io/gdg-test',
      signed: true,
      expiresIn: 3600
    });
  });

  it('deletes assets by fileId and by key (throwing 404 when missing)', async () => {
    const service = makeService(configuredEnv);
    const del = jest.fn().mockResolvedValue(undefined);
    const list = jest
      .fn()
      .mockResolvedValueOnce([{ type: 'file', fileId: 'file_lookup_12345' }])
      .mockResolvedValueOnce([]);

    (
      service as unknown as {
        client: { files: { delete: jest.Mock }; assets: { list: jest.Mock } };
      }
    ).client = {
      files: { delete: del },
      assets: { list }
    };

    expect(await service.deleteByFileId('file_direct_12345')).toEqual({
      deleted: true,
      fileId: 'file_direct_12345'
    });
    expect(del).toHaveBeenCalledWith('file_direct_12345');

    expect(await service.deleteByKey('public/events/banner.png')).toEqual({
      deleted: true,
      fileId: 'file_lookup_12345',
      key: 'public/events/banner.png'
    });

    await expect(service.deleteByKey('public/events/missing.png')).rejects.toThrow(
      NotFoundException
    );
  });
});
