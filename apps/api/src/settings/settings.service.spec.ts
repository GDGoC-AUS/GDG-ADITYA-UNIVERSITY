import { BadRequestException, ForbiddenException, ValidationPipe } from '@nestjs/common';
import { UserRole } from '@gdg/types';
import { SettingsService, UpdateSettingDto } from './settings.service';

describe('SettingsService & UpdateSettingDto', () => {
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true
  });

  it('accepts valid value and description through strict ValidationPipe', async () => {
    const payload = {
      value: [
        {
          url: 'https://tduospgqbxmfaulpxeot.supabase.co/storage/v1/object/public/event-media/collage/a.png',
          alt: 'GDG Workshop',
          column: 1,
          aspect: 'landscape'
        }
      ],
      description: 'Homepage two-column masonry collage'
    };
    const result = await pipe.transform(payload, {
      type: 'body',
      metatype: UpdateSettingDto
    });
    expect(result).toEqual(payload);
  });

  it('still rejects unknown properties and missing value', async () => {
    await expect(
      pipe.transform(
        { value: {}, unexpectedProp: true },
        { type: 'body', metatype: UpdateSettingDto }
      )
    ).rejects.toThrow(BadRequestException);

    await expect(
      pipe.transform({ description: 'missing value' }, { type: 'body', metatype: UpdateSettingDto })
    ).rejects.toThrow(BadRequestException);
  });

  it('upserts setting using parameterized JSON and records an audit log', async () => {
    const savedRow = {
      id: 'setting-1',
      key: 'site_profile',
      value: { tagline: 'Build together' },
      description: 'Profile',
      updatedAt: '2026-12-27T09:00:00.000Z'
    };
    const sqlMock = jest.fn().mockResolvedValue([savedRow]);
    const jsonMock = jest.fn((v: unknown) => ({ __json: v }));
    const db = { sql: sqlMock, json: jsonMock };
    const auditService = { log: jest.fn().mockResolvedValue(undefined) };

    const service = new SettingsService(db as never, auditService as never);
    const res = await service.upsert(
      'site_profile',
      { value: { tagline: 'Build together' }, description: 'Profile' },
      'admin-1'
    );

    expect(res).toEqual(savedRow);
    expect(jsonMock).toHaveBeenCalledWith({ tagline: 'Build together' });
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'admin-1',
        action: 'SITE_SETTING_UPDATED',
        entityType: 'SiteSetting',
        entityId: 'setting-1',
        metadata: { key: 'site_profile' }
      })
    );
  });

  it('forbids non-SUPER_ADMIN from changing the official contact email', async () => {
    const sqlMock = jest
      .fn()
      .mockResolvedValueOnce([{ value: { email: 'gdgaus.support@gmail.com' } }]);
    const db = { sql: sqlMock, json: jest.fn((v: unknown) => v) };
    const auditService = { log: jest.fn().mockResolvedValue(undefined) };

    const service = new SettingsService(db as never, auditService as never);
    await expect(
      service.upsert(
        'site_profile',
        { value: { email: 'unauthorized@other.com' } },
        'editor-1',
        UserRole.EDITOR
      )
    ).rejects.toThrow(ForbiddenException);
  });

  it('allows SUPER_ADMIN to update site_profile including contact email', async () => {
    const savedRow = {
      id: 'setting-2',
      key: 'site_profile',
      value: { email: 'gdgaus.support@gmail.com' }
    };
    const sqlMock = jest.fn().mockResolvedValue([savedRow]);
    const db = { sql: sqlMock, json: jest.fn((v: unknown) => v) };
    const auditService = { log: jest.fn().mockResolvedValue(undefined) };

    const service = new SettingsService(db as never, auditService as never);
    const res = await service.upsert(
      'site_profile',
      { value: { email: 'gdgaus.support@gmail.com' } },
      'super-1',
      UserRole.SUPER_ADMIN
    );
    expect(res).toEqual(savedRow);
  });
});
