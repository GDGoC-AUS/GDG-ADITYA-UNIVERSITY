import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { UserRole } from '@gdg/types';
import { MediaController } from './media.controller';

describe('MediaController', () => {
  const imagekit = {
    isConfigured: jest.fn().mockReturnValue(true),
    uploadBuffer: jest.fn(),
    getSignedDownloadUrl: jest.fn(),
    deleteByFileId: jest.fn(),
    deleteByKey: jest.fn()
  };
  const auditService = { log: jest.fn().mockResolvedValue(undefined) };
  const controller = new MediaController(imagekit as never, auditService as never);

  beforeEach(() => jest.clearAllMocks());

  it('reports ImageKit status without leaking credentials', () => {
    expect(controller.status()).toEqual({ provider: 'imagekit', configured: true });
  });

  it('rejects missing upload payload', async () => {
    await expect(controller.upload(undefined, 'events', 'public', 'u-1')).rejects.toThrow(
      BadRequestException
    );
  });

  it('logs fileId and metadata in AuditLog on upload', async () => {
    imagekit.uploadBuffer.mockResolvedValue({
      fileId: 'ik_file_123456',
      key: 'public/events/abc.png',
      filePath: '/public/events/abc.png',
      visibility: 'public',
      size: 1200,
      mimeType: 'image/png',
      url: 'https://ik.imagekit.io/demo/public/events/abc.png'
    });

    const res = await controller.upload(
      { originalname: 'abc.png', mimetype: 'image/png', size: 1200, buffer: Buffer.alloc(16) },
      'events',
      'public',
      'actor-1'
    );
    expect(res.fileId).toBe('ik_file_123456');
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'actor-1',
        action: 'MEDIA_UPLOADED',
        entityType: 'ImageKitFile',
        entityId: 'ik_file_123456'
      })
    );
  });

  it('blocks non-SUPER_ADMIN from deleting backups', async () => {
    await expect(
      controller.remove(undefined, 'private/backups/dump.sql.gz', 'org-1', UserRole.ORGANIZER)
    ).rejects.toThrow(ForbiddenException);
    expect(imagekit.deleteByKey).not.toHaveBeenCalled();
  });

  it('allows SUPER_ADMIN to delete backups and logs audit event', async () => {
    imagekit.deleteByKey.mockResolvedValue({
      deleted: true,
      fileId: 'ik_bak_123456',
      key: 'private/backups/dump.sql.gz'
    });
    const res = await controller.remove(
      undefined,
      'private/backups/dump.sql.gz',
      'admin-1',
      UserRole.SUPER_ADMIN
    );
    expect(res.deleted).toBe(true);
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'MEDIA_DELETED',
        entityId: 'ik_bak_123456'
      })
    );
  });
});
